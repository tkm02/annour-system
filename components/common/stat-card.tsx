import { isValidElement } from "react"
import type React from "react"
import Link from "next/link"
import { ChevronRight, type LucideIcon } from "lucide-react"

import { Skeleton } from "@/components/ui/skeleton"
import type { LigneEvolution } from "@/lib/evolution"
import { cn } from "@/lib/utils"

export type Tone = "default" | "brand" | "success" | "warning" | "danger" | "info"

// Pastille d'icône : fond teinté + couleur foncée du même ton (contraste ≥ 6:1, ADR 0002)
const ICON_TONES: Record<Tone, string> = {
  default: "bg-accent text-accent-foreground",
  brand: "bg-brand-soft text-brand-strong",
  success: "bg-success-soft text-success-strong",
  warning: "bg-warning-soft text-warning-strong",
  danger: "bg-destructive-soft text-destructive-strong",
  info: "bg-info-soft text-info-strong",
}

/** Taille de la valeur : 32 px (guide § 7) ; les montants (« 140 160 000 FCFA ») sont réduits pour tenir sur une ligne. */
function tailleValeur(value: React.ReactNode): string {
  const texte = isValidElement<{ children?: React.ReactNode }>(value) ? value.props.children : value
  if (typeof texte !== "string" || !texte.endsWith("FCFA")) return "text-[28px] md:text-[32px]"
  if (texte.length > 12) return "text-xl xl:text-lg 2xl:text-xl"
  return "text-2xl"
}

/**
 * Indicateur clé (guide § 7) : rond d'icône, libellé, valeur, complément facultatif.
 * - `href` : toute la carte est un lien (chevron en haut à droite), par ex. vers la liste filtrée ;
 * - `action` : bouton étiré à l'intérieur de la carte (jamais l'inverse) ;
 * - `evolution` : ligne « ↑ +12 % par rapport à l'édition 7.0 » (§ 7.3), règle de comparaison en infobulle ;
 * - `compact` : tuile dense des écrans métier (guide des écrans métier, § 7.1) : rond de 44 px, valeur de 26 px,
 *   libellé court, `hint` = ligne de contexte (« 3 stands validés »).
 */
export function StatCard({ label, value, hint, evolution, icon: Icon, tone = "default", href, action, compact, className }: {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  evolution?: LigneEvolution | null
  icon?: LucideIcon
  tone?: Tone
  href?: string
  action?: { label: string; onClick: () => void }
  compact?: boolean
  className?: string
}) {
  const corps = (
    <>
      {Icon && (
        <span className={cn("flex shrink-0 items-center justify-center rounded-full", compact ? "size-11" : "size-12", ICON_TONES[tone])} aria-hidden="true">
          <Icon className={compact ? "size-5" : "size-6"} />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <p className={cn(compact ? "truncate text-[13px] font-semibold text-muted-foreground" : "text-sm font-semibold text-foreground", href && "pr-5")}>{label}</p>
        <p className={cn("leading-[1.15] font-extrabold tracking-[-0.02em] tabular-nums text-heading", compact ? "text-[26px]" : cn("mt-1", tailleValeur(value)))}>{value}</p>
        {evolution && (
          <p className="mt-2 text-[11px] text-muted-foreground" title={evolution.infobulle}>
            <b className={cn("font-bold", { hausse: "text-success-strong", baisse: "text-destructive-strong", stable: "text-muted-foreground" }[evolution.sens])}>
              {evolution.valeur}
            </b>{" "}
            {evolution.reference}
          </p>
        )}
        {hint && <p className={cn("text-xs text-muted-foreground", compact ? "mt-0.5" : evolution ? "mt-1.5" : "mt-2.5")}>{hint}</p>}
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="mt-2 self-start text-xs font-semibold text-primary underline-offset-2 after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none"
          >
            {action.label}
          </button>
        )}
      </div>
      {href && <ChevronRight className="absolute top-[18px] right-[18px] size-4 text-muted-foreground" aria-hidden="true" />}
    </>
  )
  const classes = cn(
    "relative flex gap-3.5 rounded-[18px] bg-card px-5 shadow-soft transition-shadow",
    compact ? "items-center py-[18px]" : "pt-[18px] pb-4",
    (href || action) && "hover:shadow-[0_4px_16px_rgb(16_24_40/0.08)]",
    action && "has-[button:focus-visible]:shadow-(--focus)",
    className
  )
  if (href) {
    return (
      <Link
        href={href}
        aria-label={evolution && typeof value === "string" ? `${label} : ${value}, ${evolution.aria}` : undefined}
        className={cn(classes, "text-foreground no-underline focus-visible:shadow-(--focus) focus-visible:outline-none")}
      >
        {corps}
      </Link>
    )
  }
  return <div className={classes}>{corps}</div>
}

/** Grille d'indicateurs : 1 colonne en mobile, 2 en tablette, 4 au maximum sur ordinateur. */
export function StatGrid({ children, label, className }: { children: React.ReactNode; label?: string; className?: string }) {
  return (
    <section aria-label={label} className={cn("grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 md:gap-4", className)}>
      {children}
    </section>
  )
}

/** Squelettes de cartes pendant le chargement. */
export function StatGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 md:gap-4" role="status" aria-label="Chargement des indicateurs">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex gap-3.5 rounded-[18px] bg-card px-5 pt-[18px] pb-4 shadow-soft">
          <Skeleton className="size-12 shrink-0 rounded-full" />
          <div className="flex-1">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="mt-3 h-8 w-20" />
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * Carte de synthèse (guide des écrans métier, § 7.2) : une seule carte en grille, chaque cellule a ses marges ; la
 * dernière (teintée) compare en barres. Deux colonnes sous 1100 px, une seule sur téléphone.
 */
export function SummaryCard({ children, label, className }: { children: React.ReactNode; label?: string; className?: string }) {
  return (
    <section
      aria-label={label}
      className={cn(
        "grid grid-cols-1 overflow-hidden rounded-[18px] bg-card shadow-soft sm:grid-cols-2 min-[1100px]:grid-cols-[1fr_1fr_1fr_1.25fr] [&>*]:px-6 [&>*]:py-[22px]",
        className
      )}
    >
      {children}
    </section>
  )
}

/** Barre de proportion (pistes des synthèses et des listes par source). `ratio` borné à [0, 1]. */
export function RatioBar({ ratio, tone = "in", thick, label }: { ratio: number; tone?: "in" | "out"; thick?: boolean; label?: string }) {
  const r = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0
  return (
    <div
      className={cn("overflow-hidden rounded-full bg-tint-2", thick ? "h-2.5" : "h-2")}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <i className={cn("block h-full rounded-full", tone === "out" ? "bg-bar-out" : "bg-primary")} style={{ width: `${r * 100}%` }} />
    </div>
  )
}
