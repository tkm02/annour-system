"use client"

// Réservations de stand (lot 6) : demandes reçues par le formulaire public, validées (numéro de stand) ou refusées
// (motif). Offres à prix fixe (petit / grand stand, décisions du 2026-12-07) : exposants nommés, règlement accepté.
// Badges non nominatifs supplémentaires : super_admin seul (l'API refuse les autres rôles).
// Paiement Wave à l'envoi du formulaire (2026-12-14) : seule une demande payée peut être validée ; refuser une demande
// payée la passe « à rembourser » (super_admin, page Compte Wave) ; lien de paiement à renvoyer si le paiement n'a
// pas abouti à l'envoi.
import type React from "react"
import { useCallback, useMemo, useState } from "react"
import { Check, Copy, Download, Link2, Loader2, Store, X } from "lucide-react"
import { toast } from "sonner"

import ConfirmDialog from "@/components/common/confirm-dialog"
import { DataTable, type Column } from "@/components/common/data-table"
import Field from "@/components/common/field"
import { FilterBar } from "@/components/common/filter-bar"
import { PageHeader } from "@/components/common/page-header"
import { EmptyState, errorText } from "@/components/common/states"
import { StatusBadge } from "@/components/common/status-badge"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { StatCard } from "@/components/common/stat-card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/contexts/auth-context"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useListe } from "@/hooks/use-liste"
import { standsApi, type ReservationStand, type StatutReservationStand } from "@/lib/api"
import { telecharger } from "@/lib/documents/generer"
import { toutesLesPages } from "@/lib/documents/sources"
import { formatDate } from "@/lib/format"
import { lienPaiementPossible, paiementStand, standPaye, standValidable } from "@/lib/paiement-wave"
import { canManageAccess } from "@/lib/roles"
import {
  analyserNumerosStand, BADGES_SUPPLEMENTAIRES_MAX, badgesPrevus, exposantsDe, formaterPrix, LIBELLES_SEXE, libelleExposant,
  libelleOffre, NUMEROS_PAR_RESERVATION, OFFRES_STAND, STATUTS_STAND, totauxStands, type CodeOffre, type Sexe, type StatutStand,
} from "@/lib/stands"
import { countLabel, matchesSearch } from "@/lib/table"

const TOUS = "tous"
const chargerReservations = () => toutesLesPages((skip, limit) => standsApi.list({ skip, limit }))

export default function StandsPage() {
  const { user } = useAuth()
  const superAdmin = canManageAccess(user?.role)
  const liste = useListe(chargerReservations, "Impossible de charger les réservations de stand.")
  const [modifiees, setModifiees] = useState<Record<string, ReservationStand>>({})
  const [recherche, setRecherche] = useState("")
  const requete = useDebouncedValue(recherche)
  const [statut, setStatut] = useState<string>(TOUS)
  const [domaine, setDomaine] = useState<string>(TOUS)
  const [offre, setOffre] = useState<string>(TOUS)
  const [paiement, setPaiement] = useState<string>(TOUS)
  const [ouverte, setOuverte] = useState<string | null>(null)
  const [exportEnCours, setExportEnCours] = useState(false)

  const reservations = useMemo(() => liste.donnees.map((r) => modifiees[r.id] ?? r), [liste.donnees, modifiees])
  const mettreAJour = useCallback((r: ReservationStand) => setModifiees((m) => ({ ...m, [r.id]: r })), [])
  const totaux = totauxStands(reservations)
  const domaines = useMemo(() => [...new Set(reservations.map((r) => r.domaine))].sort((a, b) => a.localeCompare(b, "fr")), [reservations])
  const filtrees = useMemo(() => reservations.filter((r) =>
    (statut === TOUS || r.statut === statut) && (domaine === TOUS || r.domaine === domaine) &&
    (offre === TOUS || r.offre === offre) &&
    (paiement === TOUS || (paiement === "non_paye" ? !standPaye(r.statut_paiement) : r.statut_paiement === paiement)) &&
    matchesSearch(requete, [r.reference, r.nom_prenoms, r.exposant2_nom_prenoms ?? "", r.entreprise, r.telephone, r.stands_attribues.join(" ")])
  ), [reservations, statut, domaine, offre, paiement, requete])
  const payees = reservations.filter((r) => r.statut_paiement === "paye")
  const montantEncaisse = payees.reduce((total, r) => total + (r.prix ?? 0), 0)
  const aValider = reservations.filter((r) => r.statut === "en_attente" && r.statut_paiement === "paye").length
  const aRembourser = reservations.filter((r) => r.statut_paiement === "a_rembourser").length
  const selection = reservations.find((r) => r.id === ouverte) ?? null

  const exporter = async () => {
    setExportEnCours(true)
    try {
      // Export fidèle aux filtres affichés (mêmes critères côté API)
      const { blob, filename } = await standsApi.exporter({
        format: "xlsx",
        ...(statut !== TOUS ? { statut: statut as StatutReservationStand } : {}),
        ...(domaine !== TOUS ? { domaine } : {}),
        ...(offre === "petit" || offre === "grand" ? { offre } : {}),
        ...(paiement === "paye" || paiement === "non_paye" || paiement === "a_rembourser" ? { paiement } : {}),
        ...(requete.trim() ? { q: requete.trim().slice(0, 100) } : {}),
      })
      telecharger(blob, filename ?? "reservations-stands.xlsx")
    } catch (e) {
      toast.error(errorText(e, "Export impossible"))
    } finally {
      setExportEnCours(false)
    }
  }

  const colonnes: Column<ReservationStand>[] = [
    {
      id: "exposant", header: "Exposant", sortValue: (r) => r.entreprise,
      cell: (r) => (
        <div className="min-w-0">
          <div className="font-medium">{r.entreprise}</div>
          <div className="text-sm text-muted-foreground">{r.nom_prenoms}</div>
        </div>
      ),
    },
    { id: "reference", header: "Référence", hideBelow: "lg", sortValue: (r) => r.reference, cell: (r) => <span className="font-mono text-xs">{r.reference}</span> },
    {
      id: "offre", header: "Offre", sortValue: (r) => r.prix ?? 0,
      cell: (r) => (
        <div className="min-w-0">
          <div>{libelleOffre(r.offre)}</div>
          <div className="text-sm text-muted-foreground tabular-nums">{formaterPrix(r.prix)}</div>
        </div>
      ),
    },
    { id: "domaine", header: "Domaine", hideBelow: "lg", sortValue: (r) => r.domaine, cell: (r) => r.domaine_precision ? `${r.domaine} (${r.domaine_precision})` : r.domaine },
    {
      id: "stands", header: "Stand", sortValue: (r) => r.stands_attribues.join(",") || "~",
      cell: (r) => r.stands_attribues.length ? <span className="font-medium">{r.stands_attribues.join(", ")}</span> : <span className="text-muted-foreground">À attribuer</span>,
    },
    { id: "badges", header: "Badges", hideBelow: "sm", sortValue: (r) => badgesPrevus(r), cell: (r) => badgesPrevus(r) },
    { id: "electricite", header: "Électricité", hideBelow: "lg", sortValue: (r) => (r.electricite ? 1 : 0), cell: (r) => (r.electricite ? "Oui" : "Non") },
    { id: "statut", header: "Statut", sortValue: (r) => r.statut, cell: (r) => <StatusBadge tone={STATUTS_STAND[r.statut].ton}>{STATUTS_STAND[r.statut].libelle}</StatusBadge> },
    {
      id: "paiement", header: "Paiement", sortValue: (r) => r.statut_paiement ?? "non_paye",
      cell: (r) => <StatusBadge tone={paiementStand(r.statut_paiement).tone}>{paiementStand(r.statut_paiement).label}</StatusBadge>,
    },
    { id: "date", header: "Reçue le", hideBelow: "xl", sortValue: (r) => r.created_at, cell: (r) => formatDate(r.created_at) },
    {
      id: "actions", header: <span className="sr-only">Actions</span>, align: "right",
      cell: (r) => <Button variant="outline" size="sm" onClick={() => setOuverte(r.id)}>Voir</Button>,
    },
  ]

  const reinitialiser = () => { setRecherche(""); setStatut(TOUS); setDomaine(TOUS); setOffre(TOUS); setPaiement(TOUS) }

  const filtresActifs = [
    ...(statut !== TOUS ? [{ label: `Statut : ${STATUTS_STAND[statut as StatutStand].libelle}`, onRemove: () => setStatut(TOUS) }] : []),
    ...(domaine !== TOUS ? [{ label: `Domaine : ${domaine}`, onRemove: () => setDomaine(TOUS) }] : []),
    ...(offre !== TOUS ? [{ label: `Offre : ${libelleOffre(offre)}`, onRemove: () => setOffre(TOUS) }] : []),
    ...(paiement !== TOUS ? [{ label: `Paiement : ${paiement === "paye" ? "payé" : paiement === "a_rembourser" ? "à rembourser" : "non payé"}`, onRemove: () => setPaiement(TOUS) }] : []),
  ]

  return (
    <DashboardLayout>
      <PageHeader
        title="Réservations de stand"
        description="Demandes reçues par le formulaire du site : validation avec un numéro de stand, ou refus motivé. L'exposant paie avec Wave à l'envoi du formulaire : seule une demande payée peut être validée (numéro de stand) ; un refus d'une demande payée la passe « à rembourser ». Un email est envoyé à l'exposant quand il a donné son adresse."
        actions={
          <Button variant="outline" onClick={exporter} disabled={exportEnCours}>
            {exportEnCours ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
            Exporter (Excel)
          </Button>
        }
      />
      <div className="mb-6 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4 md:gap-4">
        <StatCard label="Demandes" value={totaux.demandes} />
        <StatCard label="En attente" value={totaux.enAttente} />
        <StatCard label="À valider (payées)" value={aValider} />
        <StatCard label="Validées" value={totaux.validees} />
        <StatCard label="Montant des demandes validées" value={formaterPrix(totaux.montantValide)} />
        <StatCard label="Payées (Wave)" value={payees.length} />
        <StatCard label="Montant encaissé" value={formaterPrix(montantEncaisse)} />
        <StatCard label="À rembourser" value={aRembourser} />
      </div>
      <FilterBar
        search={recherche}
        onSearchChange={setRecherche}
        searchLabel="Rechercher une réservation"
        searchPlaceholder="Exposant, entreprise, référence, téléphone ou stand…"
        filters={
          <>
            <Select value={statut} onValueChange={setStatut}>
              <SelectTrigger className="w-full bg-card sm:w-44" aria-label="Filtrer par statut"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TOUS}>Tous les statuts</SelectItem>
                {(Object.keys(STATUTS_STAND) as StatutStand[]).map((s) => <SelectItem key={s} value={s}>{STATUTS_STAND[s].libelle}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={offre} onValueChange={setOffre}>
              <SelectTrigger className="w-full bg-card sm:w-40" aria-label="Filtrer par offre"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TOUS}>Toutes les offres</SelectItem>
                {(Object.keys(OFFRES_STAND) as CodeOffre[]).map((o) => <SelectItem key={o} value={o}>{OFFRES_STAND[o].libelle}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={paiement} onValueChange={setPaiement}>
              <SelectTrigger className="w-full bg-card sm:w-40" aria-label="Filtrer par paiement"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TOUS}>Tous les paiements</SelectItem>
                <SelectItem value="paye">Payées</SelectItem>
                <SelectItem value="non_paye">Non payées</SelectItem>
                <SelectItem value="a_rembourser">À rembourser</SelectItem>
              </SelectContent>
            </Select>
            <Select value={domaine} onValueChange={setDomaine}>
              <SelectTrigger className="w-full bg-card sm:w-56" aria-label="Filtrer par domaine"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TOUS}>Tous les domaines</SelectItem>
                {domaines.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
              </SelectContent>
            </Select>
          </>
        }
        activeFilters={filtresActifs}
        onReset={reinitialiser}
        count={reservations.length ? countLabel(filtrees.length, reservations.length, "réservation", "réservations") : undefined}
      />
      <DataTable
        caption="Réservations de stand"
        columns={colonnes}
        rows={filtrees}
        getRowKey={(r) => r.id}
        loading={liste.chargement}
        error={liste.erreur}
        onRetry={liste.recharger}
        pageSize={25}
        empty={reservations.length > 0 ? (
          <EmptyState icon={Store} title="Aucun résultat" message="Aucune demande ne correspond à ces filtres."
            action={<Button variant="outline" onClick={reinitialiser}>Réinitialiser les filtres</Button>} />
        ) : (
          <EmptyState icon={Store} title="Aucune réservation" message="Le formulaire du site n'a pas encore reçu de demande de stand." />
        )}
        renderCard={(r) => (
          <div className="space-y-2 rounded-lg border border-border bg-card p-3 text-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="break-words font-medium">{r.entreprise}</p>
                <p className="break-words text-muted-foreground">{r.nom_prenoms}</p>
              </div>
              <StatusBadge tone={STATUTS_STAND[r.statut].ton}>{STATUTS_STAND[r.statut].libelle}</StatusBadge>
            </div>
            <p>{libelleOffre(r.offre)} · <span className="tabular-nums">{formaterPrix(r.prix)}</span></p>
            <p className="text-muted-foreground">
              Stand : {r.stands_attribues.length ? r.stands_attribues.join(", ") : "à attribuer"} · reçue le {formatDate(r.created_at)}
              <span className="block font-mono text-xs">{r.reference}</span>
            </p>
            <div className="flex items-center justify-between gap-2">
              <StatusBadge tone={paiementStand(r.statut_paiement).tone}>{paiementStand(r.statut_paiement).label}</StatusBadge>
              <Button variant="outline" size="sm" onClick={() => setOuverte(r.id)}>Voir<span className="sr-only"> la demande de {r.entreprise}</span></Button>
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
          <div className="space-y-2 rounded-md border border-border p-3">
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
            {erreurs.lien && <p className="text-sm text-destructive" role="alert">{erreurs.lien}</p>}
          </div>
        )}

        <div className="space-y-4 border-t border-border pt-4">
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
