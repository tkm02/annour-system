"use client"

import type React from "react"
import { useCallback, useEffect, useMemo, useState } from "react"
import { Loader2, Save } from "lucide-react"
import { toast } from "sonner"

import { DataTable, type Column } from "@/components/common/data-table"
import Field from "@/components/common/field"
import { PageHeader, SectionHeader } from "@/components/common/page-header"
import { EmptyState, ErrorState, ListSkeleton, errorText } from "@/components/common/states"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { useEditionArchive } from "@/components/layout/edition-selector"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { useRemoteData } from "@/hooks/use-remote-data"
import { ApiError, anneeEdition, editionsApi, type ModificationParametre } from "@/lib/api"
import type { ParametresEdition } from "@/lib/edition"
import { formatDate } from "@/lib/format"
import { retenirParametres } from "@/lib/parametres-edition"
import {
  CHAMPS, changements, libelleChamp, verifier, versFormulaire, versSaisie, type ChampTexte, type Erreurs,
  type Formulaire,
} from "@/lib/parametres-saisie"

const SECTIONS: { titre: string; description?: string; champs: ChampTexte[] }[] = [
  { titre: "Identité", champs: ["nom_officiel", "numero", "libelle_affiche", "theme", "sous_theme", "organisation"] },
  { titre: "Dates et lieu", champs: ["date_debut", "date_fin", "heure_arrivee", "lieu"] },
  {
    titre: "Signataire", description: "Imprimé sur les prochains documents ; ceux déjà imprimés ne changent pas.",
    champs: ["signataire_nom", "signataire_titre", "ville_signature"],
  },
  { titre: "Back-office", description: "Affiché à tous les comptes, sous le nom An-Nour.", champs: ["mention_backoffice"] },
]
const LARGES: ReadonlySet<ChampTexte> = new Set(["nom_officiel", "theme", "sous_theme", "organisation"])
const TYPES: Partial<Record<ChampTexte, string>> = { date_debut: "date", date_fin: "date", heure_arrivee: "time" }

const colonnes: Column<ModificationParametre>[] = [
  { id: "date", header: "Date", cell: (m) => formatDate(m.created_at, true), className: "whitespace-nowrap" },
  { id: "champ", header: "Champ", cell: (m) => libelleChamp(m.champ) },
  { id: "ancienne", header: "Avant", cell: (m) => m.ancienne ?? "Vide" },
  { id: "nouvelle", header: "Après", cell: (m) => m.nouvelle ?? "Vide" },
  { id: "par", header: "Par", cell: (m) => m.par },
]

function FormulaireParametres({ parametres, archive, onEnregistre }: {
  parametres: ParametresEdition
  archive: string | null
  onEnregistre: () => void
}) {
  const [formulaire, setFormulaire] = useState<Formulaire>(() => versFormulaire(parametres))
  const [erreurs, setErreurs] = useState<Erreurs>({})
  const [confirmation, setConfirmation] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const modifs = useMemo(() => changements(parametres, formulaire), [parametres, formulaire])
  const absente = !parametres.version   // édition non créée en base : lecture seule

  // Fermeture ou rechargement de l'onglet avec une saisie non enregistrée
  const enAttente = modifs.length > 0
  useEffect(() => {
    if (!enAttente) return
    const retenir = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", retenir)
    return () => window.removeEventListener("beforeunload", retenir)
  }, [enAttente])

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
    const trouvees = verifier(formulaire, parametres.annee)
    montrer(trouvees)
    if (Object.keys(trouvees).length === 0) setConfirmation(true)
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

  const champ = (cle: ChampTexte) => (
    <div key={cle} className={LARGES.has(cle) ? "sm:col-span-2" : undefined}>
      <Field id={cle} label={CHAMPS[cle].libelle} error={erreurs[cle]} hint={CHAMPS[cle].aide}>
        {(props) => (
          <Input {...props} type={TYPES[cle] ?? "text"} maxLength={CHAMPS[cle].max} value={formulaire[cle]}
            onChange={(e) => changer(cle, e.target.value)} autoComplete="off" />
        )}
      </Field>
    </div>
  )

  return (
    <form onSubmit={demander} noValidate className="space-y-6">
      {absente && (
        <Alert>
          <AlertDescription>
            Cette édition n&apos;est pas encore créée dans la base : les valeurs affichées ne peuvent pas être modifiées.
          </AlertDescription>
        </Alert>
      )}
      <fieldset disabled={absente || envoi} className="min-w-0 space-y-6">
        {SECTIONS.map((section) => (
          <Card key={section.titre}>
            <CardContent>
              <SectionHeader title={section.titre} description={section.description} />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{section.champs.map(champ)}</div>
            </CardContent>
          </Card>
        ))}
        <Card>
          <CardContent>
            <SectionHeader title="Contacts" description="Badges, reçus et site, dans cet ordre." />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {formulaire.telephones.map((numero, i) => (
                <Field key={i} id={`telephones.${i}`} label={`Téléphone ${i + 1}${i ? " (facultatif)" : ""}`}
                  error={erreurs[`telephones.${i}`]}>
                  {(props) => (
                    <Input {...props} type="tel" maxLength={25} value={numero} autoComplete="off"
                      onChange={(e) => changerTelephone(i, e.target.value)} />
                  )}
                </Field>
              ))}
              {champ("site")}
            </div>
          </CardContent>
        </Card>
      </fieldset>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <p className="mr-auto text-sm text-muted-foreground" role="status">
          {modifs.length === 0 ? "Aucune modification" : `${modifs.length} modification${modifs.length > 1 ? "s" : ""} à enregistrer`}
        </p>
        <Button type="button" variant="outline" disabled={!enAttente || envoi}
          onClick={() => { setFormulaire(versFormulaire(parametres)); setErreurs({}) }}>
          Annuler les modifications
        </Button>
        <Button type="submit" disabled={absente || !enAttente || envoi}>
          <Save aria-hidden="true" /> Enregistrer
        </Button>
      </div>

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
              <div key={m.libelle}>
                <dt className="font-medium">{m.libelle}</dt>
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
    </form>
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
    <div className="space-y-8">
      <FormulaireParametres key={data.version} parametres={data} archive={archive}
        onEnregistre={() => setVersion((v) => v + 1)} />
      <section aria-label="Historique">
        <SectionHeader title="Historique" description="Dernières modifications de cette édition." />
        <DataTable columns={colonnes} rows={historique.data ?? []} pageSize={10}
          getRowKey={(m) => `${m.created_at}-${m.champ}`} caption="Historique des paramètres de l'édition"
          loading={(historique.loading || loading) && !historique.data}
          error={historique.error ? errorText(historique.error, "Impossible de charger l'historique.") : null}
          onRetry={historique.reload}
          empty={<EmptyState message="Aucune modification enregistrée pour cette édition." />}
          renderCard={(m) => (
            <div className="space-y-1 text-sm">
              <p className="font-medium">{libelleChamp(m.champ)}</p>
              <p className="break-words text-muted-foreground">Avant : {m.ancienne ?? "vide"}</p>
              <p className="break-words">Après : {m.nouvelle ?? "vide"}</p>
              <p className="text-xs text-muted-foreground">{formatDate(m.created_at, true)} · {m.par}</p>
            </div>
          )} />
      </section>
    </div>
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
