import type React from "react"
import type { LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

export type StatusTone = "neutral" | "info" | "warning" | "success" | "danger"

// Texte foncé sur fond teinté (≥ 6,3:1, ADR 0002), sans contour (guide des écrans métier, § 9.1) ; le libellé porte
// le sens, jamais la couleur seule. Un point de la couleur du texte précède le libellé.
const TONES: Record<StatusTone, string> = {
  neutral: "bg-tint-2 text-muted-foreground",
  info: "bg-accent text-accent-foreground",
  warning: "bg-warning-soft text-warning-strong",
  success: "bg-success-soft text-success-strong",
  danger: "bg-destructive-soft text-destructive-strong",
}

/**
 * Pastille de statut : ton sémantique + libellé. Par défaut un point ; `icon` pour une icône précise, `null` pour le
 * libellé seul.
 */
export function StatusBadge({ tone = "neutral", icon, children, className }: {
  tone?: StatusTone
  icon?: LucideIcon | null
  children: React.ReactNode
  className?: string
}) {
  const Icon = icon ?? null
  return (
    <span
      className={cn(
        "inline-flex h-[26px] items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold",
        TONES[tone],
        className
      )}
    >
      {Icon ? (
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : icon === undefined ? (
        <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
      ) : null}
      {children}
    </span>
  )
}
