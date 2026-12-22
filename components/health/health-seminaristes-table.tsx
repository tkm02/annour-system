"use client"

import { useCallback, useEffect, useState } from "react"
import { FileHeart, Users } from "lucide-react"

import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar } from "@/components/common/filter-bar"
import Pager from "@/components/common/pager"
import { EmptyState, errorText } from "@/components/common/states"
import HealthSeminaristModal from "@/components/health/health-seminarist-modal"
import { Button } from "@/components/ui/button"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { scientificApi, type Seminariste } from "@/lib/api"
import { niveauSeminaire } from "@/lib/niveaux"
import { countLabel } from "@/lib/table"

const LIMIT = 20

/** Filtre « Santé » : paramètre `sante` de l'API (refusé aux rôles sans accès aux données de santé). */
const FILTRES_SANTE = [
  { valeur: "allergie", libelle: "Allergie signalée" },
  { valeur: "antecedent_medical", libelle: "Antécédent signalé" },
] as const

const sexeTexte = (s: Seminariste) => (s.sexe === "F" ? "Féminin" : "Masculin")
const niveauTexte = (s: Seminariste) => niveauSeminaire(s.niveau)?.libelle ?? (s.niveau || "Non classé")

/** F-S2 : séminaristes réels (pagination serveur), ouverture de la fiche médicale. */
export default function HealthSeminaristesTable({ santeInitiale }: { santeInitiale?: string }) {
  const [search, setSearch] = useState("")
  // Filtres appliqués tout de suite (guide § 5) : recherche 300 ms après la dernière frappe
  const appliedSearch = useDebouncedValue(search.trim(), 300)
  const [sexe, setSexe] = useState("tous")
  const [sante, setSante] = useState(() => FILTRES_SANTE.find((f) => f.valeur === santeInitiale)?.valeur ?? "tous")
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
      // Inscriptions vérifiées seulement, y compris pour l'administration : les autres n'ont pas de consultation, sauf
      // urgence (PWA) (décision du 2026-12-22)
      const filters: Record<string, string> = { inscription: "verifiees" }
      if (appliedSearch) filters.search = appliedSearch
      if (sexe !== "tous") filters.sexe = sexe
      if (sante !== "tous") filters.sante = sante
      const res = await scientificApi.getSeminaristes(page, LIMIT, filters)
      setItems(res.data)
      setTotal(res.total)
    } catch (err) {
      setError(errorText(err, "Liste des séminaristes indisponible"))
    } finally {
      setLoading(false)
    }
  }, [page, appliedSearch, sexe, sante])

  useEffect(() => {
    load()
  }, [load])

  const ficheButton = (s: Seminariste) => (
    <Button size="sm" variant="outline" className="gap-1" onClick={() => setSelected(s.matricule)}
      aria-label={`Fiche médicale de ${s.nom} ${s.prenom}`}>
      <FileHeart className="h-4 w-4" aria-hidden="true" />Fiche
    </Button>
  )

  const columns: Column<Seminariste>[] = [
    { id: "matricule", header: "Matricule", cell: (s) => s.matricule, className: "font-mono text-xs" },
    { id: "nom", header: "Nom et prénoms", cell: (s) => <span className="font-medium">{s.nom} {s.prenom}</span> },
    { id: "sexe", header: "Sexe", cell: sexeTexte },
    { id: "dortoir", header: "Dortoir", cell: (s) => s.dortoir ?? "—", hideBelow: "lg" },
    { id: "niveau", header: "Niveau", cell: niveauTexte, hideBelow: "lg" },
    { id: "actions", header: <span className="sr-only">Actions</span>, cell: ficheButton, align: "right" },
  ]

  const filtered = !!appliedSearch || sexe !== "tous" || sante !== "tous"

  return (
    <>
      <div role="search">
        <FilterBar
          search={search}
          onSearchChange={(v) => { setSearch(v); setPage(1) }}
          searchLabel="Rechercher un séminariste"
          searchPlaceholder="Nom, prénom ou matricule"
          filters={
            <>
              <Select value={sexe} onValueChange={(v) => { setSexe(v); setPage(1) }}>
                <SelectTrigger className="w-full bg-card sm:w-44" aria-label="Filtrer par sexe"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="tous">Tous les sexes</SelectItem>
                  <SelectItem value="M">Masculin</SelectItem>
                  <SelectItem value="F">Féminin</SelectItem>
                </SelectContent>
              </Select>
              <Select value={sante} onValueChange={(v) => { setSante(v as typeof sante); setPage(1) }}>
                <SelectTrigger className="w-full bg-card sm:w-52" aria-label="Filtrer par information de santé"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="tous">Toutes les fiches</SelectItem>
                  {FILTRES_SANTE.map((f) => <SelectItem key={f.valeur} value={f.valeur}>{f.libelle}</SelectItem>)}
                </SelectContent>
              </Select>
            </>
          }
          activeFilters={[
            ...(sexe !== "tous" ? [{ label: `Sexe : ${sexe === "F" ? "Féminin" : "Masculin"}`, onRemove: () => { setSexe("tous"); setPage(1) } }] : []),
            ...(sante !== "tous" ? [{ label: FILTRES_SANTE.find((f) => f.valeur === sante)?.libelle ?? sante, onRemove: () => { setSante("tous"); setPage(1) } }] : []),
          ]}
          onReset={() => { setSearch(""); setSexe("tous"); setSante("tous"); setPage(1) }}
          count={!loading && !error ? countLabel(total, total, "séminariste", "séminaristes") : undefined}
        />
      </div>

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
          <div className="flex items-start justify-between gap-3 rounded-[18px] bg-card shadow-soft p-3">
            <div className="min-w-0">
              <p className="font-medium">{s.nom} {s.prenom}</p>
              <p className="font-mono text-xs text-muted-foreground">{s.matricule}</p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{sexeTexte(s)}</span>
                <span>Dortoir : {s.dortoir ?? "—"}</span>
                <span>Niveau : {niveauTexte(s)}</span>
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
