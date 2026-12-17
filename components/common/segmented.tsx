"use client"

import type React from "react"
import { cn } from "@/lib/utils"

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  icon?: React.ReactNode
}

/**
 * Choix exclusif (guide des écrans métier, § 4.3) : remplace une liste déroulante de 4 options ou moins
 * (ex. mode de paiement). Boutons radio natifs : flèches du clavier, lecture « 1 sur 4 » par les lecteurs d'écran.
 */
export function Segmented<T extends string>({ name, value, onChange, options, label, id, className }: {
  name: string
  value: T
  onChange: (value: T) => void
  options: SegmentedOption<T>[]
  /** Nom accessible du groupe */
  label: string
  id?: string
  className?: string
}) {
  return (
    <div id={id} role="radiogroup" aria-label={label} className={cn("flex gap-1 rounded-xl bg-tint p-1", className)}>
      {options.map((o) => (
        <label
          key={o.value}
          className={cn(
            "flex h-9 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[9px] px-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground has-[input:focus-visible]:shadow-(--focus) [&_svg]:size-4 [&_svg]:shrink-0",
            value === o.value && "bg-card text-primary shadow-soft hover:text-primary dark:bg-accent dark:text-accent-foreground"
          )}
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="sr-only"
          />
          {o.icon}
          <span className="truncate">{o.label}</span>
        </label>
      ))}
    </div>
  )
}
