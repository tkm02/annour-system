"use client"

import type React from "react"
import { useCallback, useEffect, useRef, useState } from "react"
import { CheckCircle2, Eye, Loader2, Wallet } from "lucide-react"
import { toast } from "sonner"

import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar } from "@/components/common/filter-bar"
import Pager from "@/components/common/pager"
import { EmptyState, ErrorState, LoadingState, errorText } from "@/components/common/states"
import ExpirationsPanel from "@/components/finance/expirations-panel"
import PaymentStatusBadge from "@/components/finance/payment-status-badge"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  ApiError, paymentsApi, type PaiementListItem, type PaymentDecision, type PaymentDetail,
} from "@/lib/api"
import { useAuth } from "@/contexts/auth-context"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { echeancePaiement } from "@/lib/expiration-inscriptions"
import { ESPECES, MODES_PAIEMENT, MOTIF_MAX, validateDecision } from "@/lib/finance-forms"
import { canWriteFinance } from "@/lib/roles"
import { formatDate, formatMontant } from "@/lib/format"
import { methodePaiement } from "@/lib/paiement-wave"
import { isPaymentVerified, paymentStatusInfo } from "@/lib/payment-status"
import { countLabel } from "@/lib/table"

const LIMIT = 20
const STATUT_DEFAUT = "a_traiter"
const STATUT_OPTIONS = [
  { value: "a_traiter", label: "À traiter (en attente, rejetés, erreurs)" },
  { value: "en_attente", label: "En attente" },
  { value: "rejete", label: "Rejetés" },
  { value: "erreur", label: "Erreurs de vérification" },
  { value: "verifie", label: "Vérifiés" },
  { value: "completed", label: "Vérifiés (historique)" },
  { value: "rembourse", label: "Remboursés" },
  { value: "expiree", label: "Expirés (non payés)" },
]

function DecisionPanel({ detail, onDone }: { detail: PaymentDetail; onDone: () => void }) {
  const [decision, setDecision] = useState<"verifie" | "rejete">("verifie")
  const [transactionId, setTransactionId] = useState(detail.transaction_id ?? "")
  const [mode, setMode] = useState("Wave")
  const [motif, setMotif] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)

  const payload: PaymentDecision = {
    decision,
    motif: motif.trim(),
    ...(decision === "verifie" ? { mode_paiement: mode } : {}),
    ...(decision === "verifie" && mode !== ESPECES ? { transaction_id: transactionId.trim() } : {}),
  }

  const askConfirmation = (event: React.FormEvent) => {
    event.preventDefault()
    const problem = validateDecision(payload)
    setError(problem)
    if (!problem) setConfirming(true)
  }

  const submit = async () => {
    setSaving(true)
    try {
      const result = await paymentsApi.decide(detail.matricule, payload)
      toast.success(result.message || "Décision enregistrée")
      setConfirming(false)
      onDone()
    } catch (err) {
      setConfirming(false)
      setError(errorText(err, "La décision n'a pas pu être enregistrée"))
      if (err instanceof ApiError && err.status === 409) onDone()
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={askConfirmation} className="space-y-4 border-t pt-4" noValidate>
      <h3 className="font-semibold">Décision manuelle</h3>
      <RadioGroup value={decision} onValueChange={(v) => setDecision(v as "verifie" | "rejete")} className="flex gap-6">
        <div className="flex items-center gap-2">
          <RadioGroupItem value="verifie" id="decision-verifie" />
          <Label htmlFor="decision-verifie">Valider le paiement</Label>
        </div>
        <div className="flex items-center gap-2">
          <RadioGroupItem value="rejete" id="decision-rejete" />
          <Label htmlFor="decision-rejete">Rejeter</Label>
        </div>
      </RadioGroup>
      {decision === "verifie" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="decision-mode">Mode de paiement encaissé *</Label>
            <Select value={mode} onValueChange={setMode}>
              <SelectTrigger id="decision-mode" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {MODES_PAIEMENT.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {mode !== ESPECES && (
            <div className="space-y-2">
              <Label htmlFor="decision-transaction">ID de transaction (contrôlé sur le relevé) *</Label>
              <Input id="decision-transaction" value={transactionId} maxLength={100}
                onChange={(e) => setTransactionId(e.target.value)} />
            </div>
          )}
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="decision-motif">Motif *</Label>
        <Textarea id="decision-motif" value={motif} maxLength={MOTIF_MAX} rows={3}
          placeholder={mode === ESPECES ? "Ex. Espèces reçues au bureau le 27/10" : "Ex. Relevé contrôlé le 27/10"} onChange={(e) => setMotif(e.target.value)} />
        <p className="text-xs text-muted-foreground">{motif.trim().length}/{MOTIF_MAX}</p>
      </div>
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <div className="flex justify-end">
        <Button type="submit" variant={decision === "verifie" ? "default" : "destructive"} disabled={saving}>
          {decision === "verifie" ? "Valider le paiement" : "Rejeter le paiement"}
        </Button>
      </div>

      <AlertDialog open={confirming} onOpenChange={(open) => !saving && setConfirming(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {decision === "verifie" ? "Confirmer la validation du paiement ?" : "Confirmer le rejet du paiement ?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {decision === "verifie"
                ? `${detail.nom_prenoms} (${detail.matricule}), ${formatMontant(detail.montant)}, ${payload.transaction_id ? `${mode}, transaction ${payload.transaction_id}` : "règlement en espèces"}. Cette action est irréversible : elle crée l'entrée financière de l'inscription.`
                : `${detail.nom_prenoms} (${detail.matricule}), ${formatMontant(detail.montant)}. Le rejet sera tracé avec votre motif.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Annuler</AlertDialogCancel>
            <AlertDialogAction variant={decision === "verifie" ? "default" : "destructive"}
              onClick={(e) => { e.preventDefault(); submit() }} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin mr-2" aria-hidden="true" />}
              {decision === "verifie" ? "Valider le paiement" : "Rejeter le paiement"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  )
}

function PaymentDetailDialog({ matricule, onClose, onChanged }: {
  matricule: string | null
  onClose: () => void
  onChanged: () => void
}) {
  const [detail, setDetail] = useState<PaymentDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { user } = useAuth()
  const canDecide = canWriteFinance(user?.role)   // TAF lot 3 : l'administration consulte sans décider
  // F-20 : seule la dernière requête met à jour le détail (une réponse d'un matricule précédent est ignorée)
  const lastRequest = useRef(0)

  const load = useCallback(async () => {
    const request = ++lastRequest.current
    if (!matricule) return
    setDetail(null)
    setError(null)
    try {
      const data = await paymentsApi.get(matricule)
      if (request === lastRequest.current) setDetail(data)
    } catch (err) {
      if (request === lastRequest.current) setError(errorText(err, "Détail du paiement indisponible"))
    }
  }, [matricule])

  useEffect(() => {
    load()
  }, [load])

  return (
    <Dialog open={!!matricule} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{detail ? `Paiement — ${detail.nom_prenoms}` : `Paiement — ${matricule}`}</DialogTitle>
          <DialogDescription>État du paiement et historique des vérifications (la plus récente en premier).</DialogDescription>
        </DialogHeader>
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !detail ? (
          <LoadingState />
        ) : (
          <div className="space-y-4">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div><dt className="text-muted-foreground">Matricule</dt><dd className="font-mono">{detail.matricule}</dd></div>
              <div><dt className="text-muted-foreground">Frais d&apos;inscription</dt><dd className="font-semibold tabular-nums">{formatMontant(detail.montant)}</dd></div>
              <div><dt className="text-muted-foreground">Statut</dt><dd><PaymentStatusBadge status={detail.statut} /></dd></div>
              <div><dt className="text-muted-foreground">Transaction</dt><dd className="font-mono">{detail.transaction_id ?? "—"}</dd></div>
              <div className="sm:col-span-2"><dt className="text-muted-foreground">Dernier message</dt><dd>{detail.message ?? "—"}</dd></div>
              <div><dt className="text-muted-foreground">Méthode</dt><dd>{methodePaiement(detail.methode)}</dd></div>
              <div><dt className="text-muted-foreground">Vérifié par / le</dt><dd>{detail.verified_by ?? "—"} {detail.verified_at ? `— ${formatDate(detail.verified_at, true)}` : ""}</dd></div>
            </dl>

            <div>
              <h3 className="font-semibold mb-2">Historique</h3>
              {detail.historique.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucune tentative enregistrée.</p>
              ) : (
                <ul className="space-y-2">
                  {detail.historique.map((h) => (
                    <li key={h.id} className="rounded-md border p-3 text-sm space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <PaymentStatusBadge status={h.statut} />
                        <span className="text-muted-foreground">{formatDate(h.created_at, true)}</span>
                        <span>— {h.methode === "manuel" || h.statut === "rembourse" ? `${methodePaiement(h.methode)} (${h.verified_by})` : methodePaiement(h.methode)}</span>
                      </div>
                      {h.transaction_id && <p>Transaction : <span className="font-mono">{h.transaction_id}</span></p>}
                      {h.motif && <p>Motif : {h.motif}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {detail.statut === "rembourse" ? (
              <p className="text-sm text-muted-foreground" role="note">
                Paiement remboursé (page Compte Wave) : aucune décision possible.
              </p>
            ) : isPaymentVerified(detail.statut) ? (
              <p className="flex items-center gap-2 text-sm text-success-strong">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Paiement déjà vérifié : aucune décision possible.
              </p>
            ) : !canDecide ? (
              <p className="text-sm text-muted-foreground" role="note">
                Consultation seule : la validation ou le rejet d&apos;un paiement est réservé à la commission Finance.
              </p>
            ) : (
              // key : formulaire de décision réinitialisé pour chaque paiement affiché (F-20)
              <DecisionPanel key={detail.matricule} detail={detail} onDone={() => { onChanged(); load() }} />
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default function PaymentsManager() {
  const { user } = useAuth()
  const canDecide = canWriteFinance(user?.role)
  const [statut, setStatut] = useState(STATUT_DEFAUT)
  const [search, setSearch] = useState("")
  // Filtres appliqués tout de suite (guide § 5) : recherche 300 ms après la dernière frappe, sans bouton « Rechercher »
  const appliedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<PaiementListItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [version, setVersion] = useState(0)   // échéances relues après chaque décision

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await paymentsApi.list({
        statut: statut === "a_traiter" ? undefined : statut,
        search: appliedSearch || undefined,
        page,
        limit: LIMIT,
      })
      setItems(res.data)
      setTotal(res.total)
    } catch (err) {
      setError(errorText(err, "Liste des paiements indisponible"))
    } finally {
      setLoading(false)
    }
  }, [statut, appliedSearch, page])

  useEffect(() => {
    load()
  }, [load])

  // « Traiter » seulement si une décision est possible (rôle et statut) ; sinon « Voir »
  const openButton = (item: PaiementListItem) => {
    const libelle = canDecide && !isPaymentVerified(item.payment_status) && item.payment_status !== "rembourse" ? "Traiter" : "Voir"
    return (
      <Button size="sm" variant="outline" className="gap-1" onClick={() => setSelected(item.matricule)}
        aria-label={`${libelle} le paiement de ${item.nom} ${item.prenom} (${paymentStatusInfo(item.payment_status).label})`}>
        <Eye className="h-4 w-4" aria-hidden="true" />{libelle}
      </Button>
    )
  }

  const statusCell = (item: PaiementListItem) => {
    const echeance = echeancePaiement(item.paiement_limite_at)
    return (
      <>
        <PaymentStatusBadge status={item.payment_status} />
        {item.payment_message && (!isPaymentVerified(item.payment_status) || item.sans_place) && (
          <p className="mt-1 max-w-xs text-xs text-muted-foreground">{item.payment_message}</p>
        )}
        {echeance && (
          <p className={`mt-1 text-xs ${echeance.urgent ? "font-medium text-destructive" : "text-muted-foreground"}`}>
            {echeance.texte}
          </p>
        )}
      </>
    )
  }

  const columns: Column<PaiementListItem>[] = [
    { id: "matricule", header: "Matricule", cell: (item) => <span className="font-mono text-xs">{item.matricule}</span> },
    { id: "nom", header: "Nom et prénoms", cell: (item) => <span className="font-medium">{item.nom} {item.prenom}</span> },
    { id: "dortoir", header: "Dortoir", cell: (item) => item.dortoir_name ?? item.dortoir_code, hideBelow: "lg" },
    { id: "methode", header: "Méthode", cell: (item) => methodePaiement(item.payment_method), hideBelow: "lg" },
    { id: "transaction", header: "Transaction", cell: (item) => <span className="font-mono text-xs">{item.transaction_id ?? "—"}</span>, hideBelow: "lg" },
    { id: "statut", header: "Statut", cell: statusCell },
    { id: "inscription", header: "Inscription", cell: (item) => <span className="whitespace-nowrap">{formatDate(item.registration_date)}</span>, hideBelow: "lg" },
    { id: "actions", header: <span className="sr-only">Actions</span>, cell: openButton, align: "right" },
  ]

  return (
    <section aria-label="Paiements des inscriptions">
      <ExpirationsPanel version={version} />
      <div role="search" aria-label="Rechercher un paiement">
        <FilterBar
          search={search}
          onSearchChange={(v) => { setSearch(v); setPage(1) }}
          searchLabel="Rechercher un paiement"
          searchPlaceholder="Nom, prénom, matricule ou transaction"
          filters={
            <Select value={statut} onValueChange={(v) => { setStatut(v); setPage(1) }}>
              <SelectTrigger className="w-full bg-card sm:w-72" aria-label="Filtrer par statut"><SelectValue /></SelectTrigger>
              <SelectContent>
                {STATUT_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
          }
          activeFilters={statut !== STATUT_DEFAUT
            ? [{ label: `Statut : ${STATUT_OPTIONS.find((o) => o.value === statut)?.label ?? statut}`, onRemove: () => { setStatut(STATUT_DEFAUT); setPage(1) } }]
            : []}
          onReset={() => { setSearch(""); setStatut(STATUT_DEFAUT); setPage(1) }}
          count={!loading && !error ? countLabel(total, total, "inscription", "inscriptions") : undefined}
        />
      </div>

      <DataTable
        caption="Paiements des inscriptions"
        columns={columns}
        rows={items}
        getRowKey={(item) => item.matricule}
        loading={loading}
        error={error}
        onRetry={load}
        empty={<EmptyState icon={Wallet} title="Aucun paiement" message="Aucune inscription pour ce filtre." />}
        renderCard={(item) => (
          <div className="space-y-2 rounded-[18px] bg-card shadow-soft p-3">
            <div className="min-w-0">
              <p className="font-medium">{item.nom} {item.prenom}</p>
              <p className="text-xs text-muted-foreground">
                <span className="font-mono">{item.matricule}</span> · {item.dortoir_name ?? item.dortoir_code} · {formatDate(item.registration_date)}
              </p>
            </div>
            <div>{statusCell(item)}</div>
            <div className="flex justify-end">{openButton(item)}</div>
          </div>
        )}
      />
      {!error && total > 0 && <Pager page={page} limit={LIMIT} total={total} onPageChange={setPage} disabled={loading} />}

      <PaymentDetailDialog matricule={selected} onClose={() => setSelected(null)}
        onChanged={() => { load(); setVersion((v) => v + 1) }} />
    </section>
  )
}
