"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  ArrowDown, ArrowUp, ArrowUpDown, Check, CheckCheck, Download, Eye, FileSpreadsheet, FileText, Loader2, RotateCcw, X,
} from "lucide-react"
import { toast } from "sonner"

import { FilterBar, FilterSelect } from "@/components/common/filter-bar"
import Pager from "@/components/common/pager"
import { EmptyState, ErrorState, LoadingState } from "@/components/common/states"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useRemoteData } from "@/hooks/use-remote-data"
import { recensementCoApi, type ParticipationCOListe } from "@/lib/api"
import { downloadBlob } from "@/lib/format"
import {
  ALL, COLONNES_TRI, COLONNE_TRI_LABELS, FILTRES_VIDES, LOT_MAX, PAGE_SIZE, QUALITE_LABELS, SEXE_LABELS, STATUT_LABELS,
  TYPE_LABELS, ariaSort, buildExportParams, buildListParams, exportFilename, filtresActifsDetail, hasActiveFilters,
  basculerFiche, basculerPage, bilanValidationLot, etatSelectionPage, pageRecalee, qualiteLabel,
  triEffectif, triSuivant, typeLabel, validableSansOuvrir,
  type ChampFiltre, type ColonneTri, type ExportFormat, type FiltresCO, type SensTri, type TriCO,
} from "@/lib/recensement-co"
import { ActionConfirm } from "./co-decision-dialogs"
import CoExportPdfDialog from "./co-export-pdf-dialog"
import { CoPhoto, StatutBadge, apiErrorMessage } from "./co-shared"

const SEARCH_DELAY_MS = 350
/** Longueur maximale de la recherche */
const RECHERCHE_MAX = 100

type Options = Array<[string, string]>

interface FiltreColonne {
  label: string
  value: string
  allLabel: string
  options: Options
  onChange: (value: string) => void
}

/** En-tête de colonne : libellé cliquable pour trier (flèche). Les filtres sont dans la barre commune (FilterBar). */
function EnTeteColonne({ label, colonne, tri, onTri, className }: {
  label: string
  colonne: ColonneTri
  tri: TriCO
  onTri: (colonne: ColonneTri) => void
  className?: string
}) {
  const sort = ariaSort(tri, colonne)
  const Icone = sort === "ascending" ? ArrowUp : sort === "descending" ? ArrowDown : ArrowUpDown
  return (
    <TableHead aria-sort={sort} className={className}>
      <div className="flex min-w-0 items-center gap-0.5">
        <button type="button" onClick={() => onTri(colonne)}
          className={cn("-ml-2 inline-flex min-w-0 items-center gap-1 rounded-md px-2 py-1 text-left hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary",
            sort !== "none" && "text-foreground")}>
          {label}
          <Icone className={cn("h-3.5 w-3.5 shrink-0", sort === "none" && "text-muted-foreground")} aria-hidden="true" />
          <span className="sr-only">
            {sort === "ascending" ? " : trier en ordre décroissant" : sort === "descending" ? " : revenir à l'ordre par défaut" : " : trier"}
          </span>
        </button>
      </div>
    </TableHead>
  )
}

/** Validation directe d'une fiche « soumise », sans ouvrir la fiche (le serveur refuse un cas à vérifier : 409). */
function BoutonValider({ fiche, busy, disabled, onValider }: {
  fiche: ParticipationCOListe
  busy: boolean
  disabled?: boolean
  onValider: (fiche: ParticipationCOListe) => void
}) {
  return (
    <Button size="sm" className="gap-2" disabled={busy || disabled} onClick={() => onValider(fiche)}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
      Valider<span className="sr-only"> la fiche de {fiche.nom} {fiche.prenoms}</span>
    </Button>
  )
}

/**
 * Onglet « Fiches » : liste paginée côté serveur, recherche, tri et filtres par colonne, export ; validation directe
 * d'une fiche « soumise » (bouton « Valider ») ou en lot (cases à cocher, sélection conservée d'une page à l'autre).
 */
export default function CoFichesTab({ version, commissions, edition, onOpen, onChanged, onShowCas }: {
  version: number
  commissions: string[]
  edition: string | null
  onOpen: (id: string) => void
  /** Après une validation : synthèse et liste rechargées */
  onChanged: () => void
  onShowCas: () => void
}) {
  const [filtres, setFiltres] = useState<FiltresCO>(FILTRES_VIDES)
  const [tri, setTri] = useState<TriCO>(null)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [exporting, setExporting] = useState<ExportFormat | null>(null)
  const [selection, setSelection] = useState<Set<string>>(() => new Set())
  const [validant, setValidant] = useState<Set<string>>(() => new Set())
  const [confirmLot, setConfirmLot] = useState(false)
  const [lotEnCours, setLotEnCours] = useState(false)
  const [pdfOuvert, setPdfOuvert] = useState(false)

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

  const validerUne = async (p: ParticipationCOListe) => {
    setValidant((v) => basculerFiche(v, p.id, true))
    try {
      await recensementCoApi.validate(p.id)
      toast.success(`Fiche de ${p.nom} ${p.prenoms} validée`)
      setSelection((sel) => basculerFiche(sel, p.id, false))
      onChanged()
    } catch (err) {
      toast.error(apiErrorMessage(err, "Validation impossible"))
    } finally {
      setValidant((v) => basculerFiche(v, p.id, false))
    }
  }

  const validerLot = async () => {
    setLotEnCours(true)
    try {
      const resultat = await recensementCoApi.validateBatch([...selection])
      const { titre, detail, casOuverts } = bilanValidationLot(resultat)
      const options = {
        description: detail ?? undefined,
        action: casOuverts ? { label: "Voir les cas", onClick: onShowCas } : undefined,
      }
      if (resultat.validees.length > 0) toast.success(titre, options)
      else toast.warning(titre, options)
      // Fiches traitées ou ignorées : la sélection repart de zéro
      setSelection(new Set())
      setConfirmLot(false)
      onChanged()
    } catch (err) {
      toast.error(apiErrorMessage(err, "Validation en lot impossible"))
      setConfirmLot(false)
    } finally {
      setLotEnCours(false)
    }
  }

  const rows = data?.data ?? []
  const etatPage = etatSelectionPage(rows, selection)
  const pageValidable = rows.some((r) => validableSansOuvrir(r.statut_fiche))
  const cocherPage = (cocher: boolean) => setSelection((sel) => basculerPage(rows, sel, cocher))
  const nbSelection = selection.size
  const lotTropGrand = nbSelection > LOT_MAX
  const total = data?.total ?? 0
  const filtresActifs = hasActiveFilters(filtres) || search.trim() !== ""
  const pastilles = filtresActifsDetail(filtres)
  const triCourant = triEffectif(tri)
  const commissionOptions = useMemo(() => {
    const all = new Set(commissions)
    if (filtres.commission !== ALL) all.add(filtres.commission)
    return [...all].sort((a, b) => a.localeCompare(b, "fr")).map((c): [string, string] => [c, c])
  }, [commissions, filtres.commission])

  // Une valeur à la fois par filtre, comme l'API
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
      <FilterBar
        search={search}
        onSearchChange={(v) => setSearch(v.slice(0, RECHERCHE_MAX))}
        searchLabel="Rechercher une fiche"
        searchPlaceholder="Nom ou prénoms…"
        filters={(Object.keys(filtresColonnes) as ChampFiltre[]).map((champ) => {
          const { label, value, allLabel, options, onChange } = filtresColonnes[champ]
          return (
            <FilterSelect key={champ} label={label} value={value} defaultValue={ALL} onChange={onChange}
              options={[{ value: ALL, label: allLabel }, ...options.map(([code, text]) => ({ value: code, label: text }))]} />
          )
        })}
        activeFilters={pastilles.map(({ champ, label, valeur }) => ({ label: `${label} : ${valeur}`, onRemove: () => setFilter(champ)(ALL) }))}
        onReset={reset}
        count={loading && data ? "Actualisation…" : data ? `${total} fiche${total > 1 ? "s" : ""}` : undefined}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Sous 1536 px : tri par liste (au-delà, toutes les colonnes sont affichées et se trient par leur en-tête) */}
        <div className="flex items-center gap-2 2xl:hidden">
          <Label htmlFor="co-tri" className="shrink-0 text-xs text-muted-foreground">Trier par</Label>
          <Select value={triCourant.colonne} onValueChange={(c) => choisirTri(c as ColonneTri, triCourant.sens)}>
            <SelectTrigger id="co-tri" className="w-48 bg-card shadow-soft"><SelectValue /></SelectTrigger>
            <SelectContent>
              {COLONNES_TRI.map((c) => <SelectItem key={c} value={c}>{COLONNE_TRI_LABELS[c]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button type="button" variant="outline" size="icon"
            aria-label={triCourant.sens === "asc" ? "Ordre croissant : passer en décroissant" : "Ordre décroissant : passer en croissant"}
            onClick={() => choisirTri(triCourant.colonne, triCourant.sens === "asc" ? "desc" : "asc")}>
            {triCourant.sens === "asc" ? <ArrowUp className="h-4 w-4" aria-hidden="true" /> : <ArrowDown className="h-4 w-4" aria-hidden="true" />}
          </Button>
        </div>
        <div className="flex flex-wrap gap-2 2xl:ml-auto">
          <Button variant="outline" size="sm" className="gap-2" disabled={!!exporting} onClick={() => exporter("csv")}>
            {exporting === "csv" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
            Exporter en CSV
          </Button>
          <Button variant="outline" size="sm" className="gap-2" disabled={!!exporting} onClick={() => exporter("xlsx")}>
            {exporting === "xlsx" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />}
            Exporter en Excel
          </Button>
          <Button variant="outline" size="sm" className="gap-2" disabled={!!exporting} onClick={() => setPdfOuvert(true)}>
            <FileText className="h-4 w-4" aria-hidden="true" /> Exporter en PDF
          </Button>
        </div>
      </div>

      {data && pageValidable && (
        <div className="flex items-center gap-2 xl:hidden">
          <Checkbox id="co-page-mobile" checked={etatPage} onCheckedChange={(c) => cocherPage(c === true)} />
          <Label htmlFor="co-page-mobile" className="text-sm font-normal">Sélectionner les fiches soumises de cette page</Label>
        </div>
      )}

      {nbSelection > 0 && (
        <div role="region" aria-label="Validation en lot"
          className="sticky top-[7.75rem] z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/40 bg-card p-3 shadow-soft md:top-[4.75rem]">
          <p className="text-sm" aria-live="polite">
            <span className="font-medium">{nbSelection} fiche{nbSelection > 1 ? "s" : ""} sélectionnée{nbSelection > 1 ? "s" : ""}</span>
            {lotTropGrand && <span className="block text-destructive">{LOT_MAX} fiches au plus par validation : retirez-en {nbSelection - LOT_MAX}.</span>}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="sm" className="gap-2" disabled={lotEnCours} onClick={() => setSelection(new Set())}>
              <X className="h-4 w-4" aria-hidden="true" /> Désélectionner
            </Button>
            <Button size="sm" className="gap-2" disabled={lotEnCours || lotTropGrand} onClick={() => setConfirmLot(true)}>
              <CheckCheck className="h-4 w-4" aria-hidden="true" /> Valider la sélection
            </Button>
          </div>
        </div>
      )}

      {error ? (
        <ErrorState message={apiErrorMessage(error, "Liste des fiches indisponible")} onRetry={reload} />
      ) : !data ? (
        <LoadingState label="Chargement des fiches…" />
      ) : (
        <div aria-busy={loading}>
          {/* Sous 1280 px : cartes (deux colonnes sur tablette), le tableau n'y tient pas sans couper les noms */}
          <div className="xl:hidden">
            {rows.length === 0 ? vide : (
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
                {rows.map((p) => {
                  const validable = validableSansOuvrir(p.statut_fiche)
                  return (
                    <li key={p.id} className={cn("rounded-[18px] bg-card shadow-soft", selection.has(p.id) && "ring-2 ring-primary/60")}>
                      <div className="flex items-center gap-3 p-3">
                        {validable && (
                          <Checkbox checked={selection.has(p.id)} aria-label={`Sélectionner ${p.nom} ${p.prenoms}`}
                            className="size-5" onCheckedChange={(c) => setSelection((sel) => basculerFiche(sel, p.id, c === true))} />
                        )}
                        <button type="button" onClick={() => onOpen(p.id)}
                          className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary">
                          <CoPhoto url={p.photo_url} sexe={p.sexe} name={`${p.nom} ${p.prenoms}`} inList className="h-16 w-[51px]" />
                          <span className="min-w-0 flex-1 space-y-1">
                            <span className="block break-words font-medium"><span className="sr-only">Ouvrir la fiche : </span>{p.nom} {p.prenoms}</span>
                            <span className="block truncate text-sm text-muted-foreground">{p.commission} · {qualiteLabel(p.qualite)}</span>
                            <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                              <StatutBadge statut={p.statut_fiche} /> {typeLabel(p.type)}
                            </span>
                          </span>
                        </button>
                      </div>
                      {validable && (
                        <div className="flex justify-end border-t px-3 py-2">
                          <BoutonValider fiche={p} busy={validant.has(p.id)} disabled={lotEnCours} onValider={validerUne} />
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
          {/* Écran large : tableau, en-têtes conservés même sans résultat pour changer de filtre. Largeurs fixes
              (table-fixed) : les colonnes ne bougent plus d'une page, d'un tri ou d'un filtre à l'autre ; un texte
              long passe à la ligne dans sa colonne. Le nom garde au moins 14 rem : sous 1536 px la qualité passe sous la
              commission et le type sous le statut ; le téléphone n'apparaît que sur très grand écran. */}
          <div className="hidden overflow-x-auto rounded-[18px] bg-card p-3 shadow-soft xl:block">
            <Table className="min-w-[54rem] table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    {pageValidable && (
                      <Checkbox checked={etatPage} onCheckedChange={(c) => cocherPage(c === true)}
                        aria-label="Sélectionner les fiches soumises de cette page" />
                    )}
                  </TableHead>
                  <TableHead className="w-[4.5rem]"><span className="sr-only">Photo</span></TableHead>
                  <EnTeteColonne label="Nom et prénoms" colonne="nom" tri={tri} onTri={trierPar} />
                  <EnTeteColonne label="Commission" colonne="commission" tri={tri} onTri={trierPar}
                    className="w-[10.5rem]" />
                  <EnTeteColonne label="Qualité" colonne="qualite" tri={tri} onTri={trierPar}
                    className="hidden w-36 2xl:table-cell" />
                  <TableHead className="hidden w-36 min-[1800px]:table-cell">Téléphone</TableHead>
                  <EnTeteColonne label="Ancien / nouveau" colonne="type" tri={tri} onTri={trierPar}
                    className="hidden w-40 2xl:table-cell" />
                  <EnTeteColonne label="Statut" colonne="statut" tri={tri} onTri={trierPar}
                    className="w-[8.5rem]" />
                  <TableHead className="w-[12.5rem]"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={9}>{vide}</TableCell>
                  </TableRow>
                ) : rows.map((p) => (
                  <TableRow key={p.id} data-state={selection.has(p.id) ? "selected" : undefined}>
                    <TableCell>
                      {validableSansOuvrir(p.statut_fiche) && (
                        <Checkbox checked={selection.has(p.id)} aria-label={`Sélectionner ${p.nom} ${p.prenoms}`}
                          onCheckedChange={(c) => setSelection((sel) => basculerFiche(sel, p.id, c === true))} />
                      )}
                    </TableCell>
                    <TableCell><CoPhoto url={p.photo_url} sexe={p.sexe} name={`${p.nom} ${p.prenoms}`} inList /></TableCell>
                    <TableCell className="break-words font-medium">{p.nom} {p.prenoms}</TableCell>
                    <TableCell className="break-words">
                      {p.commission}
                      <span className="block text-xs text-muted-foreground 2xl:hidden">{qualiteLabel(p.qualite)}</span>
                    </TableCell>
                    <TableCell className="hidden break-words 2xl:table-cell">{qualiteLabel(p.qualite)}</TableCell>
                    <TableCell className="hidden break-words min-[1800px]:table-cell">{p.telephone ?? "—"}</TableCell>
                    <TableCell className="hidden 2xl:table-cell">{typeLabel(p.type)}</TableCell>
                    <TableCell>
                      <StatutBadge statut={p.statut_fiche} />
                      <span className="mt-1 block text-xs text-muted-foreground 2xl:hidden">{typeLabel(p.type)}</span>
                    </TableCell>
                    <TableCell className="px-2 text-right">
                      <div className="flex justify-end gap-2">
                        {validableSansOuvrir(p.statut_fiche) && (
                          <BoutonValider fiche={p} busy={validant.has(p.id)} disabled={lotEnCours} onValider={validerUne} />
                        )}
                        <Button variant="outline" size="sm" className="gap-2" onClick={() => onOpen(p.id)}>
                          <Eye className="h-4 w-4" aria-hidden="true" /> Voir<span className="sr-only"> la fiche de {p.nom} {p.prenoms}</span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
      {data && total > 0 && <Pager page={page} limit={PAGE_SIZE} total={total} onPageChange={setPage} disabled={loading} />}

      {/* Monté à l'ouverture : la commission proposée est celle du filtre courant */}
      {pdfOuvert && (
        <CoExportPdfDialog open onOpenChange={setPdfOuvert} commissions={commissionOptions.map(([c]) => c)}
          filtres={{ ...filtres, q: search.trim() }} edition={edition} />
      )}

      <ActionConfirm open={confirmLot} busy={lotEnCours} onCancel={() => setConfirmLot(false)} onConfirm={validerLot}
        title={`Valider ${nbSelection} fiche${nbSelection > 1 ? "s" : ""} ?`}
        confirmLabel="Valider la sélection"
        description={<>
          <p>Les fiches sélectionnées passeront au statut « Validée ».</p>
          <p>Une fiche qui a entre-temps changé de statut ou qui a un cas à vérifier ne sera pas validée : le bilan l&apos;indiquera.</p>
        </>} />
    </div>
  )
}
