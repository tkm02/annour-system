// Statut de paiement d'une inscription (F-A1) : libellé et ton sémantique du badge (StatusBadge).
/** Mêmes valeurs que `StatusTone` de components/common/status-badge.tsx. */
export type PaymentStatusTone = "neutral" | "info" | "warning" | "success" | "danger"

export interface PaymentStatusInfo {
  label: string
  tone: PaymentStatusTone
}

export const PAYMENT_STATUS: Record<string, PaymentStatusInfo> = {
  en_attente: { label: "En attente", tone: "warning" },
  verifie: { label: "Vérifié", tone: "success" },
  rejete: { label: "Rejeté", tone: "danger" },
  erreur: { label: "Erreur de vérification", tone: "neutral" },
  completed: { label: "Vérifié (historique)", tone: "success" },
  rembourse: { label: "Remboursé", tone: "neutral" },
  // Impayée après 5 jours : place de dortoir libérée (2026-12-15)
  expiree: { label: "Expirée", tone: "neutral" },
  // Valeur renvoyée par GET /registrations/{m}/paiement pour les inscriptions historiques
  verifie_historique: { label: "Vérifié (historique)", tone: "success" },
  // Filtre de la liste des séminaristes : tous les statuts sauf vérifié (PAIEMENTS_NON_VERIFIES de lib/seminaristes.ts)
  non_verifies: { label: "Non vérifiés (à régulariser)", tone: "warning" },
}

export const PAYMENT_STATUS_FILTERS = ["en_attente", "verifie", "rejete", "erreur", "completed", "rembourse", "expiree"] as const

export function paymentStatusInfo(status: string | null | undefined): PaymentStatusInfo {
  if (!status) return { label: "Inconnu", tone: "neutral" }
  return PAYMENT_STATUS[status] ?? { label: status, tone: "neutral" }
}

export const isPaymentVerified = (status: string | null | undefined) =>
  status === "verifie" || status === "completed" || status === "verifie_historique"
