"use client"

import { useCallback, useEffect, useState } from "react"
import { FileHeart, Users } from "lucide-react"

import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar } from "@/components/common/filter-bar"
import Pager from "@/components/common/pager"
import { EmptyState, errorText } from "@/components/common/states"
import HealthSeminaristModal from "@/components/health/health-seminarist-modal"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { scientificApi, type Seminariste } from "@/lib/api"
import { countLabel } from "@/lib/table"

const LIMIT = 20

/** F-S2 : séminaristes réels (pagination serveur), ouverture de la fiche médicale. */
export default function HealthSeminaristesTable() {
  const [search, setSearch] = useState("")
  const [appliedSearch, setAppliedSearch] = useState("")
  const [sexe, setSexe] = useState("tous")
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<Seminariste[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const filters: Record<string, string> = {}
      if (appliedSearch) filters.search = appliedSearch
      if (sexe !== "tous") filters.sexe = sexe
      const res = await scientificApi.getSeminaristes(page, LIMIT, Object.keys(filters).length ? filters : undefined)
      setItems(res.data)
      setTotal(res.total)
    } catch (err) {
      setError(errorText(err, "Liste des séminaristes indisponible"))
    } finally {
      setLoading(false)
    }
  }, [page, appliedSearch, sexe])

  useEffect(() => {
    load()
  }, [load])

  const ficheButton = (s: Seminariste) => (
    <Button size="sm" variant="outline" className="gap-1" onClick={() => setSelected(s.matricule)}
      aria-label={`Fiche médicale de ${s.nom} ${s.prenom}`}>
      <FileHeart className="h-4 w-4" aria-hidden="true" />Fiche
    </Button>
  )

  const sexeBadge = (s: Seminariste) => <Badge variant={s.sexe === "M" ? "default" : "secondary"}>{s.sexe}</Badge>

  const columns: Column<Seminariste>[] = [
    { id: "matricule", header: "Matricule", cell: (s) => s.matricule, className: "font-mono text-xs" },
    { id: "nom", header: "Nom et prénoms", cell: (s) => <span className="font-medium">{s.nom} {s.prenom}</span> },
    { id: "sexe", header: "Sexe", cell: sexeBadge },
    { id: "dortoir", header: "Dortoir", cell: (s) => s.dortoir ?? "—", hideBelow: "md" },
    { id: "niveau", header: "Niveau", cell: (s) => s.niveau ?? "—", hideBelow: "md" },
    { id: "actions", header: <span className="sr-only">Actions</span>, cell: ficheButton, align: "right" },
  ]

  const filtered = !!appliedSearch || sexe !== "tous"

  return (
    <>
      {/* Recherche appliquée à la validation (Entrée ou bouton), comme avant ; le filtre Sexe s'applique dès le choix */}
      <form role="search" onSubmit={(e) => { e.preventDefault(); setPage(1); setAppliedSearch(search.trim()) }}>
        <FilterBar
          search={search}
          onSearchChange={setSearch}
          searchLabel="Rechercher un séminariste"
          searchPlaceholder="Nom, prénom ou matricule"
          filters={
            <Select value={sexe} onValueChange={(v) => { setSexe(v); setPage(1) }}>
              <SelectTrigger className="w-full sm:w-40" aria-label="Filtrer par sexe"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="tous">Tous</SelectItem>
                <SelectItem value="M">Masculin</SelectItem>
                <SelectItem value="F">Féminin</SelectItem>
              </SelectContent>
            </Select>
          }
          actions={<Button type="submit" variant="outline">Rechercher</Button>}
          count={!loading && !error ? countLabel(total, total, "séminariste", "séminaristes") : undefined}
        />
      </form>

      <DataTable
        caption="Séminaristes : accès aux fiches médicales"
        columns={columns}
        rows={items}
        getRowKey={(s) => s.matricule}
        loading={loading}
        error={error}
        onRetry={load}
        empty={
          <EmptyState
            icon={Users}
            title={filtered ? "Aucun résultat" : undefined}
            message="Aucun séminariste trouvé."
          />
        }
        renderCard={(s) => (
          <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card p-3">
            <div className="min-w-0">
              <p className="font-medium">{s.nom} {s.prenom}</p>
              <p className="font-mono text-xs text-muted-foreground">{s.matricule}</p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {sexeBadge(s)}
                <span>Dortoir : {s.dortoir ?? "—"}</span>
                <span>Niveau : {s.niveau ?? "—"}</span>
              </p>
            </div>
            {ficheButton(s)}
          </div>
        )}
      />
      {!error && total > 0 && <Pager page={page} limit={LIMIT} total={total} onPageChange={setPage} disabled={loading} />}

      <HealthSeminaristModal matricule={selected} onClose={() => setSelected(null)} />
    </>
  )
}
