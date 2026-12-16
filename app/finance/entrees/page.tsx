"use client"

import type React from "react"
import { useCallback, useEffect, useState } from "react"
import { Gift, Inbox, Loader2, ShoppingCart } from "lucide-react"
import { toast } from "sonner"

import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar } from "@/components/common/filter-bar"
import { PageHeader } from "@/components/common/page-header"
import Pager from "@/components/common/pager"
import { EmptyState, ErrorState, LoadingState, errorText } from "@/components/common/states"
import Field from "@/components/common/field"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/contexts/auth-context"
import { canWriteFinance } from "@/lib/roles"
import { ApiError, financeApi, type TransactionResponse } from "@/lib/api"
import { MODES_PAIEMENT, buildDon, buildVente, validateEntree, type EntreeForm, type Errors } from "@/lib/finance-forms"
import { dayEndIso, dayStartIso, formatDate, formatMontant } from "@/lib/format"
import { countLabel } from "@/lib/table"

const LIMIT = 20
const CATEGORIES = ["Inscription", "Don", "Vente", "Stand"]
const SANS_FILTRE = { categorie: "toutes", date_debut: "", date_fin: "", search: "" }

const emptyForm = (kind: "don" | "vente"): EntreeForm => ({
  kind, montant: "", donateur: "", libelle: "", description: "",
  mode_paiement: kind === "don" ? "Wave" : "Espèces", date_transaction: "",
})

function EntreeDialog({ kind, onClose, onCreated }: { kind: "don" | "vente" | null; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState<EntreeForm>(emptyForm("don"))
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (kind) {
      setForm(emptyForm(kind))
      setErrors({})
    }
  }, [kind])

  const set = (field: keyof EntreeForm, value: string) => setForm((f) => ({ ...f, [field]: value }))

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const local = validateEntree(form)
    setErrors(local)
    if (Object.keys(local).length) return
    setSaving(true)
    try {
      const created = form.kind === "don" ? await financeApi.createDon(buildDon(form)) : await financeApi.createVente(buildVente(form))
      toast.success(`${form.kind === "don" ? "Don" : "Vente"} enregistré(e) — ${created.reference}`)
      onCreated()
      onClose()
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        const mapped: Errors = {}
        for (const [path, msg] of Object.entries(err.fieldErrors)) mapped[path.split(".").pop() || "_form"] = msg
        setErrors(mapped)
      } else {
        setErrors({ _form: errorText(err, "Enregistrement impossible") })
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={!!kind} onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{kind === "vente" ? "Nouvelle vente" : "Nouveau don"}</DialogTitle>
          <DialogDescription>Les champs marqués * sont obligatoires.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field id="entree-montant" label="Montant (F) *" error={errors.montant}>
            {(p) => <Input {...p} inputMode="decimal" value={form.montant} onChange={(e) => set("montant", e.target.value)} />}
          </Field>
          {form.kind === "don" ? (
            <Field id="entree-donateur" label="Donateur *" error={errors.donateur}>
              {(p) => <Input {...p} value={form.donateur} maxLength={200} onChange={(e) => set("donateur", e.target.value)} />}
            </Field>
          ) : (
            <Field id="entree-libelle" label="Libellé *" error={errors.libelle}>
              {(p) => <Input {...p} value={form.libelle} maxLength={200} onChange={(e) => set("libelle", e.target.value)} />}
            </Field>
          )}
          <Field id="entree-mode" label="Mode de paiement">
            {(p) => (
              <Select value={form.mode_paiement} onValueChange={(v) => set("mode_paiement", v)}>
                <SelectTrigger {...p}><SelectValue /></SelectTrigger>
                <SelectContent>{MODES_PAIEMENT.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </Field>
          <Field id="entree-date" label="Date" error={errors.date_transaction} hint="Laisser vide pour maintenant">
            {(p) => <Input {...p} type="datetime-local" value={form.date_transaction} onChange={(e) => set("date_transaction", e.target.value)} />}
          </Field>
          <Field id="entree-description" label="Description">
            {(p) => <Textarea {...p} rows={2} maxLength={1000} value={form.description} onChange={(e) => set("description", e.target.value)} />}
          </Field>
          {errors._form && <p className="text-sm text-destructive-strong" role="alert">{errors._form}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Annuler</Button>
            <Button type="submit" disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin mr-2" aria-hidden="true" />}Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function EntreeDetail({ reference, onClose }: { reference: string | null; onClose: () => void }) {
  const [detail, setDetail] = useState<TransactionResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!reference) return
    let cancelled = false // F-20 : réponse ignorée si une autre entrée est affichée entre-temps
    setDetail(null)
    setError(null)
    financeApi.getEntree(reference)
      .then((data) => { if (!cancelled) setDetail(data) })
      .catch((err) => { if (!cancelled) setError(errorText(err, "Entrée introuvable")) })
    return () => { cancelled = true }
  }, [reference])

  return (
    <Dialog open={!!reference} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Entrée {reference}</DialogTitle>
          <DialogDescription>Détail de l&apos;opération.</DialogDescription>
        </DialogHeader>
        {error ? <ErrorState message={error} /> : !detail ? <LoadingState /> : (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-sm">
            <dt className="text-muted-foreground">Catégorie</dt><dd>{detail.categorie}</dd>
            <dt className="text-muted-foreground">Montant</dt><dd className="tabular-nums">{formatMontant(detail.montant)}</dd>
            <dt className="text-muted-foreground">Libellé</dt><dd>{detail.libelle}</dd>
            <dt className="text-muted-foreground">Payeur</dt><dd>{detail.payeur ?? detail.nom_seminariste ?? "—"}</dd>
            <dt className="text-muted-foreground">Matricule</dt><dd>{detail.matricule ?? "—"}</dd>
            <dt className="text-muted-foreground">Mode</dt><dd>{detail.mode_paiement}</dd>
            <dt className="text-muted-foreground">Date</dt><dd>{formatDate(detail.date_transaction, true)}</dd>
            <dt className="text-muted-foreground">Description</dt><dd>{detail.description ?? "—"}</dd>
            <dt className="text-muted-foreground">Saisie par</dt><dd>{detail.created_by}</dd>
          </dl>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default function EntreesPage() {
  const { user } = useAuth()
  const canWrite = canWriteFinance(user?.role)
  // Saisie des filtres, puis filtres appliqués (bouton « Filtrer » ou Entrée, comme les sorties)
  const [filters, setFilters] = useState(SANS_FILTRE)
  const [applied, setApplied] = useState(SANS_FILTRE)
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<TransactionResponse[]>([])
  const [total, setTotal] = useState(0)
  const [totalMontant, setTotalMontant] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState<"don" | "vente" | null>(null)
  const [selected, setSelected] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await financeApi.getEntrees({
        page,
        limit: LIMIT,
        categorie: applied.categorie === "toutes" ? undefined : applied.categorie,
        search: applied.search.trim() || undefined,
        date_debut: applied.date_debut ? dayStartIso(applied.date_debut) : undefined,
        date_fin: applied.date_fin ? dayEndIso(applied.date_fin) : undefined,
      })
      setItems(res.data)
      setTotal(res.total)
      setTotalMontant(res.total_montant)
    } catch (err) {
      setError(errorText(err, "Liste des entrées indisponible"))
    } finally {
      setLoading(false)
    }
  }, [page, applied])

  useEffect(() => {
    load()
  }, [load])

  const appliquer = (suivants: typeof SANS_FILTRE) => {
    setFilters(suivants)
    setApplied(suivants)
    setPage(1)
  }
  const filtered = Object.keys(SANS_FILTRE).some((cle) => applied[cle as keyof typeof SANS_FILTRE] !== SANS_FILTRE[cle as keyof typeof SANS_FILTRE])
  const activeFilters = [
    ...(applied.categorie === "toutes" ? [] : [{ label: `Catégorie : ${applied.categorie}`, onRemove: () => appliquer({ ...applied, categorie: "toutes" }) }]),
    ...(applied.date_debut ? [{ label: `Depuis le ${formatDate(applied.date_debut)}`, onRemove: () => appliquer({ ...applied, date_debut: "" }) }] : []),
    ...(applied.date_fin ? [{ label: `Jusqu'au ${formatDate(applied.date_fin)}`, onRemove: () => appliquer({ ...applied, date_fin: "" }) }] : []),
  ]

  const libelle = (t: TransactionResponse) => `${t.libelle}${t.nom_seminariste ? ` — ${t.nom_seminariste}` : ""}`

  const columns: Column<TransactionResponse>[] = [
    { id: "date", header: "Date", cell: (t) => <span className="whitespace-nowrap">{formatDate(t.date_transaction)}</span> },
    {
      id: "reference", header: "Référence",
      cell: (t) => (
        <button type="button" className="min-h-6 rounded-sm font-mono text-xs text-primary underline-offset-2 hover:underline"
          aria-label={`Voir le détail de l'entrée ${t.reference}`} onClick={() => setSelected(t.reference)}>
          {t.reference}
        </button>
      ),
    },
    { id: "categorie", header: "Catégorie", cell: (t) => t.categorie },
    { id: "libelle", header: "Libellé", cell: libelle },
    { id: "mode", header: "Mode", cell: (t) => t.mode_paiement, hideBelow: "lg" },
    { id: "montant", header: "Montant", align: "right", cell: (t) => <span className="whitespace-nowrap">{formatMontant(t.montant)}</span> },
  ]

  return (
    <DashboardLayout>
      <PageHeader
        title="Entrées"
        description="Inscriptions, dons, ventes et stands (plus récentes d'abord)."
        actions={
          // TAF lot 3 : l'administration consulte les finances sans les modifier (l'API refuse aussi : 403)
          canWrite && (
            <>
              <Button variant="outline" onClick={() => setCreating("vente")}><ShoppingCart className="h-4 w-4" aria-hidden="true" />Vente</Button>
              <Button onClick={() => setCreating("don")}><Gift className="h-4 w-4" aria-hidden="true" />Don</Button>
            </>
          )
        }
      />

      <form role="search" aria-label="Filtrer les entrées" onSubmit={(e) => { e.preventDefault(); appliquer(filters) }}>
        <FilterBar
          search={filters.search}
          onSearchChange={(value) => setFilters({ ...filters, search: value })}
          searchLabel="Recherche (libellé, payeur, matricule, référence)"
          searchPlaceholder="Libellé, payeur, matricule…"
          filters={
            <>
              <Select value={filters.categorie} onValueChange={(value) => appliquer({ ...filters, categorie: value })}>
                <SelectTrigger className="w-full bg-card sm:w-48" aria-label="Filtrer par catégorie"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="toutes">Toutes les catégories</SelectItem>
                  {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-2">
                <Label htmlFor="entrees-debut" className="text-muted-foreground">Du</Label>
                <Input id="entrees-debut" type="date" className="w-40 bg-card" value={filters.date_debut}
                  onChange={(e) => setFilters({ ...filters, date_debut: e.target.value })} />
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor="entrees-fin" className="text-muted-foreground">Au</Label>
                <Input id="entrees-fin" type="date" className="w-40 bg-card" value={filters.date_fin}
                  onChange={(e) => setFilters({ ...filters, date_fin: e.target.value })} />
              </div>
            </>
          }
          actions={<Button type="submit" variant="outline">Filtrer</Button>}
          activeFilters={activeFilters}
          onReset={() => appliquer(SANS_FILTRE)}
          count={!loading && !error ? countLabel(total, total, "entrée", "entrées") : undefined}
        />
      </form>

      {!error && (
        <p className="mb-4 text-sm text-muted-foreground" aria-live="polite">
          {filtered ? "Total des entrées filtrées" : "Total des entrées"} :{" "}
          <span className="font-semibold tabular-nums text-foreground">{formatMontant(totalMontant)}</span>
        </p>
      )}

      <DataTable
        caption="Entrées financières"
        columns={columns}
        rows={items}
        getRowKey={(t) => t.reference}
        loading={loading}
        error={error}
        onRetry={load}
        empty={
          <EmptyState
            icon={Inbox}
            title={filtered ? "Aucun résultat" : "Aucune entrée"}
            message={filtered ? "Aucune entrée pour ces filtres." : "Les inscriptions payées, dons, ventes et stands apparaîtront ici."}
            action={!filtered ? undefined : <Button variant="outline" onClick={() => appliquer(SANS_FILTRE)}>Réinitialiser les filtres</Button>}
          />
        }
        renderCard={(t) => (
          <button type="button" onClick={() => setSelected(t.reference)}
            aria-label={`Voir le détail de l'entrée ${t.reference}`}
            className="flex w-full items-start justify-between gap-3 rounded-lg border border-border bg-card p-3 text-left hover:bg-muted/50">
            <span className="min-w-0">
              <span className="block text-sm font-medium">{libelle(t)}</span>
              <span className="block text-xs text-muted-foreground">
                {formatDate(t.date_transaction)} · {t.categorie} · {t.mode_paiement}
              </span>
              <span className="block font-mono text-xs text-muted-foreground">{t.reference}</span>
            </span>
            <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums">{formatMontant(t.montant)}</span>
          </button>
        )}
      />
      {!error && total > 0 && <Pager page={page} limit={LIMIT} total={total} onPageChange={setPage} disabled={loading} />}

      <EntreeDialog kind={creating} onClose={() => setCreating(null)} onCreated={load} />
      <EntreeDetail reference={selected} onClose={() => setSelected(null)} />
    </DashboardLayout>
  )
}
