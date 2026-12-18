import type React from "react"
import { AlertTriangle, CheckCircle2, Info } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * Message pleine largeur (guide des écrans métier, § 9.3) : une seule icône à gauche, jamais d'icône au milieu du
 * texte (c'est ce qui cassait « Lecture des écarts »), une action facultative à droite.
 */
export function Note({ tone = "info", title, children, action, className }: {
  tone?: "info" | "warn" | "ok"
  title?: string
  children: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  const Icon = { info: Info, warn: AlertTriangle, ok: CheckCircle2 }[tone]
  return (
    <div
      role={tone === "warn" ? "status" : undefined}
      className={cn(
        "flex flex-col gap-3 rounded-xl px-4 py-3 text-[13px] leading-relaxed sm:flex-row sm:items-center",
        tone === "info" && "bg-tint text-muted-foreground",
        tone === "warn" && "bg-warning-soft text-warning-strong",
        tone === "ok" && "bg-success-soft text-success-strong",
        className
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
        <Icon className="mt-0.5 size-[18px] shrink-0 sm:mt-0" aria-hidden="true" />
        <p className="m-0 min-w-0 flex-1">
          {title && <b className={cn("font-semibold", tone === "info" && "text-foreground")}>{title} </b>}
          {children}
        </p>
      </div>
      {action && <div className="shrink-0 self-start sm:self-auto">{action}</div>}
    </div>
  )
}
