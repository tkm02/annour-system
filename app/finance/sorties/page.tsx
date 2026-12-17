"use client"

import { useCallback, useEffect, useState } from "react"
import { History, Inbox, Loader2, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { PeriodeField } from "@/components/common/date-fields"
import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar, FilterSelect } from "@/components/common/filter-bar"
import { Money } from "@/components/common/money"
import { PageHeader } from "@/components/common/page-header"
import Pager from "@/components/common/pager"
import { EmptyState, ErrorState, LoadingState, errorText } from "@/components/common/states"
import { Cell2, RefCode, RowMenu, Tag } from "@/components/common/table-cells"
import { OperationDialog } from "@/components/finance/operation-dialog"
import DashboardLayout from "@/components/layout/dashboard-layout"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/contexts/auth-context"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useFiltresUrl } from "@/hooks/use-filtres-url"
import { canWriteFinance } from "@/lib/roles"
import { financeApi, type AuditLogResponse, type TransactionResponse } from "@/lib/api"
import { CATEGORIES_SORTIE, DELETE_REASON_MIN, validateDeleteReason } from "@/lib/finance-forms"
import { lirePage } from "@/lib/filtres-url"
import { dayEndIso, dayStartIso, formatDate, formatMontant } from "@/lib/format"

const LIMIT = 20
const JOUR = /^\d{4}-\d{2}-\d{2}$/
// Catégorie, période et page dans l'adresse ; la recherche jamais (décision D1)
const DEFAUTS = { categorie: "", debut: "", fin: "", page: "1" }

function DeleteDialog({ target, onClose, onDeleted }: { target: TransactionResponse | null; onClose: () => void; onDeleted: () => void }) {
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setReason("")
    setError(null)
  }, [target])

  const confirm = async () => {
    if (!target) return
    const problem = validateDeleteReason(reason)
    setError(problem)
    if (problem) return
    setSaving(true)
    try {
      await financeApi.deleteSortie(target.reference, reason.trim())
      toast.success("Sortie placée dans la corbeille")
      onDeleted()
      onClose()
    } catch (err) {
      setError(errorText(err, "Suppression impossible"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <AlertDialog open={!!target} onOpenChange={(o) => !o && !saving && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Supprimer la sortie {target?.reference} ?</AlertDialogTitle>
          <AlertDialogDescription>
            {target && `${target.libelle} — ${formatMontant(target.montant)}. `}
            La sortie est placée dans la corbeille (restaurable) ; elle ne pourra plus être modifiée.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2">
          <Label htmlFor="delete-reason">Motif de suppression * ({DELETE_REASON_MIN} caractères minimum)</Label>
          <Textarea id="delete-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)}
            aria-invalid={error ? true : undefined} aria-describedby={error ? "delete-reason-error" : undefined} />
          {error && <p id="delete-reason-error" className="text-sm text-destructive-strong" role="alert">{error}</p>}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving}>Annuler</AlertDialogCancel>
          <AlertDialogAction onClick={(e) => { e.preventDefault(); confirm() }} disabled={saving} variant="destructive">
            {saving && <Loader2 className="h-4 w-4 animate-spin mr-2" aria-hidden="true" />}Supprimer
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

const ACTION_LABELS: Record<string, string> = { CREATE: "Création", UPDATE: "Modification", DELETE: "Suppression", RESTORE: "Restauration" }

function AuditDialog({ reference, onClose }: { reference: string | null; onClose: () => void }) {
  const [logs, setLogs] = useState<AuditLogResponse[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!reference) return
    let cancelled = false // F-20 : réponse ignorée si l'historique d'une autre sortie est affiché entre-temps
    setLogs(null)
    setError(null)
    financeApi.getAudit(reference)
      .then((data) => { if (!cancelled) setLogs(data) })
      .catch((err) => { if (!cancelled) setError(errorText(err, "Historique indisponible")) })
    return () => { cancelled = true }
  }, [reference])

  return (
    <Dialog open={!!reference} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Historique — {reference}</DialogTitle>
          <DialogDescription>Toutes les actions tracées sur cette opération.</DialogDescription>
        </DialogHeader>
        {error ? <ErrorState message={error} /> : !logs ? <LoadingState /> : logs.length === 0 ? (
          <EmptyState message="Aucune action tracée." />
        ) : (
          <ul className="space-y-2">
            {logs.map((log) => (
              <li key={log.id} className="rounded-xl bg-tint p-3 text-sm">
                <p className="font-medium">
                  {ACTION_LABELS[log.action] ?? log.action} — {formatDate(log.modified_at, true)} — {log.modified_by}
                </p>
                {log.field_changed && (
                  <p className="text-muted-foreground">
                    {log.field_changed} : {log.old_value ?? "—"} → {log.new_value ?? "—"}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}

function SortiesList({ onEdit, onDelete, onAudit, refreshKey, canWrite }: {
  canWrite: boolean
  onEdit: (t: TransactionResponse) => void
  onDelete: (t: TransactionResponse) => void
  onAudit: (reference: string) => void
  refreshKey: number
}) {
  const { valeurs: f, modifier, reinitialiser } = useFiltresUrl(DEFAUTS)
  const debut = JOUR.test(f.debut) ? f.debut : ""
  const fin = JOUR.test(f.fin) ? f.fin : ""
  const page = lirePage(f.page)
  // Filtres appliqués tout de suite (guide § 5) : recherche 300 ms après la dernière frappe
  const [recherche, setRecherche] = useState("")
  const requete = useDebouncedValue(recherche.trim(), 300)
  const [items, setItems] = useState<TransactionResponse[]>([])
  const [totals, setTotals] = useState({ total: 0, total_sorties: 0, solde_periode: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await financeApi.getSorties({
        page, limit: LIMIT,
        categorie: f.categorie || undefined,
        search: requete || undefined,
        date_debut: debut ? dayStartIso(debut) : undefined,
        date_fin: fin ? dayEndIso(fin) : undefined,
      })
      setItems(res.data)
      setTotals({ total: res.total, total_sorties: res.total_sorties, solde_periode: res.solde_periode })
    } catch (err) {
      setError(errorText(err, "Liste des sorties indisponible"))
    } finally {
      setLoading(false)
    }
  }, [page, f.categorie, requete, debut, fin])

  useEffect(() => {
    load()
  }, [load, refreshKey])

  const filtered = !!f.categorie || !!debut || !!fin || !!requete
  const effacer = () => { setRecherche(""); reinitialiser() }
  const categories = [...CATEGORIES_SORTIE, ...(f.categorie && !CATEGORIES_SORTIE.includes(f.categorie) ? [f.categorie] : [])]
  const activeFilters = [
    ...(f.categorie ? [{ label: `Catégorie : ${f.categorie}`, onRemove: () => modifier({ categorie: "" }) }] : []),
    ...(debut || fin ? [{ label: `Période : ${debut ? formatDate(debut) : "…"} → ${fin ? formatDate(fin) : "…"}`, onRemove: () => modifier({ debut: "", fin: "" }) }] : []),
  ]

  const menu = (t: TransactionResponse) => (
    <RowMenu
      label={`${t.libelle} (${t.reference})`}
      actions={[
        { label: "Modifier", icon: Pencil, onSelect: () => onEdit(t), hidden: !canWrite },
        { label: "Historique", icon: History, onSelect: () => onAudit(t.reference) },
        { label: "Supprimer", icon: Trash2, onSelect: () => onDelete(t), destructive: true, hidden: !canWrite },
      ]}
    />
  )

  const columns: Column<TransactionResponse>[] = [
    { id: "date", header: "Date", cell: (t) => <span className="whitespace-nowrap">{formatDate(t.date_transaction)}</span> },
    { id: "libelle", header: "Libellé", cell: (t) => <Cell2 nowrap={false} title={t.libelle} subtitle={t.beneficiaire ?? undefined} className="max-w-[22rem]" /> },
    { id: "categorie", header: "Catégorie", cell: (t) => <Tag>{t.categorie}</Tag> },
    { id: "reference", header: "Référence", hideBelow: "xl", cell: (t) => <RefCode value={t.reference} /> },
    { id: "mode", header: "Mode", hideBelow: "lg", cell: (t) => t.mode_paiement },
    { id: "montant", header: "Montant", align: "right", cell: (t) => <Money value={-t.montant} className="font-semibold" /> },
    { id: "actions", header: <span className="sr-only">Actions</span>, align: "right", headerClassName: "w-11", cell: menu },
  ]

  return (
    <div className="pt-2">
      <DataTable
        caption="Sorties financières"
        toolbar={
          <FilterBar
            surface="carte"
            search={recherche}
            onSearchChange={(v) => { setRecherche(v); if (page !== 1) modifier({ page: "1" }) }}
            searchLabel="Recherche (libellé, bénéficiaire)"
            searchPlaceholder="Libellé, bénéficiaire…"
            filters={
              <>
                <FilterSelect label="Catégorie" value={f.categorie || "toutes"} defaultValue="toutes"
                  onChange={(v) => modifier({ categorie: v === "toutes" ? "" : v })}
                  options={[{ value: "toutes", label: "Toutes" }, ...categories.map((c) => ({ value: c, label: c }))]} />
                <PeriodeField facultatif label="Période des sorties" className="w-full sm:w-[300px]"
                  value={{ debut, fin }} onChange={(p) => modifier({ debut: p.debut, fin: p.fin })} />
              </>
            }
            activeFilters={activeFilters}
            onReset={effacer}
            count={!loading && !error ? (
              <>
                Total des sorties : <b className="font-semibold text-foreground"><Money value={totals.total_sorties} /></b>
                <span className="mx-2" aria-hidden="true">·</span>
                Solde de la période : <b className="font-semibold text-foreground"><Money value={totals.solde_periode} tone="auto" /></b>
              </>
            ) : undefined}
          />
        }
        columns={columns}
        rows={items}
        getRowKey={(t) => t.reference}
        loading={loading}
        error={error}
        onRetry={load}
        footer={totals.total > 0 ? <Pager page={page} limit={LIMIT} total={totals.total} onPageChange={(n) => modifier({ page: String(n) })} disabled={loading} noun={["sortie", "sorties"]} /> : null}
        empty={
          <EmptyState icon={Inbox} title={filtered ? "Aucun résultat" : "Aucune sortie"}
            message={filtered ? "Aucune sortie pour ces filtres." : "Les dépenses enregistrées apparaîtront ici."}
            action={filtered ? <Button variant="tonal" size="sm" onClick={effacer}>Tout effacer</Button> : undefined} />
        }
        renderCard={(t) => (
          <div className="rounded-[18px] bg-tint p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{t.libelle}</p>
                <p className="text-xs text-muted-foreground">{formatDate(t.date_transaction)} · {t.categorie}{t.beneficiaire ? ` · ${t.beneficiaire}` : ""}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Money value={-t.montant} className="text-sm font-bold" />
                {menu(t)}
              </div>
            </div>
          </div>
        )}
      />
    </div>
  )
}

function Corbeille({ onAudit, onRestored, refreshKey, canWrite }: {
  onAudit: (reference: string) => void; onRestored: () => void; refreshKey: number; canWrite: boolean
}) {
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<TransactionResponse[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [restoring, setRestoring] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await financeApi.getDeletedSorties(page, LIMIT)
      setItems(res.data)
      setTotal(res.total)
    } catch (err) {
      setError(errorText(err, "Corbeille indisponible"))
    } finally {
      setLoading(false)
    }
  }, [page])

  useEffect(() => {
    load()
  }, [load, refreshKey])

  const restore = async (reference: string) => {
    setRestoring(reference)
    try {
      await financeApi.restoreSortie(reference)
      toast.success(`Sortie ${reference} restaurée`)
      load()
      onRestored()
    } catch (err) {
      toast.error(errorText(err, "Restauration impossible"))
    } finally {
      setRestoring(null)
    }
  }

  const actions = (t: TransactionResponse) => (
    <div className="flex justify-end gap-1">
      <Button size="icon" variant="ghost" aria-label={`Historique de ${t.reference}`} onClick={() => onAudit(t.reference)}>
        <History className="h-4 w-4" aria-hidden="true" />
      </Button>
      {canWrite && (
        <Button size="sm" variant="outline" className="gap-1" disabled={restoring === t.reference} onClick={() => restore(t.reference)}>
          {restoring === t.reference ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RotateCcw className="h-4 w-4" aria-hidden="true" />}Restaurer
        </Button>
      )}
    </div>
  )

  const suppression = (t: TransactionResponse) => `${formatDate(t.deleted_at, true)} — ${t.deleted_by ?? "—"}`

  const columns: Column<TransactionResponse>[] = [
    { id: "reference", header: "Référence", cell: (t) => <span className="font-mono text-xs">{t.reference}</span> },
    { id: "libelle", header: "Libellé", cell: (t) => t.libelle },
    { id: "montant", header: "Montant", align: "right", cell: (t) => <span className="whitespace-nowrap">{formatMontant(t.montant)}</span> },
    { id: "suppression", header: "Supprimée le / par", cell: (t) => <span className="whitespace-nowrap">{suppression(t)}</span> },
    { id: "motif", header: "Motif", cell: (t) => t.deleted_reason ?? "—", className: "max-w-xs" },
    { id: "actions", header: <span className="sr-only">Actions</span>, align: "right", cell: actions },
  ]

  return (
    <div className="pt-2">
      <DataTable
        caption="Corbeille des sorties"
        columns={columns}
        rows={items}
        getRowKey={(t) => t.reference}
        loading={loading}
        error={error}
        onRetry={load}
        empty={<EmptyState icon={Trash2} title="Corbeille vide" message="La corbeille est vide." />}
        renderCard={(t) => (
          <div className="rounded-[18px] bg-card shadow-soft p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">{t.libelle}</p>
                <p className="font-mono text-xs text-muted-foreground">{t.reference}</p>
                <p className="text-xs text-muted-foreground">Supprimée le / par : {suppression(t)}</p>
                <p className="text-xs text-muted-foreground">Motif : {t.deleted_reason ?? "—"}</p>
              </div>
              <p className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums">{formatMontant(t.montant)}</p>
            </div>
            <div className="mt-2">{actions(t)}</div>
          </div>
        )}
      />
      {!error && total > 0 && <Pager page={page} limit={LIMIT} total={total} onPageChange={setPage} disabled={loading} />}
    </div>
  )
}

export default function SortiesPage() {
  const { user } = useAuth()
  const canWrite = canWriteFinance(user?.role)   // TAF lot 3 : administration en lecture seule
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TransactionResponse | null>(null)
  const [deleting, setDeleting] = useState<TransactionResponse | null>(null)
  const [audit, setAudit] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const refresh = () => setRefreshKey((k) => k + 1)

  return (
    <DashboardLayout>
      <PageHeader
        title="Sorties"
        description="Dépenses du séminaire. Une suppression passe par la corbeille."
        actions={canWrite && (
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}><Plus aria-hidden="true" />Nouvelle sortie</Button>
        )}
      />
      <Tabs defaultValue="sorties">
        <TabsList>
          <TabsTrigger value="sorties">Sorties</TabsTrigger>
          <TabsTrigger value="corbeille">Corbeille</TabsTrigger>
        </TabsList>
        <TabsContent value="sorties">
          <SortiesList canWrite={canWrite} refreshKey={refreshKey} onEdit={(t) => { setEditing(t); setFormOpen(true) }} onDelete={setDeleting} onAudit={setAudit} />
        </TabsContent>
        <TabsContent value="corbeille">
          <Corbeille canWrite={canWrite} refreshKey={refreshKey} onAudit={setAudit} onRestored={refresh} />
        </TabsContent>
      </Tabs>
      {formOpen && <OperationDialog type="sortie" open editing={editing} onClose={() => setFormOpen(false)} onSaved={refresh} />}
      <DeleteDialog target={deleting} onClose={() => setDeleting(null)} onDeleted={refresh} />
      <AuditDialog reference={audit} onClose={() => setAudit(null)} />
    </DashboardLayout>
  )
}
