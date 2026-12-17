"use client"

import { ChevronLeft, ChevronRight } from "lucide-react"

import { pageCount, pagesAffichees, plageAffichee } from "@/lib/table"
import { cn } from "@/lib/utils"

interface PagerProps {
  page: number
  limit: number
  total: number
  onPageChange: (page: number) => void
  disabled?: boolean
  /** Nom des lignes : ["réservation", "réservations"] → « 1–20 sur 134 réservations » */
  noun?: [string, string]
  className?: string
}

const BOUTON =
  "inline-flex h-[34px] min-w-[34px] items-center justify-center gap-1.5 rounded-[10px] px-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:shadow-(--focus) focus-visible:outline-none disabled:pointer-events-none disabled:text-subtle-foreground/60"

/**
 * Pagination (guide des écrans métier, § 8.5) : « 1–20 sur 134 réservations » à gauche, numéros à droite
 * (« 1 2 3 … 7 » au-delà de 7 pages, page courante en bleu). Une seule page : seul le texte reste.
 */
export default function Pager({ page, limit, total, onPageChange, disabled, noun, className }: PagerProps) {
  const pages = pageCount(total, limit)
  return (
    <div className={cn("flex flex-col items-center justify-between gap-3 pt-4 sm:flex-row", className)}>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {plageAffichee(page, limit, total, noun?.[0], noun?.[1])}
      </p>
      {pages > 1 && (
        <nav aria-label="Pagination" className="flex items-center gap-1">
          <button type="button" className={BOUTON} onClick={() => onPageChange(page - 1)} disabled={disabled || page <= 1}>
            <ChevronLeft className="size-4" aria-hidden="true" /> <span className="max-sm:sr-only">Précédent</span>
          </button>
          {pagesAffichees(page, pages).map((n, i) =>
            n === "…" ? (
              <span key={`e${i}`} className="inline-flex min-w-6 justify-center text-sm text-muted-foreground" aria-hidden="true">…</span>
            ) : (
              <button
                key={n}
                type="button"
                aria-label={`Page ${n}`}
                aria-current={n === page ? "page" : undefined}
                onClick={() => onPageChange(n)}
                disabled={disabled}
                className={cn(BOUTON, "max-sm:hidden", n === page && "bg-accent text-accent-foreground max-sm:inline-flex")}
              >
                {n}
              </button>
            )
          )}
          <button type="button" className={BOUTON} onClick={() => onPageChange(page + 1)} disabled={disabled || page >= pages}>
            <span className="max-sm:sr-only">Suivant</span> <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </nav>
      )}
    </div>
  )
}
