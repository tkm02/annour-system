"use client"

import type React from "react"
import { useState } from "react"
import { MoreHorizontal, type LucideIcon } from "lucide-react"

import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { referenceCourte } from "@/lib/reference"
import { cn } from "@/lib/utils"

/** Cellule à deux lignes (guide des écrans métier, § 8.2) : texte principal en gras, précision en dessous. */
export function Cell2({ title, subtitle, mono, nowrap = true, className }: {
  title: React.ReactNode
  subtitle?: React.ReactNode
  /** Précision en police à chasse fixe (matricule) */
  mono?: boolean
  nowrap?: boolean
  className?: string
}) {
  return (
    <span className={cn("block min-w-0", className)}>
      <b className={cn("block font-semibold text-foreground", nowrap && "whitespace-nowrap")}>{title}</b>
      {subtitle && (
        <span className={cn("block text-[12.5px] text-muted-foreground", nowrap && "whitespace-nowrap", mono && "font-mono text-xs")}>
          {subtitle}
        </span>
      )}
    </span>
  )
}

/**
 * Référence courte copiable (guide § 8.3) : « #JNZ4WM » à l'écran, référence complète en infobulle et copiée au
 * clic (« Copiée » pendant 1,2 s). Un échec de copie (navigateur sans presse-papiers) ne bloque rien.
 */
export function RefCode({ value, className }: { value: string; className?: string }) {
  const [copiee, setCopiee] = useState(false)
  return (
    <button
      type="button"
      title={value}
      aria-label={`Copier la référence ${value}`}
      onClick={async (e) => {
        e.stopPropagation()
        try {
          await navigator.clipboard.writeText(value)
          setCopiee(true)
          setTimeout(() => setCopiee(false), 1200)
        } catch { /* presse-papiers indisponible : la référence reste lisible dans l'infobulle */ }
      }}
      className={cn(
        "inline-flex cursor-copy items-center whitespace-nowrap rounded-lg bg-tint px-2 py-1 font-mono text-[11.5px] text-muted-foreground transition-colors hover:bg-tint-2 hover:text-foreground focus-visible:shadow-(--focus) focus-visible:outline-none",
        className
      )}
    >
      <span aria-live="polite">{copiee ? "Copiée" : referenceCourte(value)}</span>
    </button>
  )
}

export interface RowAction {
  label: string
  onSelect: () => void
  icon?: LucideIcon
  disabled?: boolean
  /** Action destructive : isolée en fin de menu, en rouge */
  destructive?: boolean
  hidden?: boolean
}

/** Menu « ⋯ » des actions d'une ligne (guide § 8.4) : les actions destructives sont séparées des autres. */
export function RowMenu({ label, actions }: { label: string; actions: RowAction[] }) {
  const visibles = actions.filter((a) => !a.hidden)
  if (visibles.length === 0) return null
  const normales = visibles.filter((a) => !a.destructive)
  const destructives = visibles.filter((a) => a.destructive)
  const item = (a: RowAction) => (
    <DropdownMenuItem key={a.label} disabled={a.disabled} variant={a.destructive ? "destructive" : "default"} onSelect={a.onSelect}>
      {a.icon && <a.icon aria-hidden="true" />}
      {a.label}
    </DropdownMenuItem>
  )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Actions : ${label}`}
        onClick={(e) => e.stopPropagation()}
        className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:shadow-(--focus) focus-visible:outline-none data-[state=open]:bg-accent data-[state=open]:text-accent-foreground"
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        {normales.map(item)}
        {normales.length > 0 && destructives.length > 0 && <DropdownMenuSeparator className="my-1.5" />}
        {destructives.map(item)}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Étiquette (guide § 9.2) : neutre, en attente (pointillés ambre), faite (vert), manquante (grisée). */
export function Tag({ tone = "neutral", children, className, ...props }: {
  tone?: "neutral" | "pending" | "done" | "missing"
  children: React.ReactNode
  className?: string
} & Omit<React.HTMLAttributes<HTMLSpanElement>, "className" | "children">) {
  return (
    <span
      {...props}
      className={cn(
        "inline-flex h-6 items-center whitespace-nowrap rounded-lg px-2 text-xs font-semibold",
        tone === "neutral" && "bg-tint text-muted-foreground",
        tone === "pending" && "border-[1.5px] border-dashed border-warning-strong/45 text-warning-strong",
        tone === "done" && "bg-success-soft text-success-strong",
        tone === "missing" && "bg-tint text-subtle-foreground",
        className
      )}
    >
      {children}
    </span>
  )
}
