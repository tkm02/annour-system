"use client"

import { useRef } from "react"

import { formatNombre } from "@/lib/format"
import { cn } from "@/lib/utils"

export interface StatusTab {
  value: string
  label: string
  count: number
}

/**
 * Onglets de statut avec compteurs (guide des écrans métier, § 6) : remplacent les cartes de comptage, le comptage
 * et le filtre ne font qu'un. Les compteurs tiennent compte des autres filtres, pas du statut ; un onglet à 0 reste
 * affiché. Clavier : flèches ← →, Début, Fin (role="tablist", aria-selected). Ils filtrent la liste qui suit, sans
 * panneau propre : `controls` relie les onglets à cette liste.
 */
export function StatusTabs({ tabs, value, onChange, label, controls, className }: {
  tabs: StatusTab[]
  value: string
  onChange: (value: string) => void
  /** Nom accessible du groupe, ex. « Statut des réservations » */
  label: string
  /** id de l'élément filtré (tableau) */
  controls?: string
  className?: string
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const index = Math.max(0, tabs.findIndex((t) => t.value === value))

  const aller = (i: number) => {
    const n = (i + tabs.length) % tabs.length
    onChange(tabs[n].value)
    refs.current[n]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn("flex w-max max-w-full gap-1 overflow-x-auto rounded-[14px] bg-tint p-1", className)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") { e.preventDefault(); aller(index + 1) }
        else if (e.key === "ArrowLeft") { e.preventDefault(); aller(index - 1) }
        else if (e.key === "Home") { e.preventDefault(); aller(0) }
        else if (e.key === "End") { e.preventDefault(); aller(tabs.length - 1) }
      }}
    >
      {tabs.map((t, i) => {
        const actif = i === index
        return (
          <button
            key={t.value}
            ref={(el) => { refs.current[i] = el }}
            type="button"
            role="tab"
            aria-selected={actif}
            aria-controls={controls}
            tabIndex={actif ? 0 : -1}
            onClick={() => onChange(t.value)}
            className={cn(
              "flex h-[34px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[10px] px-3.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:shadow-(--focus) focus-visible:outline-none",
              actif && "bg-card text-foreground shadow-soft dark:bg-accent"
            )}
          >
            {t.label}
            <span
              className={cn(
                "inline-flex h-5 min-w-[22px] items-center justify-center rounded-full bg-tint-2 px-1.5 text-[11.5px] tabular-nums",
                actif && "bg-accent text-accent-foreground dark:bg-primary dark:text-primary-foreground"
              )}
            >
              {formatNombre(t.count)}
            </span>
          </button>
        )
      })}
    </div>
  )
}
