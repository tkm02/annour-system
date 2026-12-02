"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Download, Eye, FileSpreadsheet, Filter, Loader2, RotateCcw, Search,
  SlidersHorizontal, X,
} from "lucide-react"
import { toast } from "sonner"

import Pager from "@/components/common/pager"
import { EmptyState, ErrorState, LoadingState } from "@/components/common/states"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useRemoteData } from "@/hooks/use-remote-data"
import { recensementCoApi } from "@/lib/api"
import { downloadBlob } from "@/lib/format"
import {
  ALL, COLONNES_TRI, COLONNE_TRI_LABELS, FILTRES_VIDES, PAGE_SIZE, QUALITE_LABELS, SEXE_LABELS, STATUT_LABELS,
  TYPE_LABELS, ariaSort, buildExportParams, buildListParams, exportFilename, filtresActifsDetail, hasActiveFilters,
  nombreFiltresActifs, pageRecalee, qualiteLabel, triEffectif, triSuivant, typeLabel,
  type ChampFiltre, type ColonneTri, type ExportFormat, type FiltresCO, type SensTri, type TriCO,
} from "@/lib/recensement-co"
import { CoPhoto, StatutBadge, apiErrorMessage } from "./co-shared"

const SEARCH_DELAY_MS = 350

type Options = Array<[string, string]>

function FilterSelect({ id, label, value, allLabel, options, onChange }: {
  id: string
  label: string
  value: string
  allLabel: string
  options: Options
  onChange: (value: string) => void
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{allLabel}</SelectItem>
          {options.map(([code, text]) => <SelectItem key={code} value={code}>{text}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

interface FiltreColonne {
  label: string
  value: string
  allLabel: string
  options: Options
  onChange: (value: string) => void
}

/** Menu « entonnoir » d'un en-tête : une valeur à la fois, comme l'API. */
function FiltreEnTete({ label, value, allLabel, options, onChange }: FiltreColonne) {
  const actif = value !== ALL
  const valeurActive = options.find(([code]) => code === value)?.[1] ?? value
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className={cn("relative size-7", actif && "text-primary")}
          aria-label={`Filtrer par ${label.toLowerCase()}${actif ? ` (filtre actif : ${valeurActive})` : ""}`}>
          <Filter className={cn("h-3.5 w-3.5", actif && "fill-current")} aria-hidden="true" />
          {actif && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-primary" aria-hidden="true" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          <DropdownMenuRadioItem value={ALL}>{allLabel}</DropdownMenuRadioItem>
          {options.map(([code, text]) => <DropdownMenuRadioItem key={code} value={code}>{text}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** En-tête de colonne : libellé cliquable pour trier (flèche) et, si prévu, menu de filtre. */
function EnTeteColonne({ label, colonne, tri, onTri, filtre, className }: {
  label: string
  colonne: ColonneTri
  tri: TriCO
  onTri: (colonne: ColonneTri) => void
  filtre?: FiltreColonne
  className?: string
}) {
  const sort = ariaSort(tri, colonne)
  const Icone = sort === "ascending" ? ArrowUp : sort === "descending" ? ArrowDown : ArrowUpDown
  return (
    <TableHead aria-sort={sort} className={className}>
      <div className="flex items-center gap-0.5">
        <button type="button" onClick={() => onTri(colonne)}
          className={cn("-ml-2 inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary",
            sort !== "none" && "text-foreground")}>
          {label}
          <Icone className={cn("h-3.5 w-3.5", sort === "none" && "opacity-40")} aria-hidden="true" />
          <span className="sr-only">
            {sort === "ascending" ? " : trier en ordre décroissant" : sort === "descending" ? " : revenir à l'ordre par défaut" : " : trier"}
          </span>
        </button>
        {filtre && <FiltreEnTete {...filtre} />}
      </div>
    </TableHead>
  )
}

/** Onglet « Fiches » : liste paginée côté serveur, recherche, tri et filtres par colonne, export. */
export default function CoFichesTab({ version, commissions, edition, onOpen }: {
  version: number
  commissions: string[]
  edition: string | null
  onOpen: (id: string) => void
}) {
  const [filtres, setFiltres] = useState<FiltresCO>(FILTRES_VIDES)
  const [tri, setTri] = useState<TriCO>(null)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [exporting, setExporting] = useState<ExportFormat | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)

  // Anti-rebond de la recherche : la requête part après une pause de frappe
  useEffect(() => {
    const q = search.trim()
    if (q === filtres.q) return
    const timer = setTimeout(() => {
      setFiltres((f) => ({ ...f, q }))
      setPage(1)
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [search, filtres.q])

  const params = useMemo(() => buildListParams(filtres, page, PAGE_SIZE, tri), [filtres, page, tri])
  const fetcher = useCallback(() => recensementCoApi.list(params), [params])
  const { data, error, loading, reload } = useRemoteData(fetcher, version)

  // Page devenue vide après une action (fiche validée hors filtre, etc.) : revenir à la dernière page non vide
  if (data && !loading && !error) {
    const recalee = pageRecalee(page, data.total, data.data.length)
    if (recalee !== page) setPage(recalee)
  }

  const setFilter = (field: ChampFiltre) => (value: string) => {
    setFiltres((f) => ({ ...f, [field]: value }))
    setPage(1)
  }
  const changerTri = (suivant: TriCO) => {
    setTri(suivant)
    setPage(1)
  }
  const trierPar = (colonne: ColonneTri) => changerTri(triSuivant(tri, colonne))
  // Sélecteur mobile : commission croissante = ordre par défaut
  const choisirTri = (colonne: ColonneTri, sens: SensTri) =>
    changerTri(colonne === "commission" && sens === "asc" ? null : { colonne, sens })
  const reset = () => {
    setSearch("")
    setFiltres(FILTRES_VIDES)
    setPage(1)
  }

  const exporter = async (format: ExportFormat) => {
    setExporting(format)
    try {
      // Recherche affichée, même si l'anti-rebond n'a pas encore relancé la liste
      const { blob, filename } = await recensementCoApi.export(buildExportParams(format, { ...filtres, q: search.trim() }, tri))
      downloadBlob(blob, filename ?? exportFilename(format, edition))
      toast.success(format === "csv" ? "Export CSV téléchargé" : "Export Excel téléchargé")
    } catch (err) {
      toast.error(apiErrorMessage(err, "Export impossible"))
    } finally {
      setExporting(null)
    }
  }

  const rows = data?.data ?? []
  const total = data?.total ?? 0
  const filtresActifs = hasActiveFilters(filtres) || search.trim() !== ""
  const nbFiltres = nombreFiltresActifs(filtres)
  const pastilles = filtresActifsDetail(filtres)
  const triCourant = triEffectif(tri)
  const commissionOptions = useMemo(() => {
    const all = new Set(commissions)
    if (filtres.commission !== ALL) all.add(filtres.commission)
    return [...all].sort((a, b) => a.localeCompare(b, "fr")).map((c): [string, string] => [c, c])
  }, [commissions, filtres.commission])

  // Mêmes filtres pour les menus des en-têtes (écran large) et les listes déroulantes (mobile)
  const filtresColonnes: Record<ChampFiltre, FiltreColonne> = {
    commission: { label: "Commission", value: filtres.commission, allLabel: "Toutes", options: commissionOptions, onChange: setFilter("commission") },
    qualite: { label: "Qualité", value: filtres.qualite, allLabel: "Toutes", options: Object.entries(QUALITE_LABELS), onChange: setFilter("qualite") },
    sexe: { label: "Sexe", value: filtres.sexe, allLabel: "Tous", options: Object.entries(SEXE_LABELS), onChange: setFilter("sexe") },
    type: { label: "Ancien / nouveau", value: filtres.type, allLabel: "Tous", options: Object.entries(TYPE_LABELS), onChange: setFilter("type") },
    statut: { label: "Statut", value: filtres.statut, allLabel: "Tous", options: Object.entries(STATUT_LABELS), onChange: setFilter("statut") },
  }

  const vide = filtresActifs ? (
    <EmptyState message="Aucune fiche ne correspond aux filtres." action={
      <Button variant="outline" size="sm" onClick={reset} className="gap-2">
        <RotateCcw className="h-4 w-4" aria-hidden="true" /> Réinitialiser les filtres
      </Button>
    } />
  ) : (
    <EmptyState message="Aucune fiche pour cette édition." />
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-end">
        <div className="space-y-1.5 md:w-72">
          <Label htmlFor="co-recherche" className="text-xs text-muted-foreground">Recherche</Label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="co-recherche" type="search" className="pl-9" placeholder="Nom ou prénoms" maxLength={100}
              value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        {/* Mobile : tri et filtres repliables (sur écran large, ils sont dans les en-têtes du tableau) */}
        <div className="flex items-end gap-2 md:hidden">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Label htmlFor="co-tri" className="text-xs text-muted-foreground">Trier par</Label>
            <Select value={triCourant.colonne} onValueChange={(c) => choisirTri(c as ColonneTri, triCourant.sens)}>
              <SelectTrigger id="co-tri" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {COLONNES_TRI.map((c) => <SelectItem key={c} value={c}>{COLONNE_TRI_LABELS[c]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button type="button" variant="outline" size="icon"
            aria-label={triCourant.sens === "asc" ? "Ordre croissant : passer en décroissant" : "Ordre décroissant : passer en croissant"}
            onClick={() => choisirTri(triCourant.colonne, triCourant.sens === "asc" ? "desc" : "asc")}>
            {triCourant.sens === "asc" ? <ArrowUp className="h-4 w-4" aria-hidden="true" /> : <ArrowDown className="h-4 w-4" aria-hidden="true" />}
          </Button>
          <Button type="button" variant="outline" className="gap-2"
            aria-expanded={filtersOpen} aria-controls="co-filtres" onClick={() => setFiltersOpen((o) => !o)}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Filtres ({nbFiltres})
            <ChevronDown className={cn("h-4 w-4 transition-transform", filtersOpen && "rotate-180")} aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div id="co-filtres" className={cn("grid-cols-1 gap-3 sm:grid-cols-2 md:hidden", filtersOpen ? "grid" : "hidden")}>
        {(Object.keys(filtresColonnes) as ChampFiltre[]).map((champ) => (
          <FilterSelect key={champ} id={`co-f-${champ}`} {...filtresColonnes[champ]} />
        ))}
      </div>

      {pastilles.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Filtres actifs">
          {pastilles.map(({ champ, label, valeur }) => (
            <li key={champ}>
              <Button type="button" variant="outline" size="sm" className="h-7 gap-1 rounded-full px-3"
                onClick={() => setFilter(champ)(ALL)}>
                <span className="text-muted-foreground">{label} :</span> {valeur}
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only"> (retirer ce filtre)</span>
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {loading && data ? "Actualisation…" : `${total} fiche${total > 1 ? "s" : ""}`}
        </p>
        <div className="flex flex-wrap gap-2">
          {filtresActifs && (
            <Button variant="ghost" size="sm" onClick={reset} className="gap-2">
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> Réinitialiser les filtres
            </Button>
          )}
          <Button variant="outline" size="sm" className="gap-2" disabled={!!exporting} onClick={() => exporter("csv")}>
            {exporting === "csv" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
            Exporter en CSV
          </Button>
          <Button variant="outline" size="sm" className="gap-2" disabled={!!exporting} onClick={() => exporter("xlsx")}>
            {exporting === "xlsx" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />}
            Exporter en Excel
          </Button>
        </div>
      </div>

      {error ? (
        <ErrorState message={apiErrorMessage(error, "Liste des fiches indisponible")} onRetry={reload} />
      ) : !data ? (
        <LoadingState label="Chargement des fiches…" />
      ) : (
        <div aria-busy={loading}>
          {/* Mobile : cartes empilées */}
          <div className="md:hidden">
            {rows.length === 0 ? vide : (
              <ul className="space-y-3">
                {rows.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => onOpen(p.id)}
                      className="flex w-full items-center gap-3 rounded-lg border bg-background p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary">
                      <CoPhoto url={p.photo_url} sexe={p.sexe} name={`${p.nom} ${p.prenoms}`} inList className="h-16 w-[51px]" />
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className="block truncate font-medium"><span className="sr-only">Ouvrir la fiche : </span>{p.nom} {p.prenoms}</span>
                        <span className="block truncate text-sm text-muted-foreground">{p.commission} · {qualiteLabel(p.qualite)}</span>
                        <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <StatutBadge statut={p.statut_fiche} /> {typeLabel(p.type)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {/* Écran large : tableau, en-têtes conservés même sans résultat pour changer de filtre */}
          <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-14"><span className="sr-only">Photo</span></TableHead>
                  <EnTeteColonne label="Nom et prénoms" colonne="nom" tri={tri} onTri={trierPar} filtre={filtresColonnes.sexe} />
                  <EnTeteColonne label="Commission" colonne="commission" tri={tri} onTri={trierPar} filtre={filtresColonnes.commission} />
                  <EnTeteColonne label="Qualité" colonne="qualite" tri={tri} onTri={trierPar} filtre={filtresColonnes.qualite} />
                  <TableHead className="hidden lg:table-cell">Téléphone</TableHead>
                  <EnTeteColonne label="Ancien / nouveau" colonne="type" tri={tri} onTri={trierPar} filtre={filtresColonnes.type} />
                  <EnTeteColonne label="Statut" colonne="statut" tri={tri} onTri={trierPar} filtre={filtresColonnes.statut} />
                  <TableHead><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={8}>{vide}</TableCell>
                  </TableRow>
                ) : rows.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell><CoPhoto url={p.photo_url} sexe={p.sexe} name={`${p.nom} ${p.prenoms}`} inList /></TableCell>
                    <TableCell className="font-medium">{p.nom} {p.prenoms}</TableCell>
                    <TableCell>{p.commission}</TableCell>
                    <TableCell>{qualiteLabel(p.qualite)}</TableCell>
                    <TableCell className="hidden lg:table-cell">{p.telephone ?? "—"}</TableCell>
                    <TableCell>{typeLabel(p.type)}</TableCell>
                    <TableCell><StatutBadge statut={p.statut_fiche} /></TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" className="gap-2" onClick={() => onOpen(p.id)}>
                        <Eye className="h-4 w-4" aria-hidden="true" /> Voir<span className="sr-only"> la fiche de {p.nom} {p.prenoms}</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
      {data && total > 0 && <Pager page={page} limit={PAGE_SIZE} total={total} onPageChange={setPage} disabled={loading} />}
    </div>
  )
}
