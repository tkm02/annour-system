import type React from "react"

import { cn } from "@/lib/utils"

/**
 * En-tête de page : titre (h1 unique), description courte et actions à droite.
 * Convention : un seul bouton primaire, placé en dernier ; les actions secondaires en `outline`.
 */
export function PageHeader({ title, description, actions, className }: {
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("mb-[22px] flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between", className)}>
      <div className="min-w-0">
        {/* Titre sur le fond, 36 px en 800 (guide § 6) */}
        <h1 className="text-[28px] leading-[1.15] font-extrabold tracking-[-0.025em] text-heading sm:text-4xl sm:leading-[1.15]">{title}</h1>
        {description && <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {/* Actions de page : 40 px (décision 4 du 2026-12-17) ; tableaux et formulaires gardent 36 px */}
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2.5 [&_[data-slot=button][data-size=default]]:h-10 [&_[data-slot=button][data-size=default]]:px-4 [&_[data-slot=button][data-size=sm]]:h-10 [&_[data-slot=button][data-size=sm]]:px-4 [&_[data-slot=button][data-size=icon]]:size-10">
          {actions}
        </div>
      )}
    </div>
  )
}

/** Titre de section à l'intérieur d'une page (h2). */
export function SectionHeader({ title, description, actions, className }: {
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("mb-3 flex flex-wrap items-end justify-between gap-2", className)}>
      <div className="min-w-0">
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
