"use client"

import type React from "react"
import { useCallback, useEffect, useState } from "react"
import { History, Inbox, Loader2, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar } from "@/components/common/filter-bar"
import { PageHeader } from "@/components/common/page-header"
import Pager from "@/components/common/pager"
import { EmptyState, ErrorState, LoadingState, errorText } from "@/components/common/states"
import Field from "@/components/common/field"
import DashboardLayout from "@/components/layout/dashboard-layout"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/contexts/auth-context"
import { canWriteFinance } from "@/lib/roles"
import { ApiError, financeApi, type AuditLogResponse, type TransactionResponse } from "@/lib/api"
import {
  CATEGORIES_SORTIE, DELETE_REASON_MIN, MODES_PAIEMENT, buildSortie, diffSortie, validateDeleteReason, validateSortie,
  type Errors, type SortieForm,
} from "@/lib/finance-forms"
import { dayEndIso, dayStartIso, formatDate, formatMontant, isoToLocalInput } from "@/lib/format"
import { countLabel } from "@/lib/table"

const LIMIT = 20

const emptySortie: SortieForm = { categorie: "", montant: "", libelle: "", beneficiaire: "", mode_paiement: "Espèces", date_transaction: "" }

const fromTransaction = (t: TransactionResponse): SortieForm => ({
  categorie: t.categorie,
  montant: String(t.montant),
  libelle: t.libelle,
  beneficiaire: t.beneficiaire ?? "",
  mode_paiement: t.mode_paiement,
  date_transaction: isoToLocalInput(t.date_transaction),
})

const mapFieldErrors = (err: unknown): Errors => {
  if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
    const mapped: Errors = {}
    for (const [path, msg] of Object.entries(err.fieldErrors)) mapped[path.split(".").pop() || "_form"] = msg
    return mapped
  }
  return { _form: errorText(err, "Enregistrement impossible") }
}

function SortieDialog({ open, editing, onClose, onSaved }: {
  open: boolean
  editing: TransactionResponse | null
  onClose: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState<SortieForm>(emptySortie)
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setForm(editing ? fromTransaction(editing) : emptySortie)
      setErrors({})
    }
  }, [open, editing])

  const set = (field: keyof SortieForm, value: string) => setForm((f) => ({ ...f, [field]: value }))

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const local = validateSortie(form)
    setErrors(local)
    if (Object.keys(local).length) return
    setSaving(true)
    try {
      if (editing) {
        const update = diffSortie(editing, form)
        if (Object.keys(update).length === 0) {
          toast("Aucune modification")
          onClose()
          return
        }
        await financeApi.updateSortie(editing.reference, update)
        toast.success("Sortie modifiée")
      } else {
        const created = await financeApi.createSortie(buildSortie(form))
        toast.success(`Sortie enregistrée — ${created.reference}`)
      }
      onSaved()
      onClose()
    } catch (err) {
      setErrors(mapFieldErrors(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? `Modifier la sortie ${editing.reference}` : "Nouvelle sortie"}</DialogTitle>
          <DialogDescription>Les champs marqués * sont obligatoires.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field id="sortie-categorie" label="Catégorie *" error={errors.categorie} hint="Choisir dans la liste ou saisir une catégorie">
            {(p) => (
              <>
                <Input {...p} list="categories-sortie" value={form.categorie} maxLength={100} onChange={(e) => set("categorie", e.target.value)} />
                <datalist id="categories-sortie">{CATEGORIES_SORTIE.map((c) => <option key={c} value={c} />)}</datalist>
              </>
            )}
          </Field>
          <Field id="sortie-montant" label="Montant (F) *" error={errors.montant}>
            {(p) => <Input {...p} inputMode="decimal" value={form.montant} onChange={(e) => set("montant", e.target.value)} />}
          </Field>
          <Field id="sortie-libelle" label="Libellé *" error={errors.libelle}>
            {(p) => <Input {...p} value={form.libelle} maxLength={200} onChange={(e) => set("libelle", e.target.value)} />}
          </Field>
          <Field id="sortie-beneficiaire" label="Bénéficiaire" error={errors.beneficiaire}>
            {(p) => <Input {...p} value={form.beneficiaire} maxLength={200} onChange={(e) => set("beneficiaire", e.target.value)} />}
          </Field>
          <Field id="sortie-mode" label="Mode de paiement" error={errors.mode_paiement}>
            {(p) => (
              <Select value={form.mode_paiement} onValueChange={(v) => set("mode_paiement", v)}>
                <SelectTrigger {...p}><SelectValue /></SelectTrigger>
                <SelectContent>{MODES_PAIEMENT.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </Field>
          <Field id="sortie-date" label="Date" error={errors.date_transaction} hint={editing ? undefined : "Laisser vide pour maintenant"}>
            {(p) => <Input {...p} type="datetime-local" value={form.date_transaction} onChange={(e) => set("date_transaction", e.target.value)} />}
          </Field>
          {errors._form && <p className="text-sm text-destructive-strong whitespace-pre-line" role="alert">{errors._form}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Annuler</Button>
            <Button type="submit" disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin mr-2" aria-hidden="true" />}Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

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
          <AlertDialogAction onClick={(e) => { e.preventDefault(); confirm() }} disabled={saving}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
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
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Historique — {reference}</DialogTitle>
          <DialogDescription>Toutes les actions tracées sur cette opération.</DialogDescription>
        </DialogHeader>
        {error ? <ErrorState message={error} /> : !logs ? <LoadingState /> : logs.length === 0 ? (
          <EmptyState message="Aucune action tracée." />
        ) : (
          <ul className="space-y-2">
            {logs.map((log) => (
              <li key={log.id} className="rounded-md border border-border p-3 text-sm">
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

/** Totaux renvoyés par l'API pour la liste affichée (montants alignés en chiffres tabulaires). */
function Totaux({ items }: { items: { label: string; montant: number }[] }) {
  return (
    <dl className="mb-4 flex flex-wrap gap-x-6 gap-y-1 text-sm" aria-live="polite">
      {items.map((item) => (
        <div key={item.label} className="flex gap-1">
          <dt className="text-muted-foreground">{item.label} :</dt>
          <dd className="font-semibold tabular-nums text-foreground">{formatMontant(item.montant)}</dd>
        </div>
      ))}
    </dl>
  )
}

function SortiesList({ onEdit, onDelete, onAudit, refreshKey, canWrite }: {
  canWrite: boolean
  onEdit: (t: TransactionResponse) => void
  onDelete: (t: TransactionResponse) => void
  onAudit: (reference: string) => void
  refreshKey: number
}) {
  const [filters, setFilters] = useState({ categorie: "", date_debut: "", date_fin: "", search: "" })
  const [applied, setApplied] = useState(filters)
  const [page, setPage] = useState(1)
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
        categorie: applied.categorie || undefined,
        search: applied.search || undefined,
        date_debut: applied.date_debut ? dayStartIso(applied.date_debut) : undefined,
        date_fin: applied.date_fin ? dayEndIso(applied.date_fin) : undefined,
      })
      setItems(res.data)
      setTotals({ total: res.total, total_sorties: res.total_sorties, solde_periode: res.solde_periode })
    } catch (err) {
      setError(errorText(err, "Liste des sorties indisponible"))
    } finally {
      setLoading(false)
    }
  }, [page, applied])

  useEffect(() => {
    load()
  }, [load, refreshKey])

  const filtered = Object.values(applied).some(Boolean)

  const actions = (t: TransactionResponse) => (
    <div className="flex justify-end gap-1">
      {canWrite && (
        <Button size="icon" variant="ghost" aria-label={`Modifier ${t.reference}`} onClick={() => onEdit(t)}>
          <Pencil className="h-4 w-4" aria-hidden="true" />
        </Button>
      )}
      <Button size="icon" variant="ghost" aria-label={`Historique de ${t.reference}`} onClick={() => onAudit(t.reference)}>
        <History className="h-4 w-4" aria-hidden="true" />
      </Button>
      {canWrite && (
        <Button size="icon" variant="ghost" className="text-destructive hover:bg-destructive-soft hover:text-destructive"
          aria-label={`Supprimer ${t.reference}`} onClick={() => onDelete(t)}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      )}
    </div>
  )

  const columns: Column<TransactionResponse>[] = [
    { id: "date", header: "Date", cell: (t) => <span className="whitespace-nowrap">{formatDate(t.date_transaction)}</span> },
    { id: "reference", header: "Référence", cell: (t) => <span className="font-mono text-xs">{t.reference}</span> },
    { id: "categorie", header: "Catégorie", cell: (t) => t.categorie },
    { id: "libelle", header: "Libellé", cell: (t) => t.libelle },
    { id: "beneficiaire", header: "Bénéficiaire", cell: (t) => t.beneficiaire ?? "—", hideBelow: "md" },
    { id: "montant", header: "Montant", align: "right", cell: (t) => <span className="whitespace-nowrap">{formatMontant(t.montant)}</span> },
    { id: "actions", header: <span className="sr-only">Actions</span>, align: "right", cell: actions },
  ]

  return (
    <div className="pt-2">
      <form role="search" aria-label="Filtrer les sorties"
        onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied(filters) }}>
        <FilterBar
          search={filters.search}
          onSearchChange={(value) => setFilters({ ...filters, search: value })}
          searchLabel="Recherche (libellé, bénéficiaire)"
          searchPlaceholder="Libellé, bénéficiaire…"
          filters={
            <>
              <div className="flex items-center gap-2">
                <Label htmlFor="sorties-categorie" className="text-muted-foreground">Catégorie</Label>
                <Input id="sorties-categorie" className="w-40 bg-card" list="categories-sortie-filtre" value={filters.categorie}
                  onChange={(e) => setFilters({ ...filters, categorie: e.target.value })} />
                <datalist id="categories-sortie-filtre">{CATEGORIES_SORTIE.map((c) => <option key={c} value={c} />)}</datalist>
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor="sorties-debut" className="text-muted-foreground">Du</Label>
                <Input id="sorties-debut" type="date" className="w-40 bg-card" value={filters.date_debut}
                  onChange={(e) => setFilters({ ...filters, date_debut: e.target.value })} />
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor="sorties-fin" className="text-muted-foreground">Au</Label>
                <Input id="sorties-fin" type="date" className="w-40 bg-card" value={filters.date_fin}
                  onChange={(e) => setFilters({ ...filters, date_fin: e.target.value })} />
              </div>
            </>
          }
          actions={<Button type="submit" variant="outline">Filtrer</Button>}
          count={!loading && !error ? countLabel(totals.total, totals.total, "sortie", "sorties") : undefined}
        />
      </form>

      {!error && (
        <Totaux items={[
          { label: "Total des sorties", montant: totals.total_sorties },
          { label: "Solde de la période", montant: totals.solde_periode },
        ]} />
      )}

      <DataTable
        caption="Sorties financières"
        columns={columns}
        rows={items}
        getRowKey={(t) => t.reference}
        loading={loading}
        error={error}
        onRetry={load}
        empty={
          <EmptyState icon={Inbox} title={filtered ? "Aucun résultat" : "Aucune sortie"} message="Aucune sortie pour ces filtres." />
        }
        renderCard={(t) => (
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">{t.libelle}</p>
                <p className="text-xs text-muted-foreground">{formatDate(t.date_transaction)} · {t.categorie}</p>
                <p className="text-xs text-muted-foreground">Bénéficiaire : {t.beneficiaire ?? "—"}</p>
                <p className="font-mono text-xs text-muted-foreground">{t.reference}</p>
              </div>
              <p className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums">{formatMontant(t.montant)}</p>
            </div>
            <div className="mt-2">{actions(t)}</div>
          </div>
        )}
      />
      {!error && totals.total > 0 && <Pager page={page} limit={LIMIT} total={totals.total} onPageChange={setPage} disabled={loading} />}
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
          <div className="rounded-lg border border-border bg-card p-3">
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
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}><Plus className="h-4 w-4" aria-hidden="true" />Nouvelle sortie</Button>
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
      <SortieDialog open={formOpen} editing={editing} onClose={() => setFormOpen(false)} onSaved={refresh} />
      <DeleteDialog target={deleting} onClose={() => setDeleting(null)} onDeleted={refresh} />
      <AuditDialog reference={audit} onClose={() => setAudit(null)} />
    </DashboardLayout>
  )
}
