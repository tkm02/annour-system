"use client"

import { useCallback, useEffect, useState } from "react"
import { ClipboardList } from "lucide-react"

import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar } from "@/components/common/filter-bar"
import Pager from "@/components/common/pager"
import { EmptyState, errorText } from "@/components/common/states"
import ConsultationModal from "@/components/health/consultation-modal"
import HealthSeminaristModal from "@/components/health/health-seminarist-modal"
import { Button } from "@/components/ui/button"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { santeApi, type Consultation } from "@/lib/api"
import { formatDate } from "@/lib/format"
import { TYPE_PATIENT_LABELS, typePatient } from "@/lib/patient"
import { countLabel } from "@/lib/table"

const LIMIT = 20

/** F-S4 : toutes les consultations (GET /sante/consultations), plus récentes d'abord. */
export default function ConsultationsTable() {
  const [search, setSearch] = useState("")
  // Filtres appliqués tout de suite (guide § 5) : recherche 300 ms après la dernière frappe
  const appliedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<Consultation[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [fiche, setFiche] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await santeApi.getConsultations({ page, limit: LIMIT, search: appliedSearch || undefined })
      setItems(res.data)
      setTotal(res.total)
    } catch (err) {
      setError(errorText(err, "Consultations indisponibles"))
    } finally {
      setLoading(false)
    }
  }, [page, appliedSearch])

  useEffect(() => {
    load()
  }, [load])

  const openButton = (c: Consultation) => (
    <Button size="sm" variant="outline" onClick={() => setSelected(c.id)}
      aria-label={`Ouvrir la consultation du ${formatDate(c.date_consultation, true)} de ${c.patient_nom_prenoms ?? c.matricule}`}>
      Ouvrir
    </Button>
  )

  const columns: Column<Consultation>[] = [
    { id: "date", header: "Date", cell: (c) => <span className="whitespace-nowrap">{formatDate(c.date_consultation, true)}</span> },
    {
      id: "patient", header: "Patient", cell: (c) => (
        <>
          <div>{c.patient_nom_prenoms ?? "—"}</div>
          <div className="font-mono text-xs text-muted-foreground">{c.matricule}</div>
        </>
      ),
    },
    { id: "type", header: "Type", cell: (c) => <span className="whitespace-nowrap">{TYPE_PATIENT_LABELS[typePatient(c.type_patient)]}</span>, hideBelow: "md" },
    { id: "motif", header: "Motif", cell: (c) => c.motif_consultation, className: "max-w-xs truncate" },
    { id: "medecin", header: "Médecin", cell: (c) => c.medecin_responsable ?? "—", hideBelow: "lg" },
    { id: "actions", header: <span className="sr-only">Actions</span>, cell: openButton, align: "right" },
  ]

  return (
    <>
      <div role="search">
        <FilterBar
          search={search}
          onSearchChange={(v) => { setSearch(v); setPage(1) }}
          searchLabel="Rechercher un patient"
          searchPlaceholder="Nom, matricule ou badge"
          onReset={() => { setSearch(""); setPage(1) }}
          count={!loading && !error ? countLabel(total, total, "consultation", "consultations") : undefined}
        />
      </div>

      <DataTable
        caption="Consultations médicales, des plus récentes aux plus anciennes"
        columns={columns}
        rows={items}
        getRowKey={(c) => c.id}
        loading={loading}
        error={error}
        onRetry={load}
        empty={
          <EmptyState
            icon={ClipboardList}
            title={appliedSearch ? "Aucun résultat" : undefined}
            message={appliedSearch ? "Aucune consultation ne correspond à cette recherche." : "Aucune consultation."}
          />
        }
        renderCard={(c) => (
          <div className="flex items-start justify-between gap-3 rounded-[18px] bg-card shadow-soft p-3">
            <div className="min-w-0">
              <p className="font-medium">{c.patient_nom_prenoms ?? "—"}</p>
              <p className="text-xs text-muted-foreground">
                <span className="font-mono">{c.matricule}</span> · {TYPE_PATIENT_LABELS[typePatient(c.type_patient)]}
              </p>
              <p className="truncate text-sm text-muted-foreground">{c.motif_consultation}</p>
              <p className="text-xs text-muted-foreground">{formatDate(c.date_consultation, true)}</p>
            </div>
            {openButton(c)}
          </div>
        )}
      />
      {!error && total > 0 && <Pager page={page} limit={LIMIT} total={total} onPageChange={setPage} disabled={loading} />}

      <ConsultationModal consultationId={selected} onClose={() => setSelected(null)} onChanged={load}
        onOpenFiche={(matricule) => { setSelected(null); setFiche(matricule) }} />
      <HealthSeminaristModal matricule={fiche} onClose={() => setFiche(null)} />
    </>
  )
}
