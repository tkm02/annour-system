"use client"

import type React from "react"
import { useId, useState } from "react"
import { Search, SlidersHorizontal, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"

export interface ActiveFilter {
  /** Libellé lisible, ex. « Niveau : Secondaire » */
  label: string
  onRemove: () => void
}

/**
 * Barre de filtres d'une liste (guide des écrans métier, § 5) : une seule ligne (onglets de statut à gauche,
 * recherche et filtres à droite), application immédiate (aucun bouton « Filtrer »), puces des filtres actifs avec
 * « Tout effacer ». Le texte recherché n'est jamais placé dans l'URL (il peut contenir un nom, décision D1).
 * Toujours posée au-dessus de la carte du tableau (`filterBar` de DataTable), jamais dedans. `surface` : « fond » sur
 * le fond de page (champs blancs, par défaut), « carte » sur une surface blanche, ex. une fenêtre (champs teintés).
 * Sous 640 px, les filtres passent dans une feuille montante ouverte par le bouton « Filtres » (guide § 12).
 */
export function FilterBar({
  search, onSearchChange, searchLabel = "Rechercher", searchPlaceholder = "Rechercher…",
  filters, activeFilters = [], onReset, count, actions, tabs, surface = "fond", className,
}: {
  search?: string
  onSearchChange?: (value: string) => void
  searchLabel?: string
  searchPlaceholder?: string
  /** Contrôles de filtre (FilterSelect, Select…) */
  filters?: React.ReactNode
  activeFilters?: ActiveFilter[]
  onReset?: () => void
  /** Compteur, ex. « 24 sur 128 séminaristes » */
  count?: React.ReactNode
  actions?: React.ReactNode
  /** Onglets de statut (StatusTabs), à gauche de la ligne */
  tabs?: React.ReactNode
  surface?: "carte" | "fond"
  className?: string
}) {
  const searchId = useId()
  const hasActive = activeFilters.length > 0 || !!search?.trim()
  const surFond = surface === "fond"
  const [feuille, setFeuille] = useState(false)
  const boutonFiltres = filters ? (
    <Button type="button" variant={surFond ? "outline" : "tonal"} className="shrink-0 sm:hidden" onClick={() => setFeuille(true)}
      aria-haspopup="dialog" aria-label={`Filtres${activeFilters.length ? `, ${activeFilters.length} actif${activeFilters.length > 1 ? "s" : ""}` : ""}`}>
      <SlidersHorizontal aria-hidden="true" />
      Filtres{activeFilters.length > 0 && <span className="ml-0.5 inline-flex size-5 items-center justify-center rounded-full bg-primary text-[11px] text-primary-foreground" aria-hidden="true">{activeFilters.length}</span>}
    </Button>
  ) : null

  return (
    <div className={cn("mb-4 space-y-2.5", className)}>
      <div className={cn("flex flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:items-center", tabs && "lg:justify-between")}>
        {tabs && <div className="min-w-0 max-w-full">{tabs}</div>}
        <div className={cn("flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center", !tabs && "lg:flex-1")}>
          <div className={cn("flex gap-2 sm:contents", !onSearchChange && !boutonFiltres && "hidden")}>
          {onSearchChange && (
            <div className="relative w-full min-w-0 sm:w-[300px] sm:max-w-full">
              <label htmlFor={searchId} className="sr-only">{searchLabel}</label>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                id={searchId}
                type="search"
                value={search ?? ""}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                autoComplete="off"
                className={cn("pl-10", surFond && "bg-card shadow-soft")}
              />
            </div>
          )}
          {boutonFiltres}
          </div>
          {filters && (
            <div className={cn("hidden flex-wrap items-center gap-2 sm:flex", surFond && "[&_[data-slot=select-trigger]:not([data-filtre=actif])]:bg-card [&_[data-slot=select-trigger]]:shadow-soft")}>
              {filters}
            </div>
          )}
          {actions && <div className="flex flex-wrap items-center gap-2 lg:ml-auto">{actions}</div>}
        </div>
      </div>

      {filters && (
        <Sheet open={feuille} onOpenChange={setFeuille}>
          <SheetContent side="bottom" className="max-h-[85dvh] gap-0 rounded-t-[22px] sm:hidden">
            <SheetHeader>
              <SheetTitle>Filtres</SheetTitle>
              <SheetDescription>La liste se met à jour à chaque choix.</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col items-stretch gap-2.5 overflow-y-auto px-4 pb-4 [&_[data-slot=select-trigger]]:w-full">{filters}</div>
            <div className="flex gap-2 border-t border-border px-4 py-4">
              {hasActive && onReset && <Button type="button" variant="tonal" onClick={onReset}>Tout effacer</Button>}
              <Button type="button" className="flex-1" onClick={() => setFeuille(false)}>Voir les résultats</Button>
            </div>
          </SheetContent>
        </Sheet>
      )}

      {(hasActive || count) && (
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          {count && <span className="mr-1 text-muted-foreground" aria-live="polite">{count}</span>}
          {activeFilters.map((filter) => (
            <span
              key={filter.label}
              className="inline-flex h-7 items-center gap-1 rounded-full bg-accent pl-2.5 pr-1 text-xs font-semibold text-accent-foreground"
            >
              {filter.label}
              <button
                type="button"
                onClick={filter.onRemove}
                aria-label={`Retirer le filtre ${filter.label}`}
                className="inline-flex size-5 items-center justify-center rounded-full hover:bg-primary/10 focus-visible:shadow-(--focus) focus-visible:outline-none"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </span>
          ))}
          {hasActive && onReset && (
            <Button type="button" variant="link" size="sm" onClick={onReset} className="h-7 px-1.5 py-0 text-xs font-semibold">
              Tout effacer
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

export interface FilterOption {
  value: string
  label: string
}

/**
 * Filtre en pilule « Libellé Valeur ▾ » (guide § 5.1) : bleu quand il diffère de sa valeur par défaut.
 * Liste déroulante Radix (clavier, lecteurs d'écran) ; nom accessible « Filtrer par … ».
 */
export function FilterSelect({ label, value, onChange, options, defaultValue, className }: {
  label: string
  value: string
  onChange: (value: string) => void
  options: FilterOption[]
  /** Valeur « tous » ; le filtre est actif s'il en diffère */
  defaultValue: string
  className?: string
}) {
  const actif = value !== defaultValue
  const courant = options.find((o) => o.value === value)?.label ?? ""
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        aria-label={`Filtrer par ${label.toLowerCase()} : ${courant}`}
        data-filtre={actif ? "actif" : undefined}
        className={cn(
          "w-auto max-w-full gap-1.5 pr-3 font-normal",
          actif && "bg-accent text-accent-foreground hover:bg-accent-hover [&_svg]:text-accent-foreground",
          className
        )}
      >
        <span className={cn("shrink-0", actif ? "text-accent-foreground/80" : "text-muted-foreground")}>{label}</span>
        <span className="truncate font-semibold"><SelectValue /></span>
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}
