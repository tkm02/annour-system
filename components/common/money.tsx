import { formatNombre, formatSigne } from "@/lib/format"
import { cn } from "@/lib/utils"

/**
 * Montant affiché (guide des écrans métier, § 3) : chiffres tabulaires, séparateur insécable, unité « FCFA » plus
 * petite, vrai signe moins. `signed` : « +25 000 » ; `tone="auto"` : vert si positif, rouge si négatif.
 */
export function Money({ value, signed = false, tone = "none", unit = true, className }: {
  value: number | null | undefined
  signed?: boolean
  tone?: "auto" | "none"
  unit?: boolean
  className?: string
}) {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 0
  const texte = signed ? formatSigne(n) : (n < 0 ? "−" : "") + formatNombre(Math.abs(n))
  return (
    <span
      className={cn(
        "whitespace-nowrap tabular-nums",
        tone === "auto" && n > 0 && "text-success-strong",
        tone === "auto" && n < 0 && "text-destructive-strong",
        className
      )}
    >
      {texte}
      {unit && <small className="ml-[0.3em] text-[0.62em] font-bold tracking-normal text-subtle-foreground">FCFA</small>}
    </span>
  )
}
