"use client"

import { useCallback, useEffect, useState } from "react"
import { Inbox, Plus, ShoppingCart } from "lucide-react"

import { PeriodeField } from "@/components/common/date-fields"
import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar, FilterSelect } from "@/components/common/filter-bar"
import { Money } from "@/components/common/money"
import { PageHeader } from "@/components/common/page-header"
import Pager from "@/components/common/pager"
import { EmptyState, ErrorState, LoadingState, errorText } from "@/components/common/states"
import { Cell2, RefCode, Tag } from "@/components/common/table-cells"
import { OperationDialog, type TypeOperation } from "@/components/finance/operation-dialog"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useAuth } from "@/contexts/auth-context"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useFiltresUrl } from "@/hooks/use-filtres-url"
import { canWriteFinance } from "@/lib/roles"
import { financeApi, type TransactionResponse } from "@/lib/api"
import { lirePage } from "@/lib/filtres-url"
import { dayEndIso, dayStartIso, formatDate, formatMontant } from "@/lib/format"

const LIMIT = 20
const CATEGORIES = ["Inscription", "Don", "Vente", "Stand"]
const JOUR = /^\d{4}-\d{2}-\d{2}$/
// Catégorie, période et page dans l'adresse ; la recherche jamais (décision D1)
const DEFAUTS = { categorie: "toutes", debut: "", fin: "", page: "1" }
const AUTORISES = { categorie: ["toutes", ...CATEGORIES] }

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
  const { valeurs: f, modifier, reinitialiser } = useFiltresUrl(DEFAUTS, AUTORISES)
  const debut = JOUR.test(f.debut) ? f.debut : ""
  const fin = JOUR.test(f.fin) ? f.fin : ""
  const page = lirePage(f.page)
  // Filtres appliqués tout de suite (guide § 5) : recherche 300 ms après la dernière frappe
  const [recherche, setRecherche] = useState("")
  const requete = useDebouncedValue(recherche.trim(), 300)
  const [items, setItems] = useState<TransactionResponse[]>([])
  const [total, setTotal] = useState(0)
  const [totalMontant, setTotalMontant] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState<TypeOperation | null>(null)
  const [selected, setSelected] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await financeApi.getEntrees({
        page,
        limit: LIMIT,
        categorie: f.categorie === "toutes" ? undefined : f.categorie,
        search: requete || undefined,
        date_debut: debut ? dayStartIso(debut) : undefined,
        date_fin: fin ? dayEndIso(fin) : undefined,
      })
      setItems(res.data)
      setTotal(res.total)
      setTotalMontant(res.total_montant)
    } catch (err) {
      setError(errorText(err, "Liste des entrées indisponible"))
    } finally {
      setLoading(false)
    }
  }, [page, f.categorie, requete, debut, fin])

  useEffect(() => {
    load()
  }, [load])

  const filtered = f.categorie !== "toutes" || !!debut || !!fin || !!requete
  const effacer = () => { setRecherche(""); reinitialiser() }
  const activeFilters = [
    ...(f.categorie === "toutes" ? [] : [{ label: `Catégorie : ${f.categorie}`, onRemove: () => modifier({ categorie: "toutes" }) }]),
    ...(debut || fin ? [{ label: `Période : ${debut ? formatDate(debut) : "…"} → ${fin ? formatDate(fin) : "…"}`, onRemove: () => modifier({ debut: "", fin: "" }) }] : []),
  ]

  const columns: Column<TransactionResponse>[] = [
    { id: "date", header: "Date", cell: (t) => <span className="whitespace-nowrap">{formatDate(t.date_transaction)}</span> },
    {
      id: "libelle", header: "Libellé",
      cell: (t) => (
        <button type="button" onClick={() => setSelected(t.reference)} aria-label={`Voir le détail de l'entrée ${t.reference}`}
          className="max-w-[22rem] rounded-md text-left hover:[&_b]:text-primary hover:[&_b]:underline focus-visible:shadow-(--focus) focus-visible:outline-none">
          <Cell2 nowrap={false} title={t.libelle} subtitle={t.nom_seminariste ?? t.payeur ?? undefined} />
        </button>
      ),
    },
    { id: "categorie", header: "Catégorie", cell: (t) => <Tag>{t.categorie}</Tag> },
    { id: "reference", header: "Référence", hideBelow: "xl", cell: (t) => <RefCode value={t.reference} /> },
    { id: "mode", header: "Mode", cell: (t) => t.mode_paiement, hideBelow: "lg" },
    { id: "montant", header: "Montant", align: "right", cell: (t) => <Money value={t.montant} className="font-semibold" /> },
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
              <Button variant="outline" onClick={() => setCreating("vente")}><ShoppingCart aria-hidden="true" />Nouvelle vente</Button>
              <Button onClick={() => setCreating("entree")}><Plus aria-hidden="true" />Nouvelle entrée</Button>
            </>
          )
        }
      />

      <DataTable
        caption="Entrées financières"
        toolbar={
          <FilterBar
            surface="carte"
            search={recherche}
            onSearchChange={(v) => { setRecherche(v); if (page !== 1) modifier({ page: "1" }) }}
            searchLabel="Recherche (libellé, payeur, matricule, référence)"
            searchPlaceholder="Libellé, payeur, matricule…"
            filters={
              <>
                <FilterSelect label="Catégorie" value={f.categorie} defaultValue="toutes" onChange={(categorie) => modifier({ categorie })}
                  options={[{ value: "toutes", label: "Toutes" }, ...CATEGORIES.map((c) => ({ value: c, label: c }))]} />
                <PeriodeField facultatif label="Période des entrées" className="w-full sm:w-[300px]"
                  value={{ debut, fin }} onChange={(p) => modifier({ debut: p.debut, fin: p.fin })} />
              </>
            }
            activeFilters={activeFilters}
            onReset={effacer}
            count={!error && !loading ? (
              <>{filtered ? "Total filtré" : "Total des entrées"} : <b className="font-semibold text-foreground"><Money value={totalMontant} /></b></>
            ) : undefined}
          />
        }
        columns={columns}
        rows={items}
        getRowKey={(t) => t.reference}
        loading={loading}
        error={error}
        onRetry={load}
        footer={total > 0 ? <Pager page={page} limit={LIMIT} total={total} onPageChange={(n) => modifier({ page: String(n) })} disabled={loading} noun={["entrée", "entrées"]} /> : null}
        empty={
          <EmptyState
            icon={Inbox}
            title={filtered ? "Aucun résultat" : "Aucune entrée"}
            message={filtered ? "Aucune entrée pour ces filtres." : "Les inscriptions payées, dons, ventes et stands apparaîtront ici."}
            action={filtered
              ? <Button variant="tonal" size="sm" onClick={effacer}>Tout effacer</Button>
              : canWrite ? <Button variant="tonal" size="sm" onClick={() => setCreating("entree")}>Nouvelle entrée</Button> : undefined}
          />
        }
        renderCard={(t) => (
          <button type="button" onClick={() => setSelected(t.reference)}
            aria-label={`Voir le détail de l'entrée ${t.reference}`}
            className="flex w-full items-start justify-between gap-3 rounded-[18px] bg-tint p-4 text-left hover:bg-tint-2">
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{t.libelle}</span>
              <span className="block text-xs text-muted-foreground">
                {formatDate(t.date_transaction)} · {t.categorie} · {t.mode_paiement}
              </span>
            </span>
            <Money value={t.montant} className="shrink-0 text-sm font-bold" />
          </button>
        )}
      />

      {creating && <OperationDialog type={creating} open onClose={() => setCreating(null)} onSaved={load} />}
      <EntreeDetail reference={selected} onClose={() => setSelected(null)} />
    </DashboardLayout>
  )
}
