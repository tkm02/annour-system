"use client"

import { useCallback, useEffect, useState } from "react"
import { FileDown, Loader2, Pill } from "lucide-react"
import { toast } from "sonner"

import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar, FilterSelect } from "@/components/common/filter-bar"
import Pager from "@/components/common/pager"
import { EmptyState, errorText } from "@/components/common/states"
import { StatusBadge } from "@/components/common/status-badge"
import TraitementModal from "@/components/health/traitement-modal"
import { Button } from "@/components/ui/button"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { santeApi, type StatutTraitement, type TraitementApporte } from "@/lib/api"
import { TYPE_PATIENT_LABELS, typePatient } from "@/lib/patient"
import { countLabel } from "@/lib/table"
import { STATUTS, exportFicheDuJourPdf, libelleForme, nomComplet, periode, resumePosologie } from "@/lib/traitements"

const LIMIT = 20
const STATUT_TOUS = "tous"
const OPTIONS_STATUT = [
  { value: STATUT_TOUS, label: "Tous" },
  { value: "actif", label: "En cours" },
  { value: "arrete", label: "Arrêtés" },
  { value: "termine", label: "Terminés" },
]
const OPTIONS_MANQUEES = [{ value: "non", label: "Toutes" }, { value: "oui", label: "Avec une prise manquée" }]

/** Médicaments apportés (2026-12-21) : liste de l'édition, en cours d'abord, et fiche papier des prises du jour. */
export default function TraitementsTable() {
  const [search, setSearch] = useState("")
  const appliedSearch = useDebouncedValue(search.trim(), 300)
  const [statut, setStatut] = useState(STATUT_TOUS)
  const [manquees, setManquees] = useState("non")
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<TraitementApporte[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<TraitementApporte | null>(null)
  const [impression, setImpression] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await santeApi.getTraitements({
        page, limit: LIMIT, search: appliedSearch || undefined,
        statut: statut === STATUT_TOUS ? undefined : (statut as StatutTraitement), manquees: manquees === "oui",
      })
      setItems(res.data)
      setTotal(res.total)
    } catch (err) {
      setError(errorText(err, "Médicaments indisponibles"))
    } finally {
      setLoading(false)
    }
  }, [page, appliedSearch, statut, manquees])

  useEffect(() => {
    load()
  }, [load])

  const imprimerJour = async () => {
    setImpression(true)
    try {
      await exportFicheDuJourPdf(await santeApi.getTournee())
    } catch (err) {
      toast.error(errorText(err, "Fiche du jour impossible"))
    } finally {
      setImpression(false)
    }
  }

  const changer = (setter: (v: string) => void) => (v: string) => { setter(v); setPage(1) }
  const actifs = [
    ...(statut !== STATUT_TOUS ? [{ label: `Statut : ${OPTIONS_STATUT.find((o) => o.value === statut)?.label}`, onRemove: () => changer(setStatut)(STATUT_TOUS) }] : []),
    ...(manquees === "oui" ? [{ label: "Avec une prise manquée", onRemove: () => changer(setManquees)("non") }] : []),
  ]
  const filtre = appliedSearch || statut !== STATUT_TOUS || manquees === "oui"

  const ouvrir = (t: TraitementApporte) => (
    <Button size="sm" variant="outline" onClick={() => setSelected(t)}
      aria-label={`Ouvrir ${nomComplet(t)} de ${t.patient_info?.nom_prenoms ?? t.patient}`}>
      Ouvrir
    </Button>
  )
  const statutBadge = (t: TraitementApporte) => (
    <span className="flex flex-wrap gap-1.5">
      <StatusBadge tone={STATUTS[t.statut].ton}>{STATUTS[t.statut].libelle}</StatusBadge>
      {t.prises_manquees > 0 && <StatusBadge tone="danger">{t.prises_manquees} manquée{t.prises_manquees > 1 ? "s" : ""}</StatusBadge>}
    </span>
  )

  const columns: Column<TraitementApporte>[] = [
    {
      id: "patient", header: "Patient", cell: (t) => (
        <>
          <div>{t.patient_info?.nom_prenoms ?? "—"}</div>
          <div className="text-xs text-muted-foreground">
            <span className="font-mono">{t.patient}</span> · {t.patient_info?.groupe ?? TYPE_PATIENT_LABELS[typePatient(t.type_patient)]}
          </div>
        </>
      ),
    },
    {
      id: "medicament", header: "Médicament", cell: (t) => (
        <>
          <div className="font-medium">{nomComplet(t)}</div>
          <div className="text-xs text-muted-foreground">{libelleForme(t.forme)}</div>
        </>
      ),
    },
    { id: "posologie", header: "Posologie", cell: (t) => <span className="text-sm">{resumePosologie(t)}</span>, className: "max-w-xs", hideBelow: "lg" },
    { id: "periode", header: "Période", cell: (t) => <span className="whitespace-nowrap text-sm">{periode(t)}</span>, hideBelow: "md" },
    { id: "statut", header: "Statut", cell: statutBadge },
    { id: "actions", header: <span className="sr-only">Actions</span>, cell: ouvrir, align: "right" },
  ]

  return (
    <>
      <div role="search">
        <FilterBar
          search={search}
          onSearchChange={(v) => { setSearch(v); setPage(1) }}
          searchLabel="Rechercher un médicament ou un patient"
          searchPlaceholder="Nom, matricule, badge ou médicament"
          filters={
            <>
              <FilterSelect label="Statut" value={statut} onChange={changer(setStatut)} options={OPTIONS_STATUT} defaultValue={STATUT_TOUS} />
              <FilterSelect label="Prises" value={manquees} onChange={changer(setManquees)} options={OPTIONS_MANQUEES} defaultValue="non" />
            </>
          }
          activeFilters={actifs}
          onReset={() => { setSearch(""); setStatut(STATUT_TOUS); setManquees("non"); setPage(1) }}
          count={!loading && !error ? countLabel(total, total, "médicament", "médicaments") : undefined}
          actions={
            <Button variant="outline" className="gap-2" onClick={imprimerJour} disabled={impression}>
              {impression ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileDown className="h-4 w-4" aria-hidden="true" />}
              Fiche des prises du jour
            </Button>
          }
        />
      </div>

      <DataTable
        caption="Médicaments apportés, en cours d'abord"
        columns={columns}
        rows={items}
        getRowKey={(t) => t.id}
        loading={loading}
        error={error}
        onRetry={load}
        empty={
          <EmptyState
            icon={Pill}
            title={filtre ? "Aucun résultat" : undefined}
            message={filtre ? "Aucun médicament ne correspond à ces filtres." : "Aucun médicament enregistré. La commission Santé les saisit dans la PWA, après le scan du patient."}
          />
        }
        renderCard={(t) => (
          <div className="flex items-start justify-between gap-3 rounded-[18px] bg-card shadow-soft p-3">
            <div className="min-w-0 space-y-1">
              <p className="font-medium">{nomComplet(t)}</p>
              <p className="text-sm">{t.patient_info?.nom_prenoms ?? "—"}</p>
              <p className="text-xs text-muted-foreground"><span className="font-mono">{t.patient}</span> · {t.patient_info?.groupe}</p>
              <p className="text-sm text-muted-foreground">{resumePosologie(t)}</p>
              {statutBadge(t)}
            </div>
            {ouvrir(t)}
          </div>
        )}
      />
      {!error && total > 0 && <Pager page={page} limit={LIMIT} total={total} onPageChange={setPage} disabled={loading} />}

      <TraitementModal traitementId={selected?.id ?? null} patientInfo={selected?.patient_info} onClose={() => setSelected(null)} onChanged={load} />
    </>
  )
}
