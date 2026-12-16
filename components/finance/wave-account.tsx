"use client"

// Compte Wave Business (2026-12-14) : solde réel, comparaisons avec la comptabilité, import du relevé et suivi des
// sessions de paiement. Finances et super_admin (l'API refuse les autres : 403) ; remboursement : super_admin seul.
import type React from "react"
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, Download, Info, Landmark, Loader2, Receipt, RefreshCw,
  Scale, Search, Store, Undo2, Wallet,
} from "lucide-react"

import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar } from "@/components/common/filter-bar"
import Pager from "@/components/common/pager"
import { StatCard, StatGrid, StatGridSkeleton, type Tone as StatTone } from "@/components/common/stat-card"
import { StatusBadge } from "@/components/common/status-badge"
import { EmptyState, ErrorState, errorText } from "@/components/common/states"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/contexts/auth-context"
import {
  waveFinanceApi, type AttenduWave, type ComparaisonWave, type SessionWaveFinance, type SoldeWave,
} from "@/lib/api"
import { formatDate, formatMontant } from "@/lib/format"
import {
  MOTIF_REMBOURSEMENT_MAX, STATUTS_SESSION_FILTRES, casEcartWave, estRemboursable, estVerifiable, montantSigne, operationWave,
  periodeParDefaut, statutSessionWave, tauxEncaissement, tonEcart, validerMotifRemboursement, validerPeriodeImport,
  type Ton,
} from "@/lib/paiement-wave"
import { canRefundWave } from "@/lib/roles"
import { countLabel } from "@/lib/table"

const LIMIT = 20
const signe = (valeur: number | null | undefined) => montantSigne(valeur, formatMontant)
const TON_CARTE: Record<Ton, StatTone> = {
  neutral: "default", info: "info", success: "success", warning: "warning", danger: "danger",
}

// ===================== Solde =====================

function SoldeCard({ solde, erreur, chargement, onActualiser }: {
  solde: SoldeWave | null
  erreur: string | null
  chargement: boolean
  onActualiser: () => void
}) {
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="text-base">Solde du compte Wave Business</CardTitle>
          <CardDescription>Lu chez Wave (une minute de cache) ; chaque lecture est conservée dans l&apos;historique.</CardDescription>
        </div>
        <Button type="button" size="sm" variant="outline" className="gap-2 self-start" onClick={onActualiser} disabled={chargement}>
          <RefreshCw className={chargement ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden="true" /> Actualiser
        </Button>
      </CardHeader>
      <CardContent className="space-y-3" aria-live="polite">
        {erreur ? (
          <p className="text-sm text-destructive-strong" role="alert">{erreur}</p>
        ) : !solde ? (
          <p className="text-sm text-muted-foreground">Lecture du solde…</p>
        ) : (
          <>
            {solde.simulation && (
              <StatusBadge tone="warning" icon={AlertTriangle} className="whitespace-normal">Simulateur (testbed) : ce n&apos;est pas un vrai solde</StatusBadge>
            )}
            <p className="text-3xl font-bold tabular-nums">{formatMontant(solde.montant)}</p>
            <p className="text-xs text-muted-foreground">
              Lu le {formatDate(solde.consulte_at, true)} {solde.source === "cache" ? "(lecture récente réutilisée)" : ""}
            </p>
            {solde.historique.length > 1 && (
              <details className="text-sm">
                <summary className="cursor-pointer py-1.5 text-muted-foreground">Historique des soldes ({solde.historique.length})</summary>
                <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto">
                  {[...solde.historique].reverse().map((h, index) => (
                    <li key={`${h.consulte_at}-${index}`} className="flex justify-between gap-3 tabular-nums">
                      <span className="text-muted-foreground">{formatDate(h.consulte_at, true)}</span>
                      <span>{formatMontant(h.montant)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}

// ===================== Import du relevé =====================

function ImportReleve({ onImporte }: { onImporte: () => void }) {
  const [periode, setPeriode] = useState(periodeParDefaut)
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)

  const importer = async (event: React.FormEvent) => {
    event.preventDefault()
    const probleme = validerPeriodeImport(periode.du, periode.au)
    setErreur(probleme)
    if (probleme) return
    setEnCours(true)
    try {
      const resultat = await waveFinanceApi.importerReleve(periode.du, periode.au)
      toast.success(`Relevé importé : ${resultat.nouvelles} nouvelle(s) opération(s), ${resultat.mises_a_jour} mise(s) à jour`)
      onImporte()
    } catch (err) {
      setErreur(errorText(err, "Import du relevé impossible"))
    } finally {
      setEnCours(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Relevé Wave</CardTitle>
        <CardDescription>
          Importez les opérations du compte (31 jours au plus par import). Réimporter une période est sans risque.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={importer} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end" noValidate>
          <div className="space-y-1">
            <Label htmlFor="releve-du">Du</Label>
            <Input id="releve-du" type="date" value={periode.du} onChange={(e) => setPeriode((p) => ({ ...p, du: e.target.value }))} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="releve-au">Au</Label>
            <Input id="releve-au" type="date" value={periode.au} max={periodeParDefaut().au}
              onChange={(e) => setPeriode((p) => ({ ...p, au: e.target.value }))} />
          </div>
          <Button type="submit" className="gap-2" disabled={enCours}>
            {enCours ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
            Importer le relevé
          </Button>
        </form>
        {erreur && <p className="mt-2 text-sm text-destructive-strong" role="alert">{erreur}</p>}
      </CardContent>
    </Card>
  )
}

// ===================== Comparaisons =====================

function AttenduCard({ titre, icone: Icone, donnees }: {
  titre: string
  icone: typeof Receipt
  donnees: AttenduWave
}) {
  const payes = donnees.payees ?? donnees.payes ?? 0
  const taux = tauxEncaissement(donnees.encaisse, donnees.attendu)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Icone className="h-4 w-4" aria-hidden="true" /> {titre} : attendu / encaissé
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <Progress value={taux} aria-label={`${taux} % encaissé`} />
        <p className="tabular-nums">{payes} / {donnees.nombre} payé(s) — {taux} %</p>
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2 tabular-nums">
          <div><dt className="text-xs text-muted-foreground">Attendu</dt><dd>{formatMontant(donnees.attendu)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Encaissé</dt><dd>{formatMontant(donnees.encaisse)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Reste</dt><dd>{formatMontant(donnees.reste)}</dd></div>
        </dl>
      </CardContent>
    </Card>
  )
}

type ARembourser = Pick<SessionWaveFinance, "id" | "objet" | "reference" | "montant">

function Comparaisons({ donnees, peutRembourser, onRembourser }: {
  donnees: ComparaisonWave
  peutRembourser: boolean
  onRembourser: (paiement: ARembourser) => void
}) {
  const { releve, rapprochement, controle_recus: recus } = donnees
  const sansReleve = releve.operations === 0
  const standsARembourser = donnees.stands_a_rembourser ?? []
  return (
    <div className="space-y-6">
      {standsARembourser.length > 0 && (
        <Card className="border-warning/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Undo2 className="h-4 w-4" aria-hidden="true" /> Stands refusés à rembourser ({standsARembourser.length})
            </CardTitle>
            <CardDescription>
              Demandes payées à l&apos;envoi puis refusées par l&apos;organisation : remboursement par le super
              administrateur.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {standsARembourser.map((s) => (
                <li key={s.reference} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm">
                  <span>
                    <span className="font-medium">{s.entreprise}</span>{" "}
                    <span className="font-mono text-xs">{s.reference}</span> ·{" "}
                    <span className="tabular-nums">{formatMontant(s.montant_paye ?? s.montant)}</span>
                  </span>
                  {peutRembourser && s.paiement_id ? (
                    <Button size="sm" variant="outline" className="gap-1"
                      aria-label={`Rembourser le paiement du stand ${s.reference}`}
                      onClick={() => onRembourser({ id: s.paiement_id as string, objet: "stand", reference: s.reference,
                        montant: s.montant_paye ?? s.montant ?? 0 })}>
                      <Undo2 className="h-4 w-4" aria-hidden="true" /> Rembourser
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {s.paiement_id ? "Remboursement : super administrateur" : "Session Wave introuvable : vérifier"}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      <StatGrid label="Comparaisons" className="lg:grid-cols-3 xl:grid-cols-3">
        <StatCard
          label="Solde Wave − solde comptable"
          value={signe(donnees.ecart_solde)}
          icon={Scale}
          tone={TON_CARTE[tonEcart(donnees.ecart_solde)]}
          hint={donnees.solde_wave
            ? `Wave ${formatMontant(donnees.solde_wave.montant)} · comptabilité ${formatMontant(donnees.solde_comptable)}`
            : "Solde Wave pas encore lu"}
        />
        <StatCard
          label="Relevé Wave − Finance (mode Wave)"
          value={sansReleve ? "—" : signe(donnees.ecart_releve_compta)}
          icon={Landmark}
          tone={sansReleve ? "default" : TON_CARTE[tonEcart(donnees.ecart_releve_compta)]}
          hint={sansReleve ? "Importez le relevé pour comparer"
            : `Relevé ${formatMontant(releve.entrees_brutes - releve.sorties)} · Finance ${formatMontant(donnees.comptabilite_wave.entrees - donnees.comptabilite_wave.sorties)}`}
        />
        <StatCard
          label="Frais Wave de la période"
          value={formatMontant(releve.frais)}
          icon={Receipt}
          hint={sansReleve ? "Selon le relevé importé" : `${releve.operations} opération(s) sur ${releve.jours_importes} jour(s)`}
        />
      </StatGrid>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <AttenduCard titre="Inscriptions" icone={Receipt} donnees={donnees.attendu.inscriptions} />
        <AttenduCard titre="Stands" icone={Store} donnees={donnees.attendu.stands} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Relevé importé</CardTitle>
            <CardDescription>
              {sansReleve ? "Aucune opération importée pour cette édition."
                : `Du ${formatDate(releve.premier_jour)} au ${formatDate(releve.dernier_jour)} (${releve.jours_importes} jour(s) importé(s)).`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-3 text-sm tabular-nums">
              <div><dt className="text-xs text-muted-foreground">Entrées brutes</dt><dd>{formatMontant(releve.entrees_brutes)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Frais</dt><dd>{formatMontant(releve.frais)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Entrées nettes</dt><dd>{formatMontant(releve.entrees_nettes)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Sorties</dt><dd>{formatMontant(releve.sorties)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Variation</dt><dd>{signe(releve.variation)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Dernier solde du relevé</dt><dd>{releve.dernier_solde_releve === null ? "—" : formatMontant(releve.dernier_solde_releve)}</dd></div>
            </dl>
            {Object.keys(releve.par_type).length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {Object.entries(releve.par_type).map(([type, ligne]) => (
                  <li key={type} className="flex justify-between gap-3 tabular-nums">
                    <span>{operationWave(type)}</span>
                    <span>{ligne.nombre} · {signe(ligne.montant)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Comptabilité Finance (mode Wave)</CardTitle>
            <CardDescription>Entrées et sorties enregistrées avec le mode de paiement « Wave ».</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-3 text-sm tabular-nums">
              <div><dt className="text-xs text-muted-foreground">Entrées</dt><dd>{formatMontant(donnees.comptabilite_wave.entrees)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Sorties</dt><dd>{formatMontant(donnees.comptabilite_wave.sorties)}</dd></div>
            </dl>
            <ul className="mt-3 space-y-1 text-sm">
              {Object.entries(donnees.comptabilite_wave.par_categorie).map(([categorie, montant]) => (
                <li key={categorie} className="flex justify-between gap-3 tabular-nums">
                  <span>{categorie}</span><span>{signe(montant)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rapprochement sessions ↔ relevé</CardTitle>
          <CardDescription>
            {rapprochement.rapproches} paiement(s) rapproché(s) sur {rapprochement.sessions} session(s) ;
            {" "}{rapprochement.ecarts.length} écart(s).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rapprochement.ecarts.length === 0 ? (sansReleve ? (
            // Contrôle non fait : jamais présenté comme un contrôle réussi
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Info className="h-4 w-4 shrink-0" aria-hidden="true" /> Rapprochement impossible : importez d&apos;abord le relevé Wave.
            </p>
          ) : (
            <p className="flex items-center gap-2 text-sm text-success-strong">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Aucun écart.
            </p>
          )
          ) : (
            <ul className="space-y-2">
              {rapprochement.ecarts.map((e, index) => (
                <li key={`${e.session_id}-${index}`} className="space-y-1 rounded-md border p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone="warning">{casEcartWave(e.cas).label}</StatusBadge>
                    {e.reference && <span className="font-mono text-xs">{e.objet} {e.reference}</span>}
                    <span className="text-muted-foreground">{formatDate(e.date, true)}</span>
                  </div>
                  <p className="tabular-nums">
                    En base : {e.montant_base === null ? "—" : formatMontant(e.montant_base)} · chez Wave :{" "}
                    {e.montant_wave === null ? "—" : formatMontant(e.montant_wave)}
                    {e.transaction_id && <> · <span className="font-mono text-xs">{e.transaction_id}</span></>}
                  </p>
                  <p className="text-xs text-muted-foreground">{casEcartWave(e.cas).action}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {recus.total > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Anciens paiements par reçu retrouvés dans le relevé</CardTitle>
            <CardDescription>
              Inscriptions validées par reçu (lecture automatique ou manuelle) dont l&apos;ID de transaction figure au relevé.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="tabular-nums">{recus.trouves} / {recus.total} retrouvé(s).</p>
            {!recus.fiable && <p className="text-muted-foreground">Relevé non importé : contrôle impossible.</p>}
            {recus.fiable && recus.introuvables.length > 0 && (
              <p>Introuvables : <span className="font-mono text-xs">{recus.introuvables.join(", ")}</span></p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ===================== Sessions =====================

function RemboursementDialog({ session, onClose, onFait }: {
  session: ARembourser | null
  onClose: () => void
  onFait: () => void
}) {
  const [motif, setMotif] = useState("")
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)

  const rembourser = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!session) return
    const probleme = validerMotifRemboursement(motif)
    setErreur(probleme)
    if (probleme) return
    setEnCours(true)
    try {
      await waveFinanceApi.rembourser(session.id, motif.trim())
      toast.success("Paiement remboursé")
      onFait()
      onClose()
    } catch (err) {
      setErreur(errorText(err, "Remboursement impossible"))
    } finally {
      setEnCours(false)
    }
  }

  return (
    <Dialog open={!!session} onOpenChange={(open) => !open && !enCours && onClose()}>
      <DialogContent>
        <form onSubmit={rembourser} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Rembourser ce paiement Wave ?</DialogTitle>
            <DialogDescription>
              {session && `${session.objet === "stand" ? "Stand" : "Inscription"} ${session.reference}, ${formatMontant(session.montant)}. `}
              Wave reverse le montant au payeur. Pour un paiement confirmé, l&apos;inscription ou le stand repasse en
              « remboursé » et une sortie « Remboursement » est enregistrée. Action irréversible.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="motif-remboursement">Motif *</Label>
            <Textarea id="motif-remboursement" value={motif} maxLength={MOTIF_REMBOURSEMENT_MAX} rows={3}
              placeholder="Ex. Double paiement constaté le 14/12" onChange={(e) => setMotif(e.target.value)}
              aria-invalid={erreur ? true : undefined} aria-describedby={erreur ? "motif-remboursement-erreur" : undefined} />
            {erreur && <p id="motif-remboursement-erreur" className="text-sm text-destructive-strong" role="alert">{erreur}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={enCours}>Annuler</Button>
            <Button type="submit" variant="destructive" className="gap-2" disabled={enCours}>
              {enCours && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} Rembourser
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Sessions({ peutRembourser, onChange, version }: { peutRembourser: boolean; onChange: () => void; version: number }) {
  const [statut, setStatut] = useState("tous")
  const [objet, setObjet] = useState("tous")
  const [recherche, setRecherche] = useState("")
  const [reference, setReference] = useState("")
  const [page, setPage] = useState(1)
  const [lignes, setLignes] = useState<SessionWaveFinance[]>([])
  const [total, setTotal] = useState(0)
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)
  const [verification, setVerification] = useState<string | null>(null)
  const [aRembourser, setARembourser] = useState<SessionWaveFinance | null>(null)

  const charger = useCallback(async () => {
    setChargement(true)
    setErreur(null)
    try {
      const reponse = await waveFinanceApi.sessions({
        statut: statut === "tous" ? undefined : statut,
        objet: objet === "tous" ? undefined : objet,
        reference: reference || undefined,
        page,
        limit: LIMIT,
      })
      setLignes(reponse.data)
      setTotal(reponse.total)
    } catch (err) {
      setErreur(errorText(err, "Sessions de paiement indisponibles"))
    } finally {
      setChargement(false)
    }
  }, [statut, objet, reference, page])

  useEffect(() => {
    charger()
  }, [charger, version])

  const verifier = async (session: SessionWaveFinance) => {
    setVerification(session.id)
    try {
      const resultat = await waveFinanceApi.verifier(session.id)
      toast.success(`Session ${statutSessionWave(resultat.statut).label.toLowerCase()} chez Wave`)
      onChange()
    } catch (err) {
      toast.error(errorText(err, "Vérification impossible"))
    } finally {
      setVerification(null)
    }
  }

  const actions = (s: SessionWaveFinance) => (
    <div className="flex flex-wrap justify-end gap-2">
      {estVerifiable(s.statut) && (
        <Button size="sm" variant="outline" className="gap-1" disabled={verification === s.id} onClick={() => verifier(s)}
          aria-label={`Vérifier chez Wave la session de ${s.reference}`}>
          {verification === s.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Search className="h-4 w-4" aria-hidden="true" />}
          Vérifier
        </Button>
      )}
      {peutRembourser && estRemboursable(s.statut) && (
        <Button size="sm" variant="outline" className="gap-1" onClick={() => setARembourser(s)}
          aria-label={`Rembourser le paiement de ${s.reference}`}>
          <Undo2 className="h-4 w-4" aria-hidden="true" /> Rembourser
        </Button>
      )}
    </div>
  )

  const statutCellule = (s: SessionWaveFinance) => {
    const info = statutSessionWave(s.statut)
    return (
      <>
        <StatusBadge tone={info.tone}>{info.label}</StatusBadge>
        {s.erreur && <p className="mt-1 text-xs text-muted-foreground">{s.erreur}</p>}
      </>
    )
  }

  const colonnes: Column<SessionWaveFinance>[] = [
    { id: "date", header: "Créée le", cell: (s) => <span className="whitespace-nowrap">{formatDate(s.created_at, true)}</span> },
    { id: "objet", header: "Objet", cell: (s) => <span>{s.objet === "stand" ? "Stand" : "Inscription"} <span className="font-mono text-xs">{s.reference}</span></span> },
    { id: "montant", header: "Montant", align: "right", cell: (s) => <span className="whitespace-nowrap tabular-nums">{formatMontant(s.montant)}</span> },
    { id: "statut", header: "Statut", cell: statutCellule },
    { id: "transaction", header: "Transaction", hideBelow: "lg", cell: (s) => <span className="font-mono text-xs">{s.transaction_id ?? "—"}</span> },
    { id: "paye", header: "Payée le", hideBelow: "lg", cell: (s) => <span className="whitespace-nowrap">{formatDate(s.paye_at, true)}</span> },
    { id: "actions", header: <span className="sr-only">Actions</span>, align: "right", cell: actions },
  ]

  return (
    <section aria-label="Sessions de paiement Wave" className="space-y-3">
      <h2 className="text-lg font-semibold">Sessions de paiement</h2>
      <form role="search" aria-label="Rechercher une session"
        onSubmit={(e) => { e.preventDefault(); setPage(1); setReference(recherche.trim()) }}>
        <FilterBar
          search={recherche}
          onSearchChange={setRecherche}
          searchLabel="Référence"
          searchPlaceholder="Matricule ou référence de stand exacte"
          filters={
            <>
              <Select value={statut} onValueChange={(v) => { setStatut(v); setPage(1) }}>
                <SelectTrigger className="w-full bg-card sm:w-52" aria-label="Filtrer par statut"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="tous">Tous les statuts</SelectItem>
                  {STATUTS_SESSION_FILTRES.map((s) => <SelectItem key={s} value={s}>{statutSessionWave(s).label}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={objet} onValueChange={(v) => { setObjet(v); setPage(1) }}>
                <SelectTrigger className="w-full bg-card sm:w-44" aria-label="Filtrer par objet"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="tous">Inscriptions et stands</SelectItem>
                  <SelectItem value="inscription">Inscriptions</SelectItem>
                  <SelectItem value="stand">Stands</SelectItem>
                </SelectContent>
              </Select>
            </>
          }
          actions={<Button type="submit" variant="outline">Rechercher</Button>}
          count={!chargement && !erreur ? countLabel(total, total, "session", "sessions") : undefined}
        />
      </form>
      <DataTable
        caption="Sessions de paiement Wave"
        columns={colonnes}
        rows={lignes}
        getRowKey={(s) => s.id}
        loading={chargement}
        error={erreur}
        onRetry={charger}
        empty={<EmptyState icon={Wallet} title="Aucune session" message="Aucun paiement Wave pour ce filtre." />}
        renderCard={(s) => (
          <div className="space-y-2 rounded-lg border border-border bg-card p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">{s.objet === "stand" ? "Stand" : "Inscription"} <span className="font-mono text-xs">{s.reference}</span></p>
                <p className="text-xs text-muted-foreground">{formatDate(s.created_at, true)}</p>
              </div>
              <p className="shrink-0 text-sm font-semibold tabular-nums">{formatMontant(s.montant)}</p>
            </div>
            <div>{statutCellule(s)}</div>
            {actions(s)}
          </div>
        )}
      />
      {!erreur && total > 0 && <Pager page={page} limit={LIMIT} total={total} onPageChange={setPage} disabled={chargement} />}
      {/* key : motif et erreur remis à zéro pour chaque paiement */}
      <RemboursementDialog key={aRembourser?.id ?? "aucun"} session={aRembourser} onClose={() => setARembourser(null)} onFait={onChange} />
    </section>
  )
}

// ===================== Page =====================

export default function WaveAccount() {
  const { user } = useAuth()
  const [solde, setSolde] = useState<SoldeWave | null>(null)
  const [erreurSolde, setErreurSolde] = useState<string | null>(null)
  const [lectureSolde, setLectureSolde] = useState(false)
  const [comparaison, setComparaison] = useState<ComparaisonWave | null>(null)
  const [erreurComparaison, setErreurComparaison] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const [standARembourser, setStandARembourser] = useState<ARembourser | null>(null)
  const peutRembourser = canRefundWave(user?.role)

  const lireSolde = useCallback(async (forcer = false) => {
    setLectureSolde(true)
    setErreurSolde(null)
    try {
      setSolde(await waveFinanceApi.solde(forcer))
    } catch (err) {
      setErreurSolde(errorText(err, "Solde Wave indisponible"))
    } finally {
      setLectureSolde(false)
    }
  }, [])

  const comparer = useCallback(async () => {
    setErreurComparaison(null)
    try {
      setComparaison(await waveFinanceApi.comparaison())
    } catch (err) {
      setErreurComparaison(errorText(err, "Comparaisons indisponibles"))
    }
  }, [])

  useEffect(() => {
    lireSolde()
  }, [lireSolde])

  useEffect(() => {
    comparer()
  }, [comparer, version])

  const rafraichir = () => setVersion((v) => v + 1)

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SoldeCard solde={solde} erreur={erreurSolde} chargement={lectureSolde}
          onActualiser={async () => { await lireSolde(true); rafraichir() }} />
        <ImportReleve onImporte={rafraichir} />
      </div>

      {erreurComparaison ? (
        <ErrorState message={erreurComparaison} onRetry={comparer} />
      ) : !comparaison ? (
        <StatGridSkeleton count={3} />
      ) : (
        <Comparaisons donnees={comparaison} peutRembourser={peutRembourser} onRembourser={setStandARembourser} />
      )}

      <Alert>
        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        <AlertTitle>Lecture des écarts</AlertTitle>
        <AlertDescription>
          Un écart positif signifie « plus chez Wave qu&apos;en comptabilité » (ex. dépôt non saisi) ; un écart négatif,
          l&apos;inverse (ex. sortie Wave non saisie, frais <ArrowDownRight className="inline h-3 w-3" aria-hidden="true" />).
          Les montants Finance sont bruts (frais Wave compris).
        </AlertDescription>
      </Alert>

      <Sessions peutRembourser={peutRembourser} onChange={rafraichir} version={version} />
      <RemboursementDialog key={standARembourser?.id ?? "aucun-stand"} session={standARembourser}
        onClose={() => setStandARembourser(null)} onFait={rafraichir} />
    </div>
  )
}
