import { Children, isValidElement } from "react"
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

/** Taille de la valeur : 28 px ; les montants (« 140 160 000 FCFA ») sont réduits pour tenir sur une ligne de tuile. */
function tailleValeur(value: React.ReactNode): string {
  const texte = isValidElement<{ children?: React.ReactNode }>(value) ? value.props.children : value
  if (typeof texte !== "string" || !texte.endsWith("FCFA")) return "text-[28px]"
  return texte.length > 12 ? "text-lg" : "text-[22px]"
}

/**
 * Indicateur clé, en tuile compacte (maquette « variante A », 2026-12-18) : ligne rond d'icône de 28 px + libellé
 * (2 lignes au plus en téléphone) + chevron, puis la valeur de 28 px avec son complément à côté (dessous s'il manque
 * de place).
 * - `href` : toute la tuile est un lien (chevron), par ex. vers la liste filtrée ;
 * - `action` : bouton étiré à l'intérieur de la tuile (jamais l'inverse) ;
 * - `evolution` : ligne « ↑ +12 % par rapport à l'édition 7.0 » (§ 7.3), règle de comparaison en infobulle.
 */
export function StatCard({ label, value, hint, evolution, icon: Icon, tone = "default", href, action, className }: {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  evolution?: LigneEvolution | null
  icon?: LucideIcon
  tone?: Tone
  href?: string
  action?: { label: string; onClick: () => void }
  className?: string
}) {
  const corps = (
    <>
      <div className="flex items-start gap-2">
        {Icon && (
          <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full", ICON_TONES[tone])} aria-hidden="true">
            <Icon className="size-[15px]" />
          </span>
        )}
        <p className="line-clamp-2 min-w-0 flex-1 pt-[5px] text-[13px] leading-[18px] font-semibold break-words text-muted-foreground">{label}</p>
        {href && <ChevronRight className="mt-[7px] size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <p className={cn("leading-[1.1] font-extrabold tracking-[-0.02em] whitespace-nowrap tabular-nums text-heading", tailleValeur(value))}>{value}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {evolution && (
        <p className="-mt-1 text-[11px] text-muted-foreground" title={evolution.infobulle}>
          <b className={cn("font-bold", { hausse: "text-success-strong", baisse: "text-destructive-strong", stable: "text-muted-foreground" }[evolution.sens])}>
            {evolution.valeur}
          </b>{" "}
          {evolution.reference}
        </p>
      )}
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="-mt-1 self-start text-xs font-semibold text-primary underline-offset-2 after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none"
        >
          {action.label}
        </button>
      )}
    </>
  )
  const classes = cn(
    "relative flex flex-col gap-2 rounded-[14px] bg-card px-4 py-3.5 shadow-soft transition-shadow",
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

/**
 * Colonnes selon le nombre de tuiles et la largeur RÉELLE du contenu (requête de conteneur, pas l'écran : la barre
 * latérale est déduite). 2 colonnes dès 340 px (téléphone), puis une rangée complète quand les libellés tiennent.
 */
function colonnes(nombre: number): string {
  if (nombre === 3) return "@min-[340px]:grid-cols-2 @min-[600px]:grid-cols-3"
  if (nombre === 6) return "@min-[340px]:grid-cols-2 @min-[600px]:grid-cols-3 @min-[1440px]:grid-cols-6"
  if (nombre >= 7) return "@min-[340px]:grid-cols-2 @min-[880px]:grid-cols-4 @min-[1560px]:grid-cols-7"
  return "@min-[340px]:grid-cols-2 @min-[880px]:grid-cols-4"
}

/** Grille d'indicateurs : colonnes déduites du nombre de tuiles (voir `colonnes`). */
export function StatGrid({ children, label, className }: { children: React.ReactNode; label?: string; className?: string }) {
  return (
    <div className="@container">
      <section aria-label={label} className={cn("grid grid-cols-1 gap-3", colonnes(Children.toArray(children).length), className)}>
        {children}
      </section>
    </div>
  )
}

/** Squelettes de tuiles pendant le chargement, sur la même grille. */
export function StatGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="@container">
      <div className={cn("grid grid-cols-1 gap-3", colonnes(count))} role="status" aria-label="Chargement des indicateurs">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="flex flex-col gap-2 rounded-[14px] bg-card px-4 py-3.5 shadow-soft">
            <div className="flex items-center gap-2">
              <Skeleton className="size-7 shrink-0 rounded-full" />
              <Skeleton className="h-3.5 w-24" />
            </div>
            <Skeleton className="h-7 w-16" />
          </div>
        ))}
      </div>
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
