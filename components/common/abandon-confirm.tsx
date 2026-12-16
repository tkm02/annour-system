"use client"

import ConfirmDialog from "@/components/common/confirm-dialog"

/** Fermeture d'une fenêtre dont la saisie n'est pas enregistrée (Échap, croix, clic à l'extérieur, Annuler). */
export default function AbandonConfirm({ open, onAbandon, onCancel }: {
  open: boolean
  onAbandon: () => void
  onCancel: () => void
}) {
  return (
    <ConfirmDialog
      open={open}
      title="Abandonner les modifications ?"
      description="Ce que vous avez saisi n'est pas enregistré et sera perdu."
      confirmLabel="Abandonner"
      cancelLabel="Continuer la saisie"
      onConfirm={onAbandon}
      onCancel={onCancel}
    />
  )
}
