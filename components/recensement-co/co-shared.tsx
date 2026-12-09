"use client"

import type React from "react"
import { AlertTriangle, CheckCircle2, Clock, XCircle, type LucideIcon } from "lucide-react"

import { StatusBadge, type StatusTone } from "@/components/common/status-badge"
import { ApiError } from "@/lib/api"
import { statutLabel } from "@/lib/recensement-co"

// Statuts : ton sémantique + icône + libellé (jamais la couleur seule), via le badge commun
const STATUT_STYLES: Record<string, { icon: LucideIcon; tone: StatusTone }> = {
  soumise: { icon: Clock, tone: "info" },
  a_verifier: { icon: AlertTriangle, tone: "warning" },
  validee: { icon: CheckCircle2, tone: "success" },
  rejetee: { icon: XCircle, tone: "danger" },
}

export function StatutBadge({ statut, className }: { statut: string | null | undefined; className?: string }) {
  const style = STATUT_STYLES[statut ?? ""] ?? STATUT_STYLES.soumise
  return (
    <StatusBadge tone={style.tone} icon={style.icon} className={className}>
      {statutLabel(statut)}
    </StatusBadge>
  )
}

/** Photo d'identité ou silhouette selon le sexe : composant commun du back-office. */
export { default as CoPhoto } from "@/components/common/person-photo"

/** Ligne « libellé : valeur » d'une fiche (liste de définitions). */
export function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,10rem)_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children ?? "—"}</dd>
    </div>
  )
}

/** Message d'erreur de l'API (texte français du serveur), avec la référence `request_id` si elle existe. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error) || !error.message) return fallback
  if (error instanceof ApiError && error.requestId && !error.message.includes(error.requestId)) {
    return `${error.message} (référence : ${error.requestId})`
  }
  return error.message
}
