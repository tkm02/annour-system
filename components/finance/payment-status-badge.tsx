import { StatusBadge } from "@/components/common/status-badge"
import { paymentStatusInfo } from "@/lib/payment-status"

/** Statut de paiement d'une inscription : ton sémantique + icône + libellé (le sens ne repose pas sur la couleur). */
export default function PaymentStatusBadge({ status, className }: { status: string | null | undefined; className?: string }) {
  const info = paymentStatusInfo(status)
  return (
    <StatusBadge tone={info.tone} className={className}>
      {info.label}
    </StatusBadge>
  )
}
