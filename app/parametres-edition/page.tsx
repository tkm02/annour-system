"use client"

// Paramètres de l'édition (refonte du 2026-12-17 : guide des écrans métier § 13.6, décision D7) : sommaire collant,
// étiquettes « où c'est utilisé », barre d'enregistrement visible seulement en cas de modification, confirmation
// conservée avant d'enregistrer (bouton ou Ctrl/⌘ + S), garde au départ de la page. L'API refait tous les contrôles.
import type React from "react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { AlertTriangle, Check, Loader2, Save } from "lucide-react"
import { toast } from "sonner"

import { DataTable, type Column } from "@/components/common/data-table"
import Field, { FormGrid } from "@/components/common/field"
import { Note } from "@/components/common/note"
import { PageHeader } from "@/components/common/page-header"
import { EmptyState, ErrorState, ListSkeleton, errorText } from "@/components/common/states"
import { StatusBadge } from "@/components/common/status-badge"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { useEditionArchive } from "@/components/layout/edition-selector"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useRemoteData } from "@/hooks/use-remote-data"
import { ApiError, anneeEdition, editionsApi, type ModificationParametre } from "@/lib/api"
import type { ParametresEdition } from "@/lib/edition"
import { formatDate } from "@/lib/format"
import { retenirParametres } from "@/lib/parametres-edition"
import {
  CHAMPS, changements, clesModifiees, estFacultatif, libelleChamp, libelleCourt, nettoyerSite, telephoneAffiche, verifier,
  versFormulaire, versSaisie, type ChampTexte, type Erreurs, type Formulaire,
} from "@/lib/parametres-saisie"
import { cn } from "@/lib/utils"

interface Section {
  id: string
  titre: string
  description?: string
  champs: ChampTexte[]
  /** Section des trois numéros de téléphone */
  telephones?: boolean
}

const SECTIONS: Section[] = [
  { id: "identite", titre: "Identité", champs: ["nom_officiel", "numero", "libelle_affiche", "theme", "sous_theme", "organisation"] },
  { id: "dates", titre: "Dates et lieu", champs: ["date_debut", "date_fin", "heure_arrivee", "lieu"] },
  {
    id: "signataire", titre: "Signataire", description: "Imprimé sur les prochains documents ; ceux déjà imprimés ne changent pas.",
    champs: ["signataire_nom", "signataire_titre", "ville_signature"],
  },
  { id: "contacts", titre: "Contacts", description: "Badges, reçus et site, dans cet ordre.", champs: ["site"], telephones: true },
  { id: "back-office", titre: "Back-office", description: "Affiché à tous les comptes, sous le nom An-Nour.", champs: ["mention_backoffice"] },
]
const ID_HISTORIQUE = "historique"
const LARGES: ReadonlySet<ChampTexte> = new Set(["nom_officiel", "theme", "sous_theme", "organisation"])
const TYPES: Partial<Record<ChampTexte, string>> = { date_debut: "date", date_fin: "date", heure_arrivee: "time" }
// Étiquettes « où c'est utilisé » (guide § 13.6) ; elles remplacent l'aide qui disait la même chose
const USAGES: Partial<Record<ChampTexte, string[]>> = {
  nom_officiel: ["Diplômes", "Reçus", "Site", "Emails"],
  organisation: ["En-tête des diplômes", "Pied de page du site"],
  signataire_nom: ["Diplômes", "Certificats", "Bulletins"],
}
const AIDES: Partial<Record<ChampTexte, string>> = { site: "Exemple : annour.ci. Un « https:// » collé est retiré." }

const sectionDe = (id: string) => `section-${id}`

const colonnes: Column<ModificationParametre>[] = [
  { id: "date", header: "Date", cell: (m) => formatDate(m.created_at, true), className: "whitespace-nowrap" },
  { id: "champ", header: "Champ", cell: (m) => <b className="font-semibold text-foreground">{libelleChamp(m.champ)}</b> },
  {
    id: "valeurs", header: "Ancienne → nouvelle valeur",
    cell: (m) => (
      <span className="block max-w-[28rem] break-words">
        <span className="text-muted-foreground line-through decoration-muted-foreground/50">{m.ancienne ?? "vide"}</span>
        {" → "}
        <span className="text-foreground">{m.nouvelle ?? "vide"}</span>
      </span>
    ),
  },
  { id: "par", header: "Par", cell: (m) => m.par, hideBelow: "md" },
]

/** Section visible à l'écran (sommaire) : la plus haute dont le titre a passé le haut de la zone de lecture. */
function useSectionActive(ids: string[]) {
  const [active, setActive] = useState(ids[0])
  useEffect(() => {
    const observateur = new IntersectionObserver((entrees) => {
      const visibles = entrees.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
      if (visibles[0]) setActive(visibles[0].target.id.replace(/^section-/, ""))
    }, { rootMargin: "-15% 0px -70% 0px" })
    for (const id of ids) {
      const element = document.getElementById(sectionDe(id))
      if (element) observateur.observe(element)
    }
    return () => observateur.disconnect()
  }, [ids])
  return active
}

const IDS_SOMMAIRE = [...SECTIONS.map((s) => s.id), ID_HISTORIQUE]

function FormulaireParametres({ parametres, archive, onEnregistre, historique }: {
  parametres: ParametresEdition
  archive: string | null
  onEnregistre: () => void
  historique: React.ReactNode
}) {
  const router = useRouter()
  const formulaireRef = useRef<HTMLFormElement>(null)
  const [formulaire, setFormulaire] = useState<Formulaire>(() => versFormulaire(parametres))
  const [erreurs, setErreurs] = useState<Erreurs>({})
  const [confirmation, setConfirmation] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  /** Lien interne cliqué avec une saisie en cours : départ à confirmer */
  const [sortie, setSortie] = useState<string | null>(null)
  const modifs = useMemo(() => changements(parametres, formulaire), [parametres, formulaire])
  const modifiees = useMemo(() => new Set(clesModifiees(parametres, formulaire)), [parametres, formulaire])
  const absente = !parametres.version   // édition non créée en base : lecture seule
  const active = useSectionActive(IDS_SOMMAIRE)

  const enAttente = modifs.length > 0
  // Fermeture ou rechargement de l'onglet avec une saisie non enregistrée
  useEffect(() => {
    if (!enAttente) return
    const retenir = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", retenir)
    return () => window.removeEventListener("beforeunload", retenir)
  }, [enAttente])

  // Liens internes (menu, fil d'Ariane) : avant le routeur de Next.js (phase de capture), départ à confirmer
  useEffect(() => {
    if (!enAttente) return
    const intercepter = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const lien = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
      if (!lien || lien.target === "_blank" || lien.hasAttribute("download")) return
      const cible = new URL(lien.href, window.location.href)
      if (cible.origin !== window.location.origin || cible.pathname === window.location.pathname) return
      e.preventDefault()
      e.stopPropagation()
      setSortie(cible.pathname + cible.search + cible.hash)
    }
    document.addEventListener("click", intercepter, true)
    return () => document.removeEventListener("click", intercepter, true)
  }, [enAttente])

  // Ctrl/⌘ + S : ouvre la confirmation (décision D7), comme le bouton « Enregistrer »
  useEffect(() => {
    if (!enAttente || absente) return
    const raccourci = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault()
        formulaireRef.current?.requestSubmit()
      }
    }
    window.addEventListener("keydown", raccourci)
    return () => window.removeEventListener("keydown", raccourci)
  }, [enAttente, absente])

  const changer = (champ: ChampTexte, valeur: string) => {
    setFormulaire((f) => ({ ...f, [champ]: valeur }))
    setErreurs((e) => ({ ...e, [champ]: undefined }))
  }
  const changerTelephone = (index: number, valeur: string) => {
    setFormulaire((f) => ({ ...f, telephones: f.telephones.map((t, i) => (i === index ? valeur : t)) }))
    setErreurs((e) => ({ ...e, [`telephones.${index}`]: undefined }))
  }

  const montrer = (trouvees: Erreurs) => {
    setErreurs(trouvees)
    const premiere = Object.keys(trouvees)[0]
    if (premiere) requestAnimationFrame(() => document.getElementById(premiere)?.focus())
  }

  const demander = (e: React.FormEvent) => {
    e.preventDefault()
    if (envoi || confirmation || !enAttente) return
    const trouvees = verifier(formulaire, parametres.annee)
    montrer(trouvees)
    if (Object.keys(trouvees).length === 0) setConfirmation(true)
  }

  const annuler = () => {
    setFormulaire(versFormulaire(parametres))
    setErreurs({})
  }

  const enregistrer = async () => {
    setEnvoi(true)
    try {
      const enregistres = await editionsApi.enregistrer(versSaisie(formulaire, parametres.version), archive)
      retenirParametres(enregistres)
      toast.success("Paramètres enregistrés : les prochains documents les utilisent.")
      setConfirmation(false)
      onEnregistre()
    } catch (err) {
      setConfirmation(false)
      if (err instanceof ApiError && err.status === 422) montrer(err.fieldErrors as Erreurs)
      toast.error(errorText(err, "Enregistrement impossible"))
    } finally {
      setEnvoi(false)
    }
  }

  const erreurDans = (s: Section) =>
    s.champs.some((c) => erreurs[c]) || (!!s.telephones && formulaire.telephones.some((_, i) => erreurs[`telephones.${i}`]))
  const complete = (s: Section) =>
    s.champs.every((c) => estFacultatif(c) || formulaire[c].trim()) && (!s.telephones || formulaire.telephones.some((t) => t.trim()))
  const modifieeDans = (s: Section) => s.champs.some((c) => modifiees.has(c)) || (!!s.telephones && modifiees.has("telephones"))

  const champ = (cle: ChampTexte) => (
    <Field key={cle} id={cle} label={libelleCourt(cle)} optional={estFacultatif(cle)} error={erreurs[cle]} span={LARGES.has(cle)}
      usedOn={USAGES[cle]} hint={USAGES[cle] ? undefined : (AIDES[cle] ?? CHAMPS[cle].aide)}>
      {(props) => cle === "site" ? (
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-muted-foreground" aria-hidden="true">
            https://
          </span>
          <Input {...props} type="text" inputMode="url" maxLength={CHAMPS.site.max} value={formulaire.site} className="pl-[4.4rem]"
            onChange={(e) => changer("site", nettoyerSite(e.target.value))} autoComplete="off" spellCheck={false} />
        </div>
      ) : (
        <Input {...props} type={TYPES[cle] ?? "text"} maxLength={CHAMPS[cle].max} value={formulaire[cle]}
          onChange={(e) => changer(cle, e.target.value)} autoComplete="off" />
      )}
    </Field>
  )

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
      <nav aria-label="Sections des paramètres" className="hidden lg:block">
        <ul className="sticky top-3 space-y-0.5">
          {SECTIONS.map((s) => {
            const erreur = erreurDans(s)
            const ok = !erreur && complete(s)
            return (
              <li key={s.id}>
                <a href={`#${sectionDe(s.id)}`} aria-current={active === s.id ? "location" : undefined}
                  className={cn(
                    "flex h-9 items-center gap-2 rounded-lg px-3 text-[13.5px] font-semibold text-muted-foreground no-underline hover:bg-tint hover:text-foreground focus-visible:shadow-(--focus) focus-visible:outline-none",
                    active === s.id && "bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground"
                  )}>
                  <span className="min-w-0 flex-1 truncate">{s.titre}</span>
                  {modifieeDans(s) && <span className="size-2 rounded-full bg-primary" title="Modifiée" aria-hidden="true" />}
                  {erreur ? <AlertTriangle className="size-4 text-warning-strong" aria-hidden="true" />
                    : ok ? <Check className="size-4 text-success-strong" aria-hidden="true" /> : null}
                  <span className="sr-only">
                    {modifieeDans(s) ? ", modifiée" : ""}{erreur ? ", à corriger" : ok ? ", complète" : ", incomplète"}
                  </span>
                </a>
              </li>
            )
          })}
          <li>
            <a href={`#${sectionDe(ID_HISTORIQUE)}`} aria-current={active === ID_HISTORIQUE ? "location" : undefined}
              className={cn(
                "flex h-9 items-center rounded-lg px-3 text-[13.5px] font-semibold text-muted-foreground no-underline hover:bg-tint hover:text-foreground focus-visible:shadow-(--focus) focus-visible:outline-none",
                active === ID_HISTORIQUE && "bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground"
              )}>
              Historique
            </a>
          </li>
        </ul>
      </nav>

      <div className="min-w-0 space-y-8">
        <form ref={formulaireRef} onSubmit={demander} noValidate className={cn("space-y-6", enAttente && "pb-24")}>
          {absente && (
            <Note>Cette édition n&apos;est pas encore créée dans la base : les valeurs affichées ne peuvent pas être modifiées.</Note>
          )}
          <fieldset disabled={absente || envoi} className="min-w-0 space-y-6">
            {SECTIONS.map((section) => (
              <section key={section.id} id={sectionDe(section.id)} aria-labelledby={`${sectionDe(section.id)}-titre`}
                className="scroll-mt-4 rounded-[18px] bg-card px-5 py-5 shadow-soft sm:px-6">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 id={`${sectionDe(section.id)}-titre`} className="text-base font-bold text-heading">{section.titre}</h2>
                    {section.description && <p className="text-sm text-muted-foreground">{section.description}</p>}
                  </div>
                  {modifieeDans(section) && <StatusBadge tone="info">Modifié</StatusBadge>}
                </div>
                <FormGrid>
                  {section.champs.filter((c) => c !== "site").map(champ)}
                  {section.telephones && formulaire.telephones.map((numero, i) => (
                    <Field key={i} id={`telephones.${i}`} label={`Téléphone ${i + 1}`} optional={i > 0}
                      error={erreurs[`telephones.${i}`]} hint={i === 0 ? "10 chiffres, avec ou sans +225." : undefined}>
                      {(props) => (
                        <Input {...props} type="tel" inputMode="tel" maxLength={25} value={numero} autoComplete="off"
                          onChange={(e) => changerTelephone(i, e.target.value)}
                          onBlur={(e) => changerTelephone(i, telephoneAffiche(e.target.value))} />
                      )}
                    </Field>
                  ))}
                  {section.champs.includes("site") && champ("site")}
                </FormGrid>
              </section>
            ))}
          </fieldset>

          {/* Barre d'enregistrement : seulement en cas de modification ; elle nomme les champs (guide § 13.6) */}
          {enAttente && (
            <div role="region" aria-label="Modifications à enregistrer"
              className="sticky bottom-4 z-10 flex flex-col gap-3 rounded-[14px] bg-card px-4 py-3 shadow-float sm:flex-row sm:items-center">
              <p className="min-w-0 flex-1 text-sm" aria-live="polite">
                <b className="font-semibold text-heading">
                  {modifs.length} modification{modifs.length > 1 ? "s" : ""}
                </b>
                <span className="text-muted-foreground"> : {modifs.map((m) => m.libelle).join(", ")}</span>
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <span className="hidden text-xs text-muted-foreground xl:inline" aria-hidden="true">Ctrl + S</span>
                <Button type="button" variant="tonal" disabled={envoi} onClick={annuler}>Annuler</Button>
                <Button type="submit" disabled={absente || envoi}>
                  <Save aria-hidden="true" /> Enregistrer
                </Button>
              </div>
            </div>
          )}

          <AlertDialog open={confirmation} onOpenChange={(ouvert) => !ouvert && !envoi && setConfirmation(false)}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Enregistrer ces modifications ?</AlertDialogTitle>
                <AlertDialogDescription>
                  Elles s&apos;appliquent tout de suite aux documents, au site et aux emails. L&apos;historique garde les anciennes valeurs.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <dl className="max-h-[45vh] space-y-3 overflow-y-auto text-sm">
                {modifs.map((m) => (
                  <div key={m.libelle} className="rounded-xl bg-tint px-3.5 py-2.5">
                    <dt className="font-semibold">{m.libelle}</dt>
                    <dd className="break-words text-muted-foreground">Avant : {m.avant || "vide"}</dd>
                    <dd className="break-words">Après : {m.apres || "vide"}</dd>
                  </div>
                ))}
              </dl>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={envoi}>Annuler</AlertDialogCancel>
                <AlertDialogAction disabled={envoi} onClick={(e) => { e.preventDefault(); void enregistrer() }}>
                  {envoi && <Loader2 className="animate-spin" aria-hidden="true" />} Enregistrer
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <AlertDialog open={sortie !== null} onOpenChange={(ouvert) => !ouvert && setSortie(null)}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Quitter sans enregistrer ?</AlertDialogTitle>
                <AlertDialogDescription>
                  {modifs.length > 1
                    ? `${modifs.length} modifications non enregistrées seront perdues`
                    : "1 modification non enregistrée sera perdue"} : {modifs.map((m) => m.libelle).join(", ")}.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Rester sur la page</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => { const cible = sortie; setSortie(null); if (cible) router.push(cible) }}>
                  Quitter
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </form>

        {historique}
      </div>
    </div>
  )
}

function Contenu() {
  const archive = useEditionArchive()
  const [version, setVersion] = useState(0)
  const lire = useCallback(() => editionsApi.lire(archive), [archive])
  const lireHistorique = useCallback(() => editionsApi.historique(archive), [archive])
  const { data, error, loading, reload } = useRemoteData(lire, version)
  const historique = useRemoteData(lireHistorique, version)

  if (error) {
    return <ErrorState message={errorText(error, "Impossible de charger les paramètres de l'édition.")} onRetry={reload} />
  }
  if (!data) return <ListSkeleton rows={8} label="Chargement des paramètres…" />
  return (
    <FormulaireParametres key={data.version} parametres={data} archive={archive}
      onEnregistre={() => setVersion((v) => v + 1)}
      historique={
        <section id={sectionDe(ID_HISTORIQUE)} aria-labelledby={`${sectionDe(ID_HISTORIQUE)}-titre`} className="scroll-mt-4 space-y-3">
          <div>
            <h2 id={`${sectionDe(ID_HISTORIQUE)}-titre`} className="text-lg font-bold text-heading">Historique</h2>
            <p className="text-sm text-muted-foreground">Dernières modifications de cette édition.</p>
          </div>
          <DataTable columns={colonnes} rows={historique.data ?? []} pageSize={10}
            getRowKey={(m) => `${m.created_at}-${m.champ}`} caption="Historique des paramètres de l'édition"
            loading={(historique.loading || loading) && !historique.data}
            error={historique.error ? errorText(historique.error, "Impossible de charger l'historique.") : null}
            onRetry={historique.reload}
            empty={<EmptyState message="Aucune modification enregistrée pour cette édition." />}
            renderCard={(m) => (
              <div className="space-y-1 rounded-[18px] bg-card p-3.5 text-sm shadow-soft">
                <p className="font-semibold">{libelleChamp(m.champ)}</p>
                <p className="break-words text-muted-foreground">Avant : {m.ancienne ?? "vide"}</p>
                <p className="break-words">Après : {m.nouvelle ?? "vide"}</p>
                <p className="text-xs text-muted-foreground">{formatDate(m.created_at, true)} · {m.par}</p>
              </div>
            )} />
        </section>
      }
    />
  )
}

function Titre() {
  const archive = useEditionArchive()
  return (
    <PageHeader
      title="Paramètres de l'édition"
      description={archive
        ? `Archive ${anneeEdition(archive)} : valeurs propres à cette édition passée.`
        : "Nom, dates, signataire et contacts utilisés par les documents, le site et les emails."}
    />
  )
}

export default function ParametresEditionPage() {
  return (
    <DashboardLayout>
      <Titre />
      <Contenu />
    </DashboardLayout>
  )
}
