"use client"

import type React from "react"
import { useState } from "react"
import { Loader2, type LucideIcon } from "lucide-react"

import AbandonConfirm from "@/components/common/abandon-confirm"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

/**
 * Fenêtre de saisie (guide des écrans métier, § 10) sur le Dialog Radix (focus piégé, Échap, retour du focus au
 * bouton d'ouverture : décision D2). Le titre dit l'action, le sous-titre sa conséquence ; pied teinté avec
 * « Touche Entrée pour enregistrer », Annuler et le bouton principal qui nomme l'action (aria-busy pendant l'envoi).
 * Entrée valide (formulaire natif), sauf dans une zone de texte. Fermer une saisie commencée demande confirmation.
 */
export function FormDialog({
  open, onOpenChange, icon: Icon, title, subtitle, children, submitLabel, onSubmit, submitting, dirty,
  submitDisabled, tone = "default", className,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  icon?: LucideIcon
  title: string
  subtitle?: React.ReactNode
  children: React.ReactNode
  submitLabel: string
  onSubmit: () => void
  submitting?: boolean
  /** Des champs sont remplis : la fermeture demande confirmation */
  dirty?: boolean
  submitDisabled?: boolean
  /** Ton du rond d'icône : bleu (entrée, information) ou rouge (sortie) */
  tone?: "default" | "danger" | "success"
  className?: string
}) {
  const [confirmer, setConfirmer] = useState(false)
  const demanderFermeture = (suivant: boolean) => {
    if (suivant) return onOpenChange(true)
    if (submitting) return
    if (dirty) setConfirmer(true)
    else onOpenChange(false)
  }

  return (
    <>
      <Dialog open={open} onOpenChange={demanderFermeture}>
        <DialogContent className={cn("gap-0 p-0 sm:max-w-[560px] sm:p-0", className)}>
          <form
            noValidate
            onSubmit={(e) => { e.preventDefault(); if (!submitting && !submitDisabled) onSubmit() }}
            className="flex min-h-0 flex-col"
          >
            <DialogHeader className="flex-row items-start gap-3.5 px-6 pt-[22px] pb-1.5">
              {Icon && (
                <span
                  className={cn(
                    "flex size-11 shrink-0 items-center justify-center rounded-full",
                    tone === "danger" ? "bg-destructive-soft text-destructive-strong" : tone === "success" ? "bg-success-soft text-success-strong" : "bg-accent text-accent-foreground"
                  )}
                  aria-hidden="true"
                >
                  <Icon className="size-5" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-[19px] font-extrabold text-heading">{title}</DialogTitle>
                {subtitle ? (
                  <DialogDescription className="mt-0.5 text-[13px]">{subtitle}</DialogDescription>
                ) : (
                  <DialogDescription className="sr-only">{title}</DialogDescription>
                )}
              </div>
            </DialogHeader>
            <div className="flex flex-col gap-4 px-6 pt-4 pb-2">{children}</div>
            <div className="mt-1.5 flex flex-col-reverse gap-2 bg-tint px-6 pt-4 pb-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="hidden text-xs text-muted-foreground sm:block">Touche Entrée pour enregistrer</p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button type="button" variant="ghost" onClick={() => demanderFermeture(false)} disabled={submitting}>
                  Annuler
                </Button>
                <Button type="submit" disabled={submitting || submitDisabled} aria-busy={submitting || undefined}>
                  {submitting && <Loader2 className="animate-spin" aria-hidden="true" />}
                  {submitLabel}
                </Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <AbandonConfirm
        open={confirmer}
        onAbandon={() => { setConfirmer(false); onOpenChange(false) }}
        onCancel={() => setConfirmer(false)}
      />
    </>
  )
}
