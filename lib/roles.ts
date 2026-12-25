// Rôles reconnus par l'API (doit rester aligné avec app/utils/auth.py côté backend).
// TAF lot 3 : super_admin = tous les droits, seul à gérer les accès ; admin = commission Administration
// (finances en lecture seule, santé conservée). manager = comité managérial (Manager Général et adjoint, 2026-12-24) :
// lecture des seuls indicateurs agrégés de l'édition courante (page /pilotage).
export const ROLES = ["super_admin", "admin", "scientifique", "finances", "sante", "manager"] as const

export type UserRole = (typeof ROLES)[number]

// Anciennes valeurs encore possibles en base ou en session → valeur canonique
const ROLE_ALIASES: Record<string, UserRole> = {
  administration: "admin",
  finance: "finances",
  scientific: "scientifique",
  "santé": "sante",
}

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: "Super administrateur",
  admin: "Administration",
  scientifique: "Scientifique",
  finances: "Finances",
  sante: "Santé",
  manager: "Comité managérial",
}

export function normalizeRole(role?: string | null): string {
  if (!role) return ""
  const value = role.trim().toLowerCase()
  return ROLE_ALIASES[value] ?? value
}

export function roleLabel(role?: string | null): string {
  return ROLE_LABELS[normalizeRole(role) as UserRole] ?? "Utilisateur"
}

/** Droits de la commission Administration : admin, et super_admin qui a tous les droits. */
export function isAdministration(role?: string | null): boolean {
  const value = normalizeRole(role)
  return value === "admin" || value === "super_admin"
}

/** Rôles attribuables depuis l'interface : super_admin s'attribue uniquement par script (scripts/create_admin.py). */
export const ROLES_ATTRIBUABLES = ROLES.filter((role) => role !== "super_admin")

/** Gestion des accès (comptes, génération en lot, liens, journal des connexions) : super_admin seul. */
export function canManageAccess(role?: string | null): boolean {
  return normalizeRole(role) === "super_admin"
}

/** Écritures du module Finances (entrées, sorties, rapports, décisions de paiement) : l'API refuse les autres (403). */
export function canWriteFinance(role?: string | null): boolean {
  const value = normalizeRole(role)
  return value === "finances" || value === "super_admin"
}

/** Compte Wave (solde, relevé, rapprochement, vérification d'une session) : finances et super_admin (API : 403 sinon). */
export const canViewWave = canWriteFinance

/** Remboursement d'un paiement Wave : super_admin seul (API : 403 sinon). */
export function canRefundWave(role?: string | null): boolean {
  return normalizeRole(role) === "super_admin"
}

/** Saisies du lot 7 (tests, conduite, séances et présences) : commission scientifique et super_admin (API : 403 sinon). */
export function canWriteEvaluations(role?: string | null): boolean {
  const value = normalizeRole(role)
  return value === "scientifique" || value === "super_admin"
}
