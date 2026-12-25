"use client"

// Écran commun d'impression des badges et des diplômes (lot 6) : liste filtrable, sélection, regroupement,
// aperçu du PDF réel (premier élément sélectionné), génération avec progression, fiches incomplètes signalées.
import type React from "react"
import { useEffect, useMemo, useState } from "react"
import { CheckCheck, Download, Eye, FileText, Loader2, Users } from "lucide-react"
import { toast } from "sonner"

import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar, FilterSelect } from "@/components/common/filter-bar"
import { Note } from "@/components/common/note"
import ConfirmDialog from "@/components/common/confirm-dialog"
import { EmptyState, errorText } from "@/components/common/states"
import { Cell2 } from "@/components/common/table-cells"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DialogueDejaImprimes, HistoriqueLots, StatutImpressionTexte, type ChoixDejaImprimes } from "@/components/documents/suivi-impressions"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import type { RegistreImpressions } from "@/hooks/use-impressions"
import { ApiError } from "@/lib/api"
import { nomFichier, trierParGroupe } from "@/lib/documents/donnees"
import type { Etape } from "@/lib/documents/generer"
import { telecharger } from "@/lib/documents/generer"
import type { DispositionBadges } from "@/lib/documents/mise-en-page"
import { formatDate, formatNombre } from "@/lib/format"
import {
  correspondFiltre, FILTRE_IMPRESSION_DEFAUT, nouvelIdLot, OPTIONS_FILTRE_IMPRESSION, partager, statutImpression,
  type FiltreImpression, type LotImpression, type StatutImpression,
} from "@/lib/impressions"
import type { ProfilCode } from "@/lib/documents/profils"
import { addToSelection, applySelection, isAllSelected } from "@/lib/selection"
import { countLabel, matchesSearch } from "@/lib/table"

/** Données minimales d'un badge ou d'un diplôme. */
export interface DonneesDocument {
  cle: string
  nom: string
  prenoms?: string
  groupe?: string
  manques: string[]
}

/** Ligne affichée : données du document, identifiant visible et valeurs des critères de filtre. */
export interface LigneDocument<D extends DonneesDocument> {
  donnees: D
  identifiant: string
  criteres: Record<string, string>
}

/** Critère de filtre et de regroupement (ex. niveau, dortoir, commission). */
export interface Critere {
  id: string
  libelle: string
  /** Option « tous », ex. « Tous les niveaux » */
  tous: string
}

/** Registre des impressions (badges) : statut de chaque ligne, lot enregistré à chaque téléchargement. */
export interface SuiviImpressions<D> {
  profil: ProfilCode
  registre: RegistreImpressions
  /** Empreinte des données imprimées (lib/impressions.ts) */
  empreinte: (donnees: D) => Promise<string>
}

/** Impression en attente d'un choix : badges déjà imprimés dans la sélection. */
interface EnAttente<D extends DonneesDocument> {
  nouveaux: LigneDocument<D>[]
  deja: LigneDocument<D>[]
}

export type Generateur<D> = (
  selection: D[], options: { intercalaires: boolean; disposition: DispositionBadges; etape: (e: Etape) => void },
) => Promise<{ blob: Blob | null; avertissements: string[] }>

const TOUS = "__tous__"
const AUCUN = "__aucun__"

/** Dispositions des badges (décisions du 2026-12-23) : côte à côte à plier par défaut, recto-verso au choix. */
const DISPOSITIONS: Record<DispositionBadges, { libelle: string; consigne: string }> = {
  "cote-a-cote": {
    libelle: "Côte à côte, à plier (2 badges par page)",
    consigne: "Imprimer en recto seul, taille réelle (100 %). Plier la feuille en deux, bord contre bord, puis découper le contour à travers les deux épaisseurs.",
  },
  "recto-verso": {
    libelle: "Recto-verso (4 badges par feuille)",
    consigne: "Imprimer en recto-verso, bord long, taille réelle (100 %) : la page verso est en miroir.",
  },
}
export const DISPOSITION_PAR_DEFAUT: DispositionBadges = "cote-a-cote"

/** Sélecteur « Disposition » des badges et consigne d'impression (panneau d'impression, badges visiteurs vierges). */
export function ChoixDisposition({ id, valeur, onChange }: { id: string; valeur: DispositionBadges; onChange: (d: DispositionBadges) => void }) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium" htmlFor={id}>Disposition</label>
      <Select value={valeur} onValueChange={(v) => onChange(v as DispositionBadges)}>
        <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          {(Object.keys(DISPOSITIONS) as DispositionBadges[]).map((d) => (
            <SelectItem key={d} value={d}>{DISPOSITIONS[d].libelle}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">{DISPOSITIONS[valeur].consigne}</p>
    </div>
  )
}

const LIBELLES_MANQUES: Record<string, string> = {
  niveau: "niveau", dortoir: "dortoir", commission: "commission",
  // B-43 : photo du formulaire public ; refusée, elle se reprend à l'accueil avec la PWA
  photo: "photo à vérifier",
}

export function ImpressionDocuments<D extends DonneesDocument>({
  type, titre, nomProfil, lignes, chargement, erreur, onRecharger, criteres, generer, blocage, notes, options, suivi,
}: {
  type: "badges" | "diplomes"
  titre: string
  /** Fragment du nom de fichier, ex. « seminaristes » */
  nomProfil: string
  lignes: LigneDocument<D>[]
  chargement: boolean
  erreur: string | null
  onRecharger: () => void
  criteres: Critere[]
  generer: Generateur<D>
  /** Raison qui empêche toute génération (variables manquantes, archive consultée…) */
  blocage?: React.ReactNode
  notes: string[]
  /** Réglages supplémentaires (ex. signature des diplômes) */
  options?: React.ReactNode
  /** Badges : registre des impressions (aucun suivi pour les diplômes) */
  suivi?: SuiviImpressions<D>
}) {
  const [recherche, setRecherche] = useState("")
  const requete = useDebouncedValue(recherche)
  const [filtres, setFiltres] = useState<Record<string, string>>({})
  const [selection, setSelection] = useState<string[]>([])
  const [regroupement, setRegroupement] = useState(AUCUN)
  const [disposition, setDisposition] = useState<DispositionBadges>(DISPOSITION_PAR_DEFAUT)
  const [etape, setEtape] = useState<Etape | null>(null)
  const [apercu, setApercu] = useState<string | null>(null)
  const [filtreImpression, setFiltreImpression] = useState<FiltreImpression>(FILTRE_IMPRESSION_DEFAUT)
  const [empreintes, setEmpreintes] = useState<ReadonlyMap<string, string>>(new Map())
  const [enAttente, setEnAttente] = useState<EnAttente<D> | null>(null)
  const [aMarquer, setAMarquer] = useState<LigneDocument<D>[] | null>(null)
  // Registre en cours de chargement : statuts inconnus, impression suspendue (l'API refuse de toute façon les doublons)
  const occupe = etape !== null || !!suivi?.registre.chargement
  const unite = type === "badges" ? "badge" : "diplôme"

  useEffect(() => () => { if (apercu) URL.revokeObjectURL(apercu) }, [apercu])

  // Empreinte des données actuelles de chaque badge : « modifié depuis l'impression » si elle a changé
  const calculerEmpreinte = suivi?.empreinte
  useEffect(() => {
    if (!calculerEmpreinte) return
    let actif = true
    Promise.all(lignes.map(async (l) => [l.donnees.cle, await calculerEmpreinte(l.donnees)] as const))
      .then((paires) => { if (actif) setEmpreintes(new Map(paires)) })
      .catch(() => { if (actif) setEmpreintes(new Map()) })
    return () => { actif = false }
  }, [lignes, calculerEmpreinte])

  const etats = suivi?.registre.etats
  const statut = (l: LigneDocument<D>): StatutImpression =>
    statutImpression(etats?.get(l.donnees.cle), empreintes.get(l.donnees.cle))

  const valeurs = useMemo(() => Object.fromEntries(criteres.map((c) => [
    c.id,
    [...new Set(lignes.map((l) => l.criteres[c.id]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")),
  ])), [criteres, lignes])

  const filtrees = useMemo(() => lignes.filter((l) =>
    criteres.every((c) => !filtres[c.id] || filtres[c.id] === TOUS || l.criteres[c.id] === filtres[c.id]) &&
    (!etats || correspondFiltre(statutImpression(etats.get(l.donnees.cle), empreintes.get(l.donnees.cle)), filtreImpression)) &&
    matchesSearch(requete, [l.donnees.nom, l.donnees.prenoms, l.identifiant]),
  ), [lignes, criteres, filtres, requete, etats, empreintes, filtreImpression])
  const clesFiltrees = filtrees.map((l) => l.donnees.cle)
  const parCle = useMemo(() => new Map(lignes.map((l) => [l.donnees.cle, l])), [lignes])
  const choisies = selection.map((cle) => parCle.get(cle)).filter((l): l is LigneDocument<D> => !!l)
  const incompletes = choisies.filter((l) => l.donnees.manques.length > 0)

  const filtresActifs = [
    ...criteres
      .filter((c) => filtres[c.id] && filtres[c.id] !== TOUS)
      .map((c) => ({ label: `${c.libelle} : ${filtres[c.id]}`, onRemove: () => setFiltres((f) => ({ ...f, [c.id]: TOUS })) })),
    ...(suivi && filtreImpression !== FILTRE_IMPRESSION_DEFAUT ? [{
      label: `Impression : ${OPTIONS_FILTRE_IMPRESSION.find((o) => o.value === filtreImpression)?.label}`,
      onRemove: () => setFiltreImpression(FILTRE_IMPRESSION_DEFAUT),
    }] : []),
  ]
  const reinitialiser = () => { setRecherche(""); setFiltres({}); setFiltreImpression(FILTRE_IMPRESSION_DEFAUT) }

  /** Liste à imprimer : groupe = critère de regroupement, triée par groupe puis par nom. */
  const preparer = (choix: LigneDocument<D>[]): D[] =>
    trierParGroupe(choix.map((l) => ({
      ...l.donnees,
      groupe: regroupement === AUCUN ? undefined : l.criteres[regroupement] || "Sans " + (criteres.find((c) => c.id === regroupement)?.libelle.toLowerCase() ?? "groupe"),
    })))

  const groupeDuFichier = () => {
    const actifs = criteres.filter((c) => filtres[c.id] && filtres[c.id] !== TOUS).map((c) => filtres[c.id])
    return actifs.length ? actifs.join(" ") : null
  }

  /** Lot à enregistrer : clé et empreinte des données imprimées de chaque badge. */
  const badgesDuLot = async (choix: LigneDocument<D>[]) => {
    if (!suivi) return []
    return Promise.all(choix.map(async (l) => ({ cle: l.donnees.cle, empreinte: await suivi.empreinte(l.donnees) })))
  }

  /** Erreur d'enregistrement : badges imprimés entre-temps sur un autre poste, ou API indisponible. */
  const signalerEchecRegistre = (e: unknown) => {
    if (e instanceof ApiError && e.code === "deja_imprimes") {
      toast.error("Des badges viennent d'être enregistrés comme imprimés (autre poste). La liste est actualisée : relancez l'impression.")
    } else {
      toast.error(errorText(e, "L'impression n'a pas pu être enregistrée : PDF non téléchargé, réessayez."))
    }
  }

  /**
   * Génère le PDF. Avec le registre (badges), le téléchargement n'a lieu qu'après l'enregistrement du lot :
   * sans enregistrement, pas de PDF (sinon le badge pourrait sortir deux fois).
   */
  async function lancer(
    choix: LigneDocument<D>[], mode: "telecharger" | "apercu" | "retelecharger", reimpression?: { motif: string },
  ) {
    if (blocage || choix.length === 0) return
    try {
      setEtape({ libelle: "Préparation" })
      const liste = preparer(choix)
      const { blob, avertissements } = await generer(liste, {
        intercalaires: mode !== "apercu" && type === "badges" && regroupement !== AUCUN,
        disposition,
        etape: setEtape,
      })
      for (const message of avertissements) toast.warning(message)
      if (!blob) return
      if (mode === "apercu") {
        setApercu(URL.createObjectURL(blob))
        return
      }
      if (suivi && mode === "telecharger") {
        setEtape({ libelle: "Enregistrement de l'impression" })
        try {
          await suivi.registre.enregistrer({
            id_client: nouvelIdLot(), profil: suivi.profil, mode: "telechargement",
            reimpression: !!reimpression, motif: reimpression?.motif, badges: await badgesDuLot(choix),
          })
        } catch (e) {
          signalerEchecRegistre(e)
          return
        }
        const imprimees = new Set(choix.map((l) => l.donnees.cle))
        setSelection((sel) => sel.filter((cle) => !imprimees.has(cle)))
      }
      const groupe = choix.length === 1 ? `${choix[0].donnees.nom} ${choix[0].donnees.prenoms ?? ""}` : groupeDuFichier()
      telecharger(blob, nomFichier(type, nomProfil, groupe))
      toast.success(`${choix.length} ${unite}${choix.length > 1 ? "s" : ""} généré${choix.length > 1 ? "s" : ""}`)
    } catch (e) {
      toast.error(errorText(e, "La génération du PDF a échoué."))
    } finally {
      setEtape(null)
    }
  }

  /** Téléchargement : avec le registre, les badges déjà imprimés demandent un choix (exclure ou réimprimer). */
  function imprimer(choix: LigneDocument<D>[]) {
    if (blocage || choix.length === 0) return
    if (suivi) {
      const { nouveaux, deja } = partager(choix.map((l) => ({ ...l, cle: l.donnees.cle })), suivi.registre.etats)
      if (deja.length > 0) {
        setEnAttente({ nouveaux, deja })
        return
      }
    }
    void lancer(choix, "telecharger")
  }

  function choisir(choix: ChoixDejaImprimes) {
    if (!enAttente) return
    const { nouveaux, deja } = enAttente
    setEnAttente(null)
    if (choix.reimprimer) void lancer([...nouveaux, ...deja], "telecharger", { motif: choix.motif })
    else void lancer(nouveaux, "telecharger")
  }

  /** Marquer sans PDF (badges imprimés avant le registre) : seulement les badges jamais imprimés. */
  function demanderMarquage(choix: LigneDocument<D>[]) {
    if (!suivi) return
    const nouveaux = choix.filter((l) => !suivi.registre.etats.has(l.donnees.cle))
    if (nouveaux.length === 0) {
      toast.info("Tous les badges sélectionnés sont déjà enregistrés comme imprimés.")
      return
    }
    setAMarquer(nouveaux)
  }

  async function marquer() {
    if (!suivi || !aMarquer) return
    try {
      setEtape({ libelle: "Enregistrement" })
      await suivi.registre.enregistrer({
        id_client: nouvelIdLot(), profil: suivi.profil, mode: "marquage", reimpression: false, badges: await badgesDuLot(aMarquer),
      })
      const marques = new Set(aMarquer.map((l) => l.donnees.cle))
      setSelection((sel) => sel.filter((cle) => !marques.has(cle)))
      toast.success(`${aMarquer.length} ${unite}${aMarquer.length > 1 ? "s" : ""} marqué${aMarquer.length > 1 ? "s" : ""} comme imprimé${aMarquer.length > 1 ? "s" : ""}`)
      setAMarquer(null)
    } catch (e) {
      signalerEchecRegistre(e)
      setAMarquer(null)
    } finally {
      setEtape(null)
    }
  }

  /** Même PDF qu'un lot passé (badges encore dans la liste), sans nouvel enregistrement. */
  function retelecharger(lot: LotImpression) {
    const trouvees = lot.cles.map((cle) => parCle.get(cle)).filter((l): l is LigneDocument<D> => !!l)
    if (trouvees.length < lot.cles.length) {
      const n = lot.cles.length - trouvees.length
      toast.warning(`${n} ${unite}${n > 1 ? "s" : ""} du lot ne figure${n > 1 ? "nt" : ""} plus dans la liste.`)
    }
    void lancer(trouvees, "retelecharger")
  }

  async function annulerLot(lot: LotImpression, motif: string): Promise<boolean> {
    if (!suivi) return false
    try {
      await suivi.registre.annuler(lot.id, motif)
      toast.success("Lot annulé : ses badges sont de nouveau à imprimer.")
      return true
    } catch (e) {
      toast.error(errorText(e, "Le lot n'a pas pu être annulé."))
      return false
    }
  }

  const colonnes: Column<LigneDocument<D>>[] = [
    {
      id: "nom", header: "Nom et prénoms", sortValue: (l) => `${l.donnees.nom} ${l.donnees.prenoms ?? ""}`,
      cell: (l) => <Cell2 title={`${l.donnees.nom || "—"} ${l.donnees.prenoms ?? ""}`.trim()} subtitle={l.identifiant} mono />,
    },
    ...criteres.map((c): Column<LigneDocument<D>> => ({
      id: c.id, header: c.libelle, hideBelow: "sm", sortValue: (l) => l.criteres[c.id] ?? "",
      cell: (l) => l.criteres[c.id] || <span className="text-muted-foreground">—</span>,
    })),
    ...(suivi ? [{
      id: "impression", header: "Impression", hideBelow: "sm" as const, sortValue: (l: LigneDocument<D>) => statut(l),
      cell: (l: LigneDocument<D>) => {
        const etat = etats?.get(l.donnees.cle)
        const detail = etat ? `${formatDate(etat.derniere_at, true)} · ${etat.derniere_par}${etat.nombre > 1 ? ` · ${etat.nombre} fois` : ""}` : undefined
        return <StatutImpressionTexte statut={statut(l)} detail={detail} />
      },
    }] : []),
    {
      id: "manques", header: "À compléter", hideBelow: "lg",
      cell: (l) => l.donnees.manques.length
        ? <span className="text-xs text-warning-strong">{l.donnees.manques.map((m) => LIBELLES_MANQUES[m] ?? m).join(", ")}</span>
        : <span className="text-xs text-muted-foreground">—</span>,
    },
    {
      id: "actions", header: <span className="sr-only">Actions</span>, align: "right",
      cell: (l) => (
        <Button type="button" variant="ghost" size="sm" disabled={occupe || !!blocage}
          onClick={() => imprimer([l])} aria-label={`Télécharger le ${unite} de ${l.donnees.nom} ${l.donnees.prenoms ?? ""}`}>
          <Download aria-hidden="true" /> PDF
        </Button>
      ),
    },
  ]

  const nombre = choisies.length
  const pluriel = nombre > 1 ? "s" : ""
  const filtre = filtresActifs.length > 0 || !!requete
  const libelleTelecharger = `Télécharger ${nombre > 0 ? `${formatNombre(nombre)} ${unite}${pluriel}` : ""} (PDF)`.replace("  ", " ")
  const basculer = (cle: string, coche: boolean) => setSelection((sel) => (coche ? addToSelection(sel, [cle]) : sel.filter((c) => c !== cle)))
  const tableId = `table-${type}-${nomProfil}`

  // Guide des écrans métier § 13.5 (même schéma que les bulletins) : liste à gauche, panneau collant à droite
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.62fr_1fr]">
      <section aria-labelledby={`${tableId}-titre`} className="min-w-0 space-y-3">
        <h2 id={`${tableId}-titre`} className="text-lg font-bold text-heading">{titre}</h2>
        <DataTable
          id={tableId}
          caption={`${titre} : sélection pour l'impression`}
          filterBar={
            <FilterBar
              search={recherche}
              onSearchChange={setRecherche}
              searchLabel={`Rechercher dans la liste : ${titre}`}
              searchPlaceholder="Nom, prénoms ou identifiant…"
              filters={[
                ...(suivi ? [
                  <FilterSelect key="impression" label="Impression" value={filtreImpression} defaultValue={FILTRE_IMPRESSION_DEFAUT}
                    onChange={(v) => setFiltreImpression(v as FiltreImpression)} options={OPTIONS_FILTRE_IMPRESSION} />,
                ] : []),
                ...criteres.map((c) => (
                  <FilterSelect key={c.id} label={c.libelle} value={filtres[c.id] ?? TOUS} defaultValue={TOUS}
                    onChange={(v) => setFiltres((f) => ({ ...f, [c.id]: v }))}
                    options={[{ value: TOUS, label: "Tous" }, ...valeurs[c.id].map((v) => ({ value: v, label: v }))]} />
                )),
              ]}
              activeFilters={filtresActifs}
              onReset={reinitialiser}
              count={lignes.length > 0 ? countLabel(filtrees.length, lignes.length, "personne", "personnes") : undefined}
              actions={!isAllSelected(selection, clesFiltrees) && clesFiltrees.length > 0 ? (
                <Button type="button" variant="tonal" size="sm" onClick={() => setSelection((sel) => addToSelection(sel, clesFiltrees))}>
                  Tout sélectionner ({formatNombre(clesFiltrees.length)})
                </Button>
              ) : undefined}
            />
          }
          columns={colonnes}
          rows={filtrees}
          getRowKey={(l) => l.donnees.cle}
          loading={chargement}
          error={erreur}
          onRetry={onRecharger}
          pageSize={25}
          noun={["personne", "personnes"]}
          selection={{
            selected: new Set(selection),
            onChange: (next) => setSelection((sel) => applySelection(sel, next)),
            label: (l) => `${l.donnees.nom} ${l.donnees.prenoms ?? ""}`.trim(),
          }}
          bulkActions={() => (
            <>
              <Button size="sm" onClick={() => imprimer(choisies)} disabled={nombre === 0 || occupe || !!blocage}>
                <FileText aria-hidden="true" /> {type === "badges" ? "Imprimer les badges" : "Imprimer les diplômes"}
              </Button>
              {suivi && (
                <Button size="sm" variant="tonal" onClick={() => demanderMarquage(choisies)} disabled={nombre === 0 || occupe}>
                  <CheckCheck aria-hidden="true" /> Marquer comme imprimés
                </Button>
              )}
            </>
          )}
          renderCard={(l) => (
            <label className="flex cursor-pointer items-start gap-3 rounded-[18px] bg-card p-3.5 shadow-soft has-[:focus-visible]:shadow-(--focus)">
              <Checkbox checked={selection.includes(l.donnees.cle)} onCheckedChange={(v) => basculer(l.donnees.cle, v === true)}
                aria-label={`Sélectionner ${l.donnees.nom} ${l.donnees.prenoms ?? ""}`.trim()} className="mt-0.5" />
              <span className="min-w-0 flex-1 space-y-1">
                <Cell2 title={`${l.donnees.nom || "—"} ${l.donnees.prenoms ?? ""}`.trim()} subtitle={l.identifiant} mono nowrap={false} />
                {criteres.some((c) => l.criteres[c.id]) && (
                  <span className="block text-xs text-muted-foreground">{criteres.map((c) => l.criteres[c.id]).filter(Boolean).join(" · ")}</span>
                )}
                {l.donnees.manques.length > 0 && (
                  <span className="block text-xs text-warning-strong">À compléter : {l.donnees.manques.map((m) => LIBELLES_MANQUES[m] ?? m).join(", ")}</span>
                )}
              </span>
            </label>
          )}
          empty={
            <EmptyState
              icon={Users}
              title={filtre ? "Aucun résultat" : "Liste vide"}
              message={filtre ? "Personne ne correspond à ces filtres." : "Aucune personne à afficher pour l'édition en cours."}
              action={filtre ? <Button variant="tonal" size="sm" onClick={reinitialiser}>Tout effacer</Button> : undefined}
            />
          }
        />
      </section>

      <div className="min-w-0 space-y-6 lg:sticky lg:top-3 lg:self-start">
        {blocage && <Note tone="warn" title="Génération impossible.">{blocage}</Note>}
        {suivi?.registre.erreur && (
          <Note tone="warn" title="Registre des impressions indisponible."
            action={<Button variant="tonal" size="sm" onClick={suivi.registre.recharger}>Réessayer</Button>}>
            {suivi.registre.erreur} Sans registre, aucun badge ne peut être téléchargé.
          </Note>
        )}
        <Card className="gap-4">
          <CardHeader>
            <CardTitle className="text-base">Génération</CardTitle>
            <CardDescription>
              {nombre === 0 ? "Aucune personne sélectionnée." : `${formatNombre(nombre)} personne${pluriel} sélectionnée${pluriel}.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {criteres.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor={`regroupement-${nomProfil}-${type}`}>Regrouper par</label>
                <Select value={regroupement} onValueChange={setRegroupement}>
                  <SelectTrigger id={`regroupement-${nomProfil}-${type}`} className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={AUCUN}>Aucun regroupement (ordre alphabétique)</SelectItem>
                    {criteres.map((c) => <SelectItem key={c.id} value={c.id}>{c.libelle}</SelectItem>)}
                  </SelectContent>
                </Select>
                {type === "badges" && regroupement !== AUCUN && (
                  <p className="text-xs text-muted-foreground">
                    Une page de séparation{disposition === "recto-verso" ? " (suivie d’une page blanche)" : ""} précède chaque groupe.
                  </p>
                )}
              </div>
            )}
            {type === "badges" && <ChoixDisposition id={`disposition-${nomProfil}`} valeur={disposition} onChange={setDisposition} />}
            {options}
            {incompletes.length > 0 && (
              <Note tone="warn">
                {incompletes.length} fiche{incompletes.length > 1 ? "s" : ""} sélectionnée{incompletes.length > 1 ? "s" : ""} incomplète{incompletes.length > 1 ? "s" : ""} :
                les informations absentes ne seront pas imprimées (colonne « À compléter »).
              </Note>
            )}
            <div className="grid gap-2 sm:grid-cols-[auto_1fr]">
              <Button variant="tonal" onClick={() => lancer(choisies.slice(0, 1), "apercu")} disabled={nombre === 0 || occupe || !!blocage}>
                <Eye aria-hidden="true" /> Aperçu
              </Button>
              <Button onClick={() => imprimer(choisies)} disabled={nombre === 0 || occupe || !!blocage} aria-busy={occupe || undefined}>
                {occupe ? <Loader2 className="animate-spin" aria-hidden="true" /> : <FileText aria-hidden="true" />}
                {libelleTelecharger}
              </Button>
            </div>
            {etape && (
              <p className="text-sm text-muted-foreground" role="status">
                {etape.libelle}{etape.total ? ` (${etape.faits ?? 0} / ${etape.total})` : "…"}
              </p>
            )}
            <ul className="list-disc space-y-1 rounded-xl bg-tint px-6 py-3 text-xs text-muted-foreground">
              {notes.map((note) => <li key={note}>{note}</li>)}
            </ul>
          </CardContent>
        </Card>
        {suivi && (
          <HistoriqueLots lots={suivi.registre.lots.filter((l) => l.profil === suivi.profil).slice(0, 10)} occupe={occupe}
            onRetelecharger={retelecharger} onAnnuler={annulerLot} />
        )}
        {apercu && (
          <Card className="gap-3">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">Aperçu (premier élément sélectionné)</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setApercu(null)}>Fermer</Button>
            </CardHeader>
            <CardContent>
              <iframe title={`Aperçu du ${unite}`} src={`${apercu}#toolbar=0&view=FitH`} className="h-[32rem] w-full rounded-xl bg-white" />
            </CardContent>
          </Card>
        )}
      </div>
      {enAttente && (
        <DialogueDejaImprimes ouvert deja={enAttente.deja.length} nouveaux={enAttente.nouveaux.length} occupe={occupe}
          onConfirmer={choisir} onAnnuler={() => setEnAttente(null)} />
      )}
      <ConfirmDialog
        open={aMarquer !== null}
        tone="default"
        title={`Marquer ${formatNombre(aMarquer?.length ?? 0)} ${unite}${(aMarquer?.length ?? 0) > 1 ? "s" : ""} comme imprimé${(aMarquer?.length ?? 0) > 1 ? "s" : ""} ?`}
        description="À utiliser pour les badges déjà imprimés avant le registre : aucun PDF n'est créé. Les badges déjà enregistrés de la sélection sont ignorés."
        confirmLabel="Marquer"
        busy={etape !== null}
        onCancel={() => setAMarquer(null)}
        onConfirm={() => void marquer()}
      />
    </div>
  )
}
