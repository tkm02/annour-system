"use client"

// Réservations de stand (lot 6) : demandes reçues par le formulaire public, validées (numéro de stand) ou refusées
// (motif). Offres à prix fixe (petit / grand stand, décisions du 2026-12-07) : exposants nommés, règlement accepté.
// Badges non nominatifs supplémentaires : super_admin seul (l'API refuse les autres rôles).
// Paiement Wave à l'envoi du formulaire (2026-12-14) : seule une demande payée peut être validée ; refuser une demande
// payée la passe « à rembourser » (super_admin, page Compte Wave) ; lien de paiement à renvoyer si le paiement n'a
// pas abouti à l'envoi.
import type React from "react"
import { useCallback, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertTriangle, BadgeCheck, Check, Copy, Download, Eye, Link2, Loader2, Store, Undo2, Wallet, X, Zap,
} from "lucide-react"
import { toast } from "sonner"

import ConfirmDialog from "@/components/common/confirm-dialog"
import { DataTable, type Column } from "@/components/common/data-table"
import Field from "@/components/common/field"
import { FilterBar, FilterSelect } from "@/components/common/filter-bar"
import { Money } from "@/components/common/money"
import { PageHeader } from "@/components/common/page-header"
import { StatCard } from "@/components/common/stat-card"
import { EmptyState, errorText } from "@/components/common/states"
import { StatusBadge } from "@/components/common/status-badge"
import { StatusTabs } from "@/components/common/status-tabs"
import { Cell2, RefCode, RowMenu, Tag } from "@/components/common/table-cells"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/contexts/auth-context"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useFiltresUrl } from "@/hooks/use-filtres-url"
import { useListe } from "@/hooks/use-liste"
import { standsApi, type ReservationStand, type StatutReservationStand } from "@/lib/api"
import { telecharger } from "@/lib/documents/generer"
import { toutesLesPages } from "@/lib/documents/sources"
import { ecrireTri, lirePage, lireTri } from "@/lib/filtres-url"
import { formatDate, formatMontant, pluriel } from "@/lib/format"
import { lienPaiementPossible, paiementStand, standPaye, standValidable } from "@/lib/paiement-wave"
import { canManageAccess } from "@/lib/roles"
import {
  analyserNumerosStand, BADGES_SUPPLEMENTAIRES_MAX, badgesPrevus, compterOngletsStand, exposantsDe, formaterPrix,
  LIBELLES_SEXE, libelleExposant, libelleOffre, NUMEROS_PAR_RESERVATION, ONGLETS_STAND, OFFRES_STAND, ongletStand,
  STATUTS_STAND, syntheseStands, type CodeOffre, type OngletStand, type Sexe,
} from "@/lib/stands"
import { matchesSearch } from "@/lib/table"

const TOUS = "tous"
const PAR_PAGE = 20
const chargerReservations = () => toutesLesPages((skip, limit) => standsApi.list({ skip, limit }))

// Onglet, filtres, tri et page gardés dans l'adresse (guide § 5, décision D1 : jamais la recherche)
const DEFAUTS = { onglet: "toutes", offre: TOUS, domaine: TOUS, paiement: TOUS, tri: "exposant", page: "1" }
const AUTORISES = {
  onglet: ONGLETS_STAND.map((o) => o.value),
  offre: [TOUS, ...Object.keys(OFFRES_STAND)],
  paiement: [TOUS, "paye", "non_paye", "a_rembourser"],
}
const COLONNES_TRIABLES = ["exposant", "offre", "domaine", "stands", "badges", "statut", "paiement"]
const PAIEMENTS = [
  { value: TOUS, label: "Tous" }, { value: "paye", label: "Payé" }, { value: "non_paye", label: "Non payé" },
  { value: "a_rembourser", label: "À rembourser" },
]

/** Filtre de l'onglet pour l'export (mêmes critères que l'écran, côté API). */
function filtreExportOnglet(onglet: string): { statut?: StatutReservationStand; paiement?: "paye" | "non_paye" } {
  if (onglet === "validees") return { statut: "validee" }
  if (onglet === "refusees") return { statut: "refusee" }
  if (onglet === "attente_paiement") return { statut: "en_attente", paiement: "non_paye" }
  if (onglet === "payees_a_valider") return { statut: "en_attente", paiement: "paye" }
  return {}
}

export default function StandsPage() {
  const router = useRouter()
  const { user } = useAuth()
  const superAdmin = canManageAccess(user?.role)
  const liste = useListe(chargerReservations, "Impossible de charger les réservations de stand.")
  const [modifiees, setModifiees] = useState<Record<string, ReservationStand>>({})
  const [recherche, setRecherche] = useState("")
  const requete = useDebouncedValue(recherche, 300)
  const { valeurs: f, modifier, reinitialiser: effacerAdresse } = useFiltresUrl(DEFAUTS, AUTORISES)
  const [ouverte, setOuverte] = useState<string | null>(null)
  const [exportEnCours, setExportEnCours] = useState(false)
  const [lienEnCours, setLienEnCours] = useState<string | null>(null)

  const reservations = useMemo(() => liste.donnees.map((r) => modifiees[r.id] ?? r), [liste.donnees, modifiees])
  const mettreAJour = useCallback((r: ReservationStand) => setModifiees((m) => ({ ...m, [r.id]: r })), [])
  const synthese = syntheseStands(reservations)
  const domaines = useMemo(() => [...new Set(reservations.map((r) => r.domaine))].sort((a, b) => a.localeCompare(b, "fr")), [reservations])

  // Autres filtres d'abord (les compteurs d'onglets en tiennent compte), puis l'onglet
  const horsOnglet = useMemo(() => reservations.filter((r) =>
    (f.domaine === TOUS || r.domaine === f.domaine) &&
    (f.offre === TOUS || r.offre === f.offre) &&
    (f.paiement === TOUS || (f.paiement === "non_paye" ? !standPaye(r.statut_paiement) : r.statut_paiement === f.paiement)) &&
    matchesSearch(requete, [r.reference, r.nom_prenoms, r.exposant2_nom_prenoms ?? "", r.entreprise, r.telephone, r.stands_attribues.join(" ")])
  ), [reservations, f.domaine, f.offre, f.paiement, requete])
  const compteurs = compterOngletsStand(horsOnglet)
  const filtrees = useMemo(
    () => (f.onglet === "toutes" ? horsOnglet : horsOnglet.filter((r) => ongletStand(r) === f.onglet)),
    [horsOnglet, f.onglet],
  )
  const selection = reservations.find((r) => r.id === ouverte) ?? null

  const exporter = async () => {
    setExportEnCours(true)
    try {
      // Export fidèle à l'écran (onglet et filtres) ; la recherche est transmise à l'API, jamais mise dans l'adresse
      const onglet = filtreExportOnglet(f.onglet)
      const paiement = onglet.paiement ?? (f.paiement !== TOUS ? (f.paiement as "paye" | "non_paye" | "a_rembourser") : undefined)
      const { blob, filename } = await standsApi.exporter({
        format: "xlsx",
        ...(onglet.statut ? { statut: onglet.statut } : {}),
        ...(f.domaine !== TOUS ? { domaine: f.domaine } : {}),
        ...(f.offre === "petit" || f.offre === "grand" ? { offre: f.offre } : {}),
        ...(paiement ? { paiement } : {}),
        ...(requete.trim() ? { q: requete.trim().slice(0, 100) } : {}),
      })
      telecharger(blob, filename ?? "reservations-stands.xlsx")
    } catch (e) {
      toast.error(errorText(e, "Export impossible"))
    } finally {
      setExportEnCours(false)
    }
  }

  // Lien personnel de paiement (jeton signé de 30 jours) copié depuis le menu ⋯ ; jamais stocké
  const copierLienPaiement = async (r: ReservationStand) => {
    setLienEnCours(r.id)
    try {
      const { lien } = await standsApi.lienPaiement(r.id)
      try {
        await navigator.clipboard.writeText(lien)
        toast.success("Lien de paiement copié")
      } catch {
        setOuverte(r.id)
        toast.info("Ouvrez la fiche pour copier le lien")
      }
    } catch (e) {
      toast.error(errorText(e, "Lien de paiement indisponible"))
    } finally {
      setLienEnCours(null)
    }
  }

  const statutPill = (r: ReservationStand) => <StatusBadge tone={STATUTS_STAND[r.statut].ton}>{STATUTS_STAND[r.statut].libelle}</StatusBadge>
  const paiementPill = (r: ReservationStand) => {
    const p = paiementStand(r.statut_paiement)
    return <StatusBadge tone={p.tone}>{p.label}</StatusBadge>
  }
  const standTag = (r: ReservationStand) =>
    r.stands_attribues.length ? <Tag>Stand {r.stands_attribues.join(", ")}</Tag> : <Tag tone="pending">À attribuer</Tag>

  const colonnes: Column<ReservationStand>[] = [
    {
      id: "exposant", header: "Exposant", sortValue: (r) => r.entreprise,
      cell: (r) => (
        <button type="button" onClick={() => setOuverte(r.id)}
          className="max-w-[16rem] rounded-md text-left hover:[&_b]:text-primary hover:[&_b]:underline focus-visible:shadow-(--focus) focus-visible:outline-none">
          <Cell2 title={<span className="block truncate">{r.entreprise}</span>} subtitle={<span className="block truncate">{r.nom_prenoms}</span>} />
        </button>
      ),
    },
    { id: "reference", header: "Référence", hideBelow: "lg", cell: (r) => <RefCode value={r.reference} /> },
    {
      id: "offre", header: "Offre", sortValue: (r) => r.prix ?? 0,
      cell: (r) => <Cell2 title={libelleOffre(r.offre)} subtitle={<Money value={r.prix} />} />,
    },
    {
      id: "domaine", header: "Domaine", hideBelow: "xl", sortValue: (r) => r.domaine,
      cell: (r) => <span className="block max-w-[11rem] truncate" title={r.domaine_precision ? `${r.domaine} (${r.domaine_precision})` : r.domaine}>{r.domaine}</span>,
    },
    { id: "stands", header: "Stand", sortValue: (r) => r.stands_attribues.join(",") || "~", cell: standTag },
    { id: "badges", header: "Badges", align: "right", hideBelow: "md", sortValue: (r) => badgesPrevus(r), cell: (r) => badgesPrevus(r) },
    {
      id: "electricite", header: "Élec.", align: "center", hideBelow: "lg",
      cell: (r) => r.electricite
        ? <Zap className="mx-auto size-4 text-warning-strong" role="img" aria-label="Électricité : oui" />
        : <span aria-label="Électricité : non">—</span>,
    },
    { id: "statut", header: "Statut", sortValue: (r) => r.statut, cell: statutPill },
    { id: "paiement", header: "Paiement", sortValue: (r) => r.statut_paiement ?? "non_paye", cell: paiementPill },
    {
      id: "actions", header: <span className="sr-only">Actions</span>, align: "right", headerClassName: "w-11",
      cell: (r) => (
        <RowMenu
          label={r.entreprise}
          actions={[
            { label: "Voir la demande", icon: Eye, onSelect: () => setOuverte(r.id) },
            {
              label: r.statut === "validee" ? "Changer de stand" : "Valider et attribuer un stand", icon: BadgeCheck,
              onSelect: () => setOuverte(r.id), disabled: !standValidable(r.statut, r.statut_paiement), hidden: r.statut === "refusee",
            },
            {
              label: "Copier le lien de paiement", icon: Link2, onSelect: () => copierLienPaiement(r),
              hidden: !lienPaiementPossible(r.statut, r.statut_paiement), disabled: lienEnCours === r.id,
            },
            // Le remboursement se fait sur la page Compte Wave (super_admin, motif obligatoire), décision D4
            { label: "Rembourser (Compte Wave)", icon: Undo2, onSelect: () => router.push("/finance/wave"), hidden: !superAdmin || r.statut_paiement !== "a_rembourser" },
            { label: "Refuser", icon: X, onSelect: () => setOuverte(r.id), destructive: true, hidden: r.statut === "refusee" },
          ]}
        />
      ),
    },
  ]

  const reinitialiser = () => { setRecherche(""); effacerAdresse() }
  const filtresActifs = [
    ...(f.offre !== TOUS ? [{ label: `Offre : ${libelleOffre(f.offre)}`, onRemove: () => modifier({ offre: TOUS }) }] : []),
    ...(f.domaine !== TOUS ? [{ label: `Domaine : ${f.domaine}`, onRemove: () => modifier({ domaine: TOUS }) }] : []),
    ...(f.paiement !== TOUS ? [{ label: `Paiement : ${PAIEMENTS.find((p) => p.value === f.paiement)?.label.toLowerCase()}`, onRemove: () => modifier({ paiement: TOUS }) }] : []),
  ]

  const toolbar = (
    <FilterBar
      surface="carte"
      tabs={
        <StatusTabs
          label="Statut des réservations"
          controls="table-stands"
          value={f.onglet}
          onChange={(onglet) => modifier({ onglet })}
          tabs={ONGLETS_STAND.map((o) => ({ ...o, count: compteurs[o.value as OngletStand] }))}
        />
      }
      search={recherche}
      onSearchChange={setRecherche}
      searchLabel="Rechercher une réservation"
      searchPlaceholder="Exposant, entreprise, référence, téléphone…"
      filters={
        <>
          <FilterSelect label="Offre" value={f.offre} defaultValue={TOUS} onChange={(offre) => modifier({ offre })}
            options={[{ value: TOUS, label: "Toutes" }, ...(Object.keys(OFFRES_STAND) as CodeOffre[]).map((o) => ({ value: o, label: OFFRES_STAND[o].libelle }))]} />
          <FilterSelect label="Domaine" value={f.domaine} defaultValue={TOUS} onChange={(domaine) => modifier({ domaine })}
            options={[{ value: TOUS, label: "Tous" }, ...domaines.map((d) => ({ value: d, label: d })),
              ...(f.domaine !== TOUS && !domaines.includes(f.domaine) ? [{ value: f.domaine, label: f.domaine }] : [])]} />
          <FilterSelect label="Paiement" value={f.paiement} defaultValue={TOUS} onChange={(paiement) => modifier({ paiement })} options={PAIEMENTS} />
        </>
      }
      activeFilters={filtresActifs}
      onReset={reinitialiser}
    />
  )

  return (
    <DashboardLayout>
      <PageHeader
        title="Réservations de stands"
        description="Demandes reçues par le formulaire du site. L'exposant paie avec Wave à l'envoi : seule une demande payée peut être validée avec un numéro de stand ; refuser une demande payée la passe « à rembourser »."
        actions={
          <Button variant="outline" onClick={exporter} disabled={exportEnCours}>
            {exportEnCours ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
            Exporter
          </Button>
        }
      />
      <section aria-label="Indicateurs des stands" className="mb-[18px] grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-[18px] xl:grid-cols-4">
        <StatCard compact icon={BadgeCheck} tone="info" label="Montant validé" value={<Money value={synthese.montantValide} />}
          hint={pluriel(synthese.nbValidees, "stand validé", "stands validés")} />
        <StatCard compact icon={Wallet} tone="success" label="Montant encaissé" value={<Money value={synthese.montantEncaisse} />}
          hint={pluriel(synthese.nbPaiements, "paiement Wave", "paiements Wave")} />
        <StatCard compact icon={Store} tone="warning" label="Payées, à valider" value={synthese.nbAValider}
          hint={synthese.nbAValider ? `${formatMontant(synthese.montantEnSuspens)} en suspens` : "Aucune demande en suspens"} />
        <StatCard compact icon={synthese.nbARembourser ? AlertTriangle : Undo2} tone={synthese.nbARembourser ? "danger" : "info"}
          label="À rembourser" value={synthese.nbARembourser}
          hint={synthese.nbARembourser
            ? <>{formatMontant(synthese.montantARembourser)} dû{superAdmin ? <> · <Link href="/finance/wave" className="font-semibold text-primary underline-offset-2 hover:underline">Compte Wave</Link></> : null}</>
            : "Aucun remboursement dû"} />
      </section>
      <DataTable
        id="table-stands"
        caption="Réservations de stand"
        toolbar={toolbar}
        columns={colonnes}
        rows={filtrees}
        getRowKey={(r) => r.id}
        loading={liste.chargement}
        error={liste.erreur}
        onRetry={liste.recharger}
        pageSize={PAR_PAGE}
        pageSizeOptions={[20, 50, 100]}
        noun={["réservation", "réservations"]}
        sort={lireTri(f.tri, COLONNES_TRIABLES)}
        onSortChange={(tri) => modifier({ tri: ecrireTri(tri) || "-" })}
        page={lirePage(f.page)}
        onPageChange={(page) => modifier({ page: String(page) })}
        empty={reservations.length > 0 ? (
          <EmptyState icon={Store} title="Aucun résultat" message="Aucune demande ne correspond à cet onglet et à ces filtres."
            action={<Button variant="tonal" size="sm" onClick={reinitialiser}>Tout effacer</Button>} />
        ) : (
          <EmptyState icon={Store} title="Aucune réservation" message="Le formulaire du site n'a pas encore reçu de demande de stand." />
        )}
        renderCard={(r) => (
          <div className="rounded-[18px] bg-tint p-4 text-sm">
            <div className="flex items-start justify-between gap-2">
              <button type="button" onClick={() => setOuverte(r.id)} className="min-w-0 text-left focus-visible:shadow-(--focus) focus-visible:outline-none">
                <b className="block break-words font-semibold">{r.entreprise}</b>
                <span className="block break-words text-muted-foreground">{libelleOffre(r.offre)} · {r.domaine}</span>
              </button>
              <Money value={r.prix} className="font-bold" />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {statutPill(r)}
              {paiementPill(r)}
              {standTag(r)}
              <span className="ml-auto">
                <Button variant="ghost" size="sm" onClick={() => setOuverte(r.id)}>Voir<span className="sr-only"> la demande de {r.entreprise}</span></Button>
              </span>
            </div>
          </div>
        )}
      />
      {selection && (
        <FicheReservation key={selection.id} reservation={selection} superAdmin={superAdmin}
          onFermer={() => setOuverte(null)} onMiseAJour={mettreAJour} />
      )}
    </DashboardLayout>
  )
}

function Ligne({ libelle, children }: { libelle: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-2 py-1 text-sm">
      <dt className="text-muted-foreground">{libelle}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  )
}

/** Détail d'une réservation et décisions. */
function FicheReservation({ reservation: r, superAdmin, onFermer, onMiseAJour }: {
  reservation: ReservationStand
  superAdmin: boolean
  onFermer: () => void
  onMiseAJour: (r: ReservationStand) => void
}) {
  const [numeros, setNumeros] = useState(r.stands_attribues.join(", "))
  const [motif, setMotif] = useState(r.motif_refus ?? "")
  const [supplementaires, setSupplementaires] = useState(String(r.badges_supplementaires))
  const [offre, setOffre] = useState<string>(r.offre ?? "")
  const [second, setSecond] = useState(r.exposant2_nom_prenoms ?? "")
  const [sexeSecond, setSexeSecond] = useState<string>(r.exposant2_sexe ?? "")
  const [erreurs, setErreurs] = useState<Record<string, string>>({})
  const [enCours, setEnCours] = useState<string | null>(null)
  const [lien, setLien] = useState<string | null>(null)
  const [confirmeRefus, setConfirmeRefus] = useState(false)
  const paye = standPaye(r.statut_paiement)
  const validable = standValidable(r.statut, r.statut_paiement)

  // Lien personnel de paiement (jeton signé de 30 jours) : copié pour WhatsApp ou SMS, jamais stocké
  const obtenirLien = async () => {
    setEnCours("lien")
    setErreurs({})
    try {
      const { lien: url } = await standsApi.lienPaiement(r.id)
      setLien(url)
      try {
        await navigator.clipboard.writeText(url)
        toast.success("Lien de paiement copié")
      } catch {
        toast.info("Copiez le lien affiché")
      }
    } catch (e) {
      setErreurs({ lien: errorText(e, "Lien de paiement indisponible") })
    } finally {
      setEnCours(null)
    }
  }

  const agir = async (action: string, appel: () => Promise<ReservationStand>, succes: string) => {
    setEnCours(action)
    setErreurs({})
    try {
      onMiseAJour(await appel())
      toast.success(succes)
    } catch (e) {
      setErreurs({ [action]: errorText(e, "Action impossible") })
    } finally {
      setEnCours(null)
    }
  }

  const valider = () => {
    const { numeros: liste, erreur } = analyserNumerosStand(numeros, NUMEROS_PAR_RESERVATION)
    if (erreur) return setErreurs({ valider: erreur })
    agir("valider", () => standsApi.valider(r.id, liste), r.email ? "Réservation validée, email envoyé" : "Réservation validée")
  }
  const refuser = () => {
    if (motif.trim().length < 5) return setErreurs({ refuser: "Motif obligatoire (5 caractères au moins)." })
    setErreurs({})
    setConfirmeRefus(true)
  }
  const confirmerRefus = async () => {
    await agir("refuser", () => standsApi.refuser(r.id, motif.trim()), r.email ? "Réservation refusée, email envoyé" : "Réservation refusée")
    setConfirmeRefus(false)
  }
  const grand = offre === "grand"
  const corrigerOffre = () => {
    if (!(offre in OFFRES_STAND)) return setErreurs({ offre: "Choisissez une offre." })
    if (grand && (second.trim().length < 2 || !sexeSecond)) {
      return setErreurs({ offre: "Grand stand : indiquez le nom, les prénoms et le sexe du second exposant." })
    }
    const donnees = grand
      ? { offre: offre as CodeOffre, exposant2_nom_prenoms: second.trim(), exposant2_sexe: sexeSecond as Sexe }
      : { offre: offre as CodeOffre }
    agir("offre", () => standsApi.corriger(r.id, donnees), "Offre et exposants enregistrés")
  }
  const enregistrerSupplementaires = () => {
    const n = Number(supplementaires)
    if (!Number.isInteger(n) || n < 0 || n > BADGES_SUPPLEMENTAIRES_MAX) {
      return setErreurs({ supplementaires: `Entre 0 et ${BADGES_SUPPLEMENTAIRES_MAX} badges.` })
    }
    agir("supplementaires", () => standsApi.badgesSupplementaires(r.id, n), "Badges supplémentaires enregistrés")
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onFermer() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{r.entreprise}</DialogTitle>
          <DialogDescription>
            <span className="font-mono">{r.reference}</span> · reçue le {formatDate(r.created_at)} ·{" "}
            <StatusBadge tone={STATUTS_STAND[r.statut].ton}>{STATUTS_STAND[r.statut].libelle}</StatusBadge>
          </DialogDescription>
        </DialogHeader>

        <dl>
          <Ligne libelle="Offre">{libelleOffre(r.offre)} · {formaterPrix(r.prix)}</Ligne>
          {exposantsDe(r).map((e, i) => (
            <Ligne key={e.titulaire ? "titulaire" : "second"} libelle={e.titulaire ? "Titulaire" : `Exposant ${i + 1}`}>
              {libelleExposant(e)}
            </Ligne>
          ))}
          <Ligne libelle="Téléphone">{r.telephone}</Ligne>
          <Ligne libelle="Email">{r.email || "—"}</Ligne>
          <Ligne libelle="Domaine">{r.domaine_precision ? `${r.domaine} (${r.domaine_precision})` : r.domaine}</Ligne>
          <Ligne libelle="Électricité">{r.electricite ? "Oui" : "Non"}</Ligne>
          <Ligne libelle="Description">{r.description}</Ligne>
          <Ligne libelle="Logo">
            {r.logo_url ? <a className="text-primary underline" href={r.logo_url} target="_blank" rel="noreferrer noopener">Voir le logo</a> : "Non fourni"}
          </Ligne>
          <Ligne libelle="Règlement">{r.reglement_at ? `Accepté le ${formatDate(r.reglement_at)}` : "Non renseigné"}</Ligne>
          <Ligne libelle="Badges prévus">
            {badgesPrevus(r)} ({exposantsDe(r).length} exposant{exposantsDe(r).length > 1 ? "s" : ""}
            {r.badges_supplementaires ? ` + ${r.badges_supplementaires} supplémentaire${r.badges_supplementaires > 1 ? "s" : ""}` : ""})
          </Ligne>
          {r.decision_par && <Ligne libelle="Décision">{r.decision_par}{r.decision_at ? `, le ${formatDate(r.decision_at)}` : ""}</Ligne>}
          {r.motif_refus && <Ligne libelle="Motif du refus">{r.motif_refus}</Ligne>}
          <Ligne libelle="Paiement">
            <StatusBadge tone={paiementStand(r.statut_paiement).tone}>{paiementStand(r.statut_paiement).label}</StatusBadge>
            {paye && (
              <span className="ml-2 text-muted-foreground">
                le {formatDate(r.paye_at, true)}{r.transaction_id ? <> · <span className="font-mono text-xs">{r.transaction_id}</span></> : null}
              </span>
            )}
          </Ligne>
        </dl>

        {lienPaiementPossible(r.statut, r.statut_paiement) && (
          <div className="space-y-2 rounded-xl bg-tint p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm">
                Paiement non abouti à l&apos;envoi : lien personnel de paiement Wave (valable 30 jours) à renvoyer à
                l&apos;exposant.
              </p>
              <Button variant="outline" size="sm" onClick={obtenirLien} disabled={!!enCours}>
                {enCours === "lien" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Link2 aria-hidden="true" />}
                Copier le lien de paiement
              </Button>
            </div>
            {lien && (
              <div className="flex gap-2">
                <Input readOnly value={lien} aria-label="Lien de paiement" onFocus={(e) => e.target.select()} />
                <Button variant="outline" size="icon" aria-label="Copier le lien"
                  onClick={() => navigator.clipboard?.writeText(lien).then(() => toast.success("Lien copié"), () => {})}>
                  <Copy aria-hidden="true" />
                </Button>
              </div>
            )}
            {erreurs.lien && <p className="text-sm text-destructive-strong" role="alert">{erreurs.lien}</p>}
          </div>
        )}

        <div className="space-y-4 pt-2">
          <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
            <Field id="stand-numeros" label="Numéro de stand" error={erreurs.valider}
              hint={validable ? "Une offre = un stand, ex. A12" : "Validation possible une fois le paiement Wave confirmé."}>
              {(p) => <Input {...p} value={numeros} onChange={(e) => setNumeros(e.target.value)} />}
            </Field>
            <Button onClick={valider} disabled={!!enCours || !validable}
              title={validable ? undefined : "Demande non payée : la validation est possible après le paiement Wave"}>
              {enCours === "valider" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}
              {r.statut === "validee" ? "Modifier le stand" : "Valider"}
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
            <Field id="stand-motif" label="Motif du refus" error={erreurs.refuser}
              hint={paye && r.statut !== "refusee"
                ? "Demande payée : le refus la passe « à rembourser » (super administrateur, page Compte Wave). Motif communiqué par email."
                : "Communiqué à l'exposant par email s'il a donné son adresse"}>
              {(p) => <Textarea {...p} rows={2} maxLength={300} value={motif} onChange={(e) => setMotif(e.target.value)} />}
            </Field>
            <Button variant="destructive" onClick={refuser} disabled={!!enCours}>
              {enCours === "refuser" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <X aria-hidden="true" />}
              Refuser
            </Button>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Corriger l&apos;offre (le prix suit l&apos;offre choisie)</legend>
            <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
              <Field id="stand-offre" label="Offre" error={erreurs.offre}
                hint={grand ? "Le grand stand compte un second exposant." : "Passer au petit stand retire le second exposant."}>
                {(p) => (
                  <Select value={offre} onValueChange={setOffre}>
                    <SelectTrigger id={p.id} aria-describedby={p["aria-describedby"]} aria-invalid={p["aria-invalid"]} className="w-full"><SelectValue placeholder="Choisir…" /></SelectTrigger>
                    <SelectContent>
                      {(Object.keys(OFFRES_STAND) as CodeOffre[]).map((o) => <SelectItem key={o} value={o}>{OFFRES_STAND[o].libelle}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
              </Field>
              <Button variant="outline" onClick={corrigerOffre} disabled={!!enCours}>
                {enCours === "offre" && <Loader2 className="animate-spin" aria-hidden="true" />}
                Enregistrer
              </Button>
            </div>
            {grand && (
              <div className="grid gap-2 sm:grid-cols-[1fr_10rem]">
                <Field id="stand-second" label="Second exposant (nom et prénoms)">
                  {(p) => <Input {...p} maxLength={120} value={second} onChange={(e) => setSecond(e.target.value)} />}
                </Field>
                <Field id="stand-second-sexe" label="Sexe">
                  {(p) => (
                    <Select value={sexeSecond} onValueChange={setSexeSecond}>
                      <SelectTrigger id={p.id} className="w-full"><SelectValue placeholder="Choisir…" /></SelectTrigger>
                      <SelectContent>
                        {(Object.keys(LIBELLES_SEXE) as Sexe[]).map((x) => <SelectItem key={x} value={x}>{LIBELLES_SEXE[x]}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              </div>
            )}
          </fieldset>
          {superAdmin && (
            <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
              <Field id="stand-supplementaires" label="Badges non nominatifs supplémentaires (super administrateur)" error={erreurs.supplementaires}
                hint={`0 à ${BADGES_SUPPLEMENTAIRES_MAX}, en plus des exposants de l'offre (gérant en plus, exception)`}>
                {(p) => <Input {...p} type="number" min={0} max={BADGES_SUPPLEMENTAIRES_MAX} value={supplementaires} onChange={(e) => setSupplementaires(e.target.value)} />}
              </Field>
              <Button variant="outline" onClick={enregistrerSupplementaires} disabled={!!enCours}>Enregistrer</Button>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onFermer}>Fermer</Button>
        </DialogFooter>
        <ConfirmDialog
          open={confirmeRefus}
          title={`Refuser la demande de ${r.entreprise} ?`}
          description={[
            r.email ? "Un email avec le motif est envoyé à l'exposant." : "L'exposant n'a pas donné d'email : prévenez-le vous-même.",
            paye && r.statut !== "refusee" ? "La demande est payée : elle passe « à rembourser »." : "",
          ].filter(Boolean).join(" ")}
          confirmLabel="Refuser la demande"
          busy={enCours === "refuser"}
          onCancel={() => setConfirmeRefus(false)}
          onConfirm={confirmerRefus}
        />
      </DialogContent>
    </Dialog>
  )
}
