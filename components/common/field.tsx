"use client"

import type React from "react"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

/**
 * Champ de formulaire (guide des écrans métier, § 4.2) : libellé relié (`htmlFor`), mention « facultatif »,
 * étiquettes « où c'est utilisé », aide et erreur reliées par aria-describedby (aria-invalid en erreur).
 * `span` : le champ occupe toute la largeur d'une grille à deux colonnes (`FormGrid`).
 */
export default function Field({ id, label, error, children, hint, optional, usedOn, span, className }: {
  id: string
  label: string
  error?: string
  hint?: React.ReactNode
  /** Ajoute « · facultatif » au libellé */
  optional?: boolean
  /** Documents ou écrans qui reprennent la valeur (Diplômes, Reçus, Site…) */
  usedOn?: string[]
  span?: boolean
  className?: string
  children: (props: { id: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) => React.ReactNode
}) {
  const hasHint = !!hint || !!usedOn?.length
  const describedBy = [error ? `${id}-error` : null, hasHint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", span && "sm:col-span-2", className)}>
      <Label htmlFor={id} className="text-[13px] font-semibold leading-snug">
        {label}
        {optional && <span className="font-medium text-muted-foreground"> · facultatif</span>}
      </Label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy })}
      {error && <p id={`${id}-error`} role="alert" className="text-xs font-medium text-destructive-strong">{error}</p>}
      {hasHint && (
        <p id={`${id}-hint`} className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {usedOn?.map((u) => (
            <span key={u} className="inline-flex h-5 items-center rounded-md bg-accent px-1.5 text-[11px] font-semibold text-accent-foreground">
              {u}
            </span>
          ))}
          {hint}
        </p>
      )}
    </div>
  )
}

/** Grille de formulaire : deux colonnes au-delà de 640 px, une seule en dessous (guide § 4.1). */
export function FormGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-1 gap-x-[18px] gap-y-4 sm:grid-cols-2", className)}>{children}</div>
}
