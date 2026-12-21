"use client"

import type React from "react"
import { useId, useMemo, useState } from "react"
import { ArrowDown, ArrowUp, X } from "lucide-react"

import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ErrorState, ListSkeleton } from "@/components/common/states"
import Pager from "@/components/common/pager"
import { formatNombre } from "@/lib/format"
import { clampPage, paginate, sortRows, type SortDirection, type SortValue } from "@/lib/table"
import { cn } from "@/lib/utils"

type Breakpoint = "sm" | "md" | "lg" | "xl"

// Classes statiques (détectées par Tailwind) : colonne masquée sous un point de rupture
const HIDE_BELOW: Record<Breakpoint, string> = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
  xl: "hidden xl:table-cell",
}

export interface Column<T> {
  id: string
  header: React.ReactNode
  cell: (row: T) => React.ReactNode
  /** Rend la colonne triable */
  sortValue?: (row: T) => SortValue
  align?: "left" | "right" | "center"
  /** Masque la colonne sous ce point de rupture (vue tableau) */
  hideBelow?: Breakpoint
  className?: string
  headerClassName?: string
}

export interface DataTableProps<T> {
  columns: Column<T>[]
  rows: readonly T[]
  getRowKey: (row: T) => string
  /** Légende du tableau, lue par les lecteurs d'écran */
  caption: string
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  /** Contenu affiché si la liste est vide (EmptyState) */
  empty?: React.ReactNode
  /** Vue en cartes sous 768 px ; sans elle, le tableau défile horizontalement */
  renderCard?: (row: T) => React.ReactNode
  /** Pagination côté client ; omettre si le serveur pagine déjà */
  pageSize?: number
  pageSizeOptions?: number[]
  initialSort?: { id: string; direction: SortDirection }
  /** Sélection de lignes (actions groupées) */
  selection?: { selected: ReadonlySet<string>; onChange: (next: Set<string>) => void; label: (row: T) => string }
  /** Actions de la barre de sélection (collée en bas), affichée dès qu'une ligne est cochée */
  bulkActions?: (selectedKeys: string[]) => React.ReactNode
  /**
   * Barre de filtres (FilterBar) posée sur le fond de page, au-dessus de la carte du tableau : même disposition sur
   * toutes les listes. Elle reste affichée pendant le chargement, en erreur et quand la liste est vide.
   */
  filterBar?: React.ReactNode
  /** Titre ou synthèse posés dans la carte du tableau, qui reste affichée quand la liste est vide */
  toolbar?: React.ReactNode
  /** Pied de la carte (pagination côté serveur), affiché sous le tableau quand il y a des lignes */
  footer?: React.ReactNode
  /** id du tableau (cible des onglets de statut, aria-controls) */
  id?: string
  /** Nom des lignes pour la pagination : ["réservation", "réservations"] */
  noun?: [string, string]
  /** Tri contrôlé (ex. gardé dans l'adresse) ; sinon interne */
  sort?: { id: string; direction: SortDirection } | null
  onSortChange?: (sort: { id: string; direction: SortDirection } | null) => void
  /** Page contrôlée (ex. gardée dans l'adresse) ; sinon interne */
  page?: number
  onPageChange?: (page: number) => void
  className?: string
}

// Boutons posés sur la barre de sélection sombre : principal blanc, secondaire translucide (guide § 8.4)
const BOUTONS_INVERSES = [
  "[&_[data-variant=default]]:bg-white [&_[data-variant=default]]:text-heading [&_[data-variant=default]]:hover:bg-white/90",
  "[&_[data-variant=outline]]:bg-white/15 [&_[data-variant=outline]]:text-white [&_[data-variant=outline]]:shadow-none [&_[data-variant=outline]]:hover:bg-white/25",
  "dark:[&_[data-variant=default]]:bg-[#0b1621] dark:[&_[data-variant=default]]:text-white",
  "dark:[&_[data-variant=outline]]:bg-black/10 dark:[&_[data-variant=outline]]:text-[#0b1621]",
].join(" ")

const alignClass = (align?: "left" | "right" | "center") =>
  align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left"

export function DataTable<T>({
  columns, rows, getRowKey, caption, loading, error, onRetry, empty, renderCard,
  pageSize, pageSizeOptions = [10, 25, 50, 100], initialSort, selection, bulkActions, filterBar, toolbar, footer, id, noun,
  sort: sortControle, onSortChange, page: pageControlee, onPageChange, className,
}: DataTableProps<T>) {
  const [sortInterne, setSortInterne] = useState<{ id: string; direction: SortDirection } | null>(initialSort ?? null)
  const [pageInterne, setPageInterne] = useState(1)
  const sort = sortControle !== undefined ? sortControle : sortInterne
  const page = pageControlee ?? pageInterne
  const setPage = (n: number) => (onPageChange ? onPageChange(n) : setPageInterne(n))
  const [size, setSize] = useState(pageSize ?? 0)
  const pageSizeId = useId()

  const sorted = useMemo(() => {
    if (!sort) return [...rows]
    const column = columns.find((c) => c.id === sort.id)
    return column?.sortValue ? sortRows(rows, column.sortValue, sort.direction) : [...rows]
  }, [rows, columns, sort])

  const currentPage = size ? clampPage(page, sorted.length, size) : 1
  const visible = size ? paginate(sorted, currentPage, size) : sorted
  const visibleKeys = visible.map(getRowKey)
  const selectedCount = selection?.selected.size ?? 0
  const allVisibleSelected = !!selection && visibleKeys.length > 0 && visibleKeys.every((k) => selection.selected.has(k))
  const someVisibleSelected = !!selection && visibleKeys.some((k) => selection.selected.has(k))

  const toggleSort = (colonne: string) => {
    const suivant: typeof sort =
      sort?.id !== colonne ? { id: colonne, direction: "asc" } : sort.direction === "asc" ? { id: colonne, direction: "desc" } : null
    if (onSortChange) onSortChange(suivant)
    else setSortInterne(suivant)
    setPage(1)
  }

  const toggleRow = (key: string, checked: boolean) => {
    if (!selection) return
    const next = new Set(selection.selected)
    if (checked) next.add(key)
    else next.delete(key)
    selection.onChange(next)
  }

  const toggleAllVisible = (checked: boolean) => {
    if (!selection) return
    const next = new Set(selection.selected)
    for (const key of visibleKeys) {
      if (checked) next.add(key)
      else next.delete(key)
    }
    selection.onChange(next)
  }

  // Sans `toolbar` : l'état seul. Avec : dans la carte, sous le titre. Les filtres restent toujours hors de la carte.
  const carte = (contenu: React.ReactNode) => (
    <>
      {filterBar}
      {toolbar ? (
        <section className={cn("rounded-[18px] bg-card p-3 shadow-soft sm:p-5", className)}>
          {toolbar}
          {contenu}
        </section>
      ) : contenu}
    </>
  )
  if (error) return carte(<ErrorState message={error} onRetry={onRetry} />)
  if (loading) return carte(toolbar ? <ListSkeleton /> : <div className="rounded-[18px] bg-card shadow-soft px-4 py-1"><ListSkeleton /></div>)
  if (rows.length === 0) return carte(empty)

  const toutesLesCles = sorted.map(getRowKey)
  const tousSelectionnes = !!selection && toutesLesCles.length > 0 && toutesLesCles.every((k) => selection.selected.has(k))

  const corps = (
    <div className={cn("space-y-3", !toolbar && className)}>

      {/* Vue cartes (mobile) */}
      {renderCard && (
        <ul role="list" className="space-y-2 md:hidden" aria-label={caption}>
          {visible.map((row) => (
            <li key={getRowKey(row)}>{renderCard(row)}</li>
          ))}
        </ul>
      )}

      {/* Vue tableau */}
      <div className={cn("relative overflow-x-auto", !toolbar && "rounded-[18px] bg-card p-2 shadow-soft sm:p-3", renderCard && "hidden md:block")}>
        <table id={id} className="w-full border-separate border-spacing-0 caption-bottom text-[13.5px]">
          <caption className="sr-only">{caption}</caption>
          {/* En-tête teinté aux coins arrondis, sans trait (guide § 8.2) */}
          <thead className="[&_th]:bg-tint [&_th:first-child]:rounded-l-[10px] [&_th:last-child]:rounded-r-[10px]">
            <tr>
              {selection && (
                <th scope="col" className="w-10 px-3 py-2.5">
                  <Checkbox
                    checked={allVisibleSelected ? true : someVisibleSelected ? "indeterminate" : false}
                    onCheckedChange={(v) => toggleAllVisible(v === true)}
                    aria-label="Sélectionner toutes les lignes affichées"
                  />
                </th>
              )}
              {columns.map((column) => {
                const active = sort?.id === column.id
                const ariaSort = active ? (sort.direction === "asc" ? "ascending" : "descending") : column.sortValue ? "none" : undefined
                return (
                  <th
                    key={column.id}
                    scope="col"
                    aria-sort={ariaSort}
                    className={cn(
                      "h-10 whitespace-nowrap px-3 text-xs font-semibold text-muted-foreground",
                      active && "text-foreground",
                      alignClass(column.align),
                      column.hideBelow && HIDE_BELOW[column.hideBelow],
                      column.headerClassName
                    )}
                  >
                    {column.sortValue ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(column.id)}
                        // Icône de tri visible seulement sur la colonne triée et au survol ou au focus (guide § 8.2)
                        className={cn(
                          "group/tri -mx-1 inline-flex min-h-6 items-center gap-1 rounded px-1 py-0.5 hover:text-foreground focus-visible:shadow-(--focus) focus-visible:outline-none",
                          active && "text-foreground"
                        )}
                      >
                        {column.header}
                        {active && sort.direction === "desc" ? (
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ArrowUp
                            className={cn("h-3.5 w-3.5 transition-opacity", !active && "opacity-0 group-hover/tri:opacity-100 group-focus-visible/tri:opacity-100")}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const key = getRowKey(row)
              const isSelected = !!selection?.selected.has(key)
              return (
                <tr
                  key={key}
                  data-state={isSelected ? "selected" : undefined}
                  aria-selected={selection ? isSelected : undefined}
                  className="transition-colors hover:[&>td]:bg-accent/45 data-[state=selected]:[&>td]:bg-accent/60 [&:last-child>td]:border-b-0"
                >
                  {selection && (
                    <td className="w-10 border-b border-shell px-3 py-3">
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={(v) => toggleRow(key, v === true)}
                        aria-label={`Sélectionner ${selection.label(row)}`}
                      />
                    </td>
                  )}
                  {columns.map((column) => (
                    <td
                      key={column.id}
                      className={cn(
                        "border-b border-shell px-3 py-3 align-middle",
                        alignClass(column.align),
                        column.align === "right" && "tabular-nums",
                        column.hideBelow && HIDE_BELOW[column.hideBelow],
                        column.className
                      )}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {size > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-2 pt-4 text-sm text-muted-foreground">
            <label htmlFor={pageSizeId}>Lignes par page</label>
            <Select value={String(size)} onValueChange={(v) => { setSize(Number(v)); setPage(1) }}>
              <SelectTrigger id={pageSizeId} className="h-8 w-20">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pageSizeOptions.map((n) => (
                  <SelectItem key={n} value={String(n)}>{n}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:flex-1">
            <Pager page={currentPage} limit={size} total={sorted.length} onPageChange={setPage} noun={noun} />
          </div>
        </div>
      )}

      {footer}

      {/* Barre de sélection collée en bas de la carte (guide § 8.4) : nombre, « tous les résultats », actions */}
      {selection && bulkActions && selectedCount > 0 && (
        <div
          role="region"
          aria-label="Actions sur la sélection"
          className={`sticky bottom-4 z-[5] flex flex-wrap items-center gap-2 rounded-[14px] bg-heading py-2.5 pl-4 pr-3 text-sm text-white shadow-float dark:bg-[#e6ebf0] dark:text-[#0b1621] [&_[data-slot=button]]:h-8 ${BOUTONS_INVERSES}`}
        >
          <b className="font-semibold" aria-live="polite">
            {formatNombre(selectedCount)} sélectionné{selectedCount > 1 ? "s" : ""}
            {tousSelectionnes && sorted.length > visible.length ? " (tous les résultats)" : ""}
          </b>
          {!tousSelectionnes && sorted.length > selectedCount && (
            <button
              type="button"
              onClick={() => selection.onChange(new Set([...selection.selected, ...toutesLesCles]))}
              className="rounded-md px-1.5 text-sm font-semibold underline underline-offset-2 opacity-90 hover:opacity-100 focus-visible:shadow-(--focus) focus-visible:outline-none"
            >
              Sélectionner les {formatNombre(sorted.length)} résultats
            </button>
          )}
          <button
            type="button"
            onClick={() => selection.onChange(new Set())}
            className="inline-flex items-center gap-1 rounded-md px-1.5 text-sm opacity-80 hover:opacity-100 focus-visible:shadow-(--focus) focus-visible:outline-none"
          >
            <X className="size-3.5" aria-hidden="true" /> Désélectionner
          </button>
          <div className="ml-auto flex flex-wrap gap-2">{bulkActions([...selection.selected])}</div>
        </div>
      )}
    </div>
  )

  return carte(corps)
}
