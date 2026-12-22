"use client"

import { Loader2 } from "lucide-react"
import type { ReactNode } from "react"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"

/** Confirmation d'une action : destructive par défaut (suppression), `tone="default"` pour une action ordinaire. */
export default function ConfirmDialog({
  open, title, description, confirmLabel = "Supprimer", cancelLabel = "Annuler", busy, onConfirm, onCancel, tone = "destructive",
  children, confirmDisabled,
}: {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
  tone?: "destructive" | "default"
  /** Champs à remplir avant de confirmer (ex. motif d'une suppression). */
  children?: ReactNode
  confirmDisabled?: boolean
}) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && !busy && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction onClick={(e) => { e.preventDefault(); onConfirm() }} disabled={busy || confirmDisabled} variant={tone}>
            {busy && <Loader2 className="h-4 w-4 animate-spin mr-2" />}{confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
