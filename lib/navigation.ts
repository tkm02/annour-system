// Pages et menus par rôle (F-Q1). Source unique côté interface : le serveur reste seul juge des droits,
// cette matrice évite seulement d'afficher un lien ou une page que l'API refuserait (403).
import type { UserRole } from "./roles"

export type IconName =
  | "dashboard" | "users" | "badge" | "certificate" | "message" | "settings" | "finance" | "health"
  | "science" | "assign" | "file" | "wallet" | "trending-up" | "trending-down" | "report" | "teacher" | "visitor"
  | "stethoscope" | "pill" | "census" | "store" | "attendance" | "access"

export interface NavItem {
  name: string
  href: string
  icon: IconName
  /** Groupe d'affichage dans le menu (les entrées d'un même groupe sont contiguës) */
  section: string
}

const SUPER: UserRole = "super_admin"
const ADMIN: UserRole = "admin"
const SCI: UserRole = "scientifique"
const FIN: UserRole = "finances"
const SANTE: UserRole = "sante"
const MANAGER: UserRole = "manager"

// Préfixe de chemin → rôles autorisés (le préfixe le plus long l'emporte). Aligné sur les routes de l'API :
// super_admin partout ; gestion des accès réservée au super_admin (TAF lot 3) ; finances lisibles par l'administration
// (les écritures sont masquées par canWriteFinance et refusées par l'API).
export const ROUTE_ROLES: Array<[string, UserRole[]]> = [
  // Indicateurs agrégés de l'édition courante (GET /tableau-de-bord/indicateurs : manager et super_admin)
  ["/pilotage", [SUPER, MANAGER]],
  ["/dashboard", [SUPER, ADMIN, SCI]],
  ["/seminaristes/ajouter", [SUPER, ADMIN]],
  ["/seminaristes", [SUPER, ADMIN, SCI]],
  ["/badges", [SUPER, ADMIN]],
  ["/certificats", [SUPER, ADMIN]],
  ["/feedback", [SUPER, ADMIN]],
  ["/acces", [SUPER]],
  // Nom officiel, dates, signataire, téléphones de l'édition : écriture super_admin seul (API : 403 sinon)
  ["/parametres-edition", [SUPER]],
  ["/visiteurs", [SUPER, ADMIN]],
  ["/stands", [SUPER, ADMIN]],
  // Membres CO 2025 : édition passée, données de santé comprises → super_admin seul, comme l'API (2026-12-15)
  ["/membres-co", [SUPER]],
  ["/recensement-co", [SUPER, ADMIN]],
  ["/scientifique", [SUPER, ADMIN, SCI]],
  ["/attributions", [SUPER, ADMIN, SCI]],
  ["/presences", [SUPER, ADMIN, SCI]],
  ["/bulletins", [SUPER, ADMIN, SCI]],
  ["/formateurs", [SUPER, ADMIN, SCI]],
  ["/sante", [SUPER, ADMIN, SANTE]],
  // Compte Wave (solde, relevé, rapprochement) : API réservée aux finances et au super_admin (2026-12-14)
  ["/finance/wave", [SUPER, FIN]],
  ["/finance", [SUPER, ADMIN, FIN]],
]

const matches = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`)

/** Rôles autorisés pour une page protégée, ou null si la page n'est pas dans la matrice. */
export function allowedRolesFor(pathname: string): UserRole[] | null {
  let best: [string, UserRole[]] | null = null
  for (const entry of ROUTE_ROLES) {
    if (matches(pathname, entry[0]) && (!best || entry[0].length > best[0].length)) best = entry
  }
  return best ? best[1] : null
}

export function canAccess(role: string | null | undefined, pathname: string): boolean {
  const allowed = allowedRolesFor(pathname)
  if (!allowed) return true
  return !!role && (allowed as string[]).includes(role)
}

/** Page d'accueil après connexion, selon le rôle. */
export function homeFor(role: string | null | undefined): string {
  switch (role) {
    case FIN:
      return "/finance"
    case SANTE:
      return "/sante"
    case MANAGER:
      return "/pilotage"
    default:
      return "/dashboard"
  }
}

const NAV_ADMINISTRATION: NavItem[] = [
  { name: "Tableau de bord", href: "/dashboard", icon: "dashboard", section: "Pilotage" },
  { name: "Séminaristes", href: "/seminaristes", icon: "users", section: "Séminaristes" },
  { name: "Badges", href: "/badges", icon: "badge", section: "Séminaristes" },
  { name: "Certificats", href: "/certificats", icon: "certificate", section: "Séminaristes" },
  { name: "Recensement CO", href: "/recensement-co", icon: "census", section: "Comité d'organisation" },
  { name: "Visiteurs", href: "/visiteurs", icon: "visitor", section: "Accueil" },
  { name: "Stands", href: "/stands", icon: "store", section: "Accueil" },
  { name: "Avis", href: "/feedback", icon: "message", section: "Accueil" },
  { name: "Scientifique", href: "/scientifique", icon: "science", section: "Pédagogie" },
  { name: "Évaluations", href: "/attributions", icon: "assign", section: "Pédagogie" },
  { name: "Présences", href: "/presences", icon: "attendance", section: "Pédagogie" },
  { name: "Bulletins", href: "/bulletins", icon: "file", section: "Pédagogie" },
  { name: "Formateurs", href: "/formateurs", icon: "teacher", section: "Pédagogie" },
  // F-46 (2026-12-02) : toutes les pages Finances et Santé déjà autorisées à l'administration (ROUTE_ROLES) sont au menu
  { name: "Vue d'ensemble", href: "/finance", icon: "finance", section: "Finances" },
  { name: "Entrées", href: "/finance/entrees", icon: "trending-up", section: "Finances" },
  { name: "Sorties", href: "/finance/sorties", icon: "trending-down", section: "Finances" },
  { name: "Paiements", href: "/finance/paiements", icon: "wallet", section: "Finances" },
  { name: "Rapports", href: "/finance/rapports", icon: "report", section: "Finances" },
  { name: "Vue d'ensemble", href: "/sante", icon: "health", section: "Santé" },
  { name: "Séminaristes", href: "/sante/seminaristes", icon: "users", section: "Santé" },
  { name: "Consultations", href: "/sante/consultations", icon: "stethoscope", section: "Santé" },
  { name: "Médicaments", href: "/sante/traitements", icon: "pill", section: "Santé" },
]

const NAV_MEMBRES_CO_2025: NavItem =
  { name: "Membres CO 2025 (archives)", href: "/membres-co", icon: "users", section: "Comité d'organisation" }
const NAV_WAVE: NavItem = { name: "Compte Wave", href: "/finance/wave", icon: "wallet", section: "Finances" }

/** Insère des entrées après celle de `href` (garde les sections contiguës). */
const insererApres = (items: NavItem[], href: string, ajouts: NavItem[]) => {
  const index = items.findIndex((item) => item.href === href)
  return [...items.slice(0, index + 1), ...ajouts, ...items.slice(index + 1)]
}

export const NAVIGATION: Record<UserRole, NavItem[]> = {
  super_admin: [
    ...insererApres(insererApres(NAV_ADMINISTRATION, "/recensement-co", [NAV_MEMBRES_CO_2025]),
      "/finance/paiements", [NAV_WAVE]),
    { name: "Gérer les accès", href: "/acces", icon: "access", section: "Administration" },
    { name: "Paramètres de l'édition", href: "/parametres-edition", icon: "settings", section: "Administration" },
  ],
  admin: NAV_ADMINISTRATION,
  scientifique: [
    { name: "Tableau de bord", href: "/dashboard", icon: "dashboard", section: "Pilotage" },
    { name: "Séminaristes", href: "/seminaristes", icon: "users", section: "Séminaristes" },
    { name: "Scientifique", href: "/scientifique", icon: "science", section: "Pédagogie" },
    { name: "Évaluations", href: "/attributions", icon: "assign", section: "Pédagogie" },
    { name: "Présences", href: "/presences", icon: "attendance", section: "Pédagogie" },
    { name: "Bulletins", href: "/bulletins", icon: "file", section: "Pédagogie" },
    { name: "Formateurs", href: "/formateurs", icon: "teacher", section: "Pédagogie" },
  ],
  finances: [
    { name: "Tableau de bord", href: "/finance", icon: "finance", section: "Finances" },
    { name: "Entrées", href: "/finance/entrees", icon: "trending-up", section: "Finances" },
    { name: "Sorties", href: "/finance/sorties", icon: "trending-down", section: "Finances" },
    { name: "Paiements", href: "/finance/paiements", icon: "wallet", section: "Finances" },
    NAV_WAVE,
    { name: "Rapports", href: "/finance/rapports", icon: "report", section: "Finances" },
  ],
  sante: [
    { name: "Tableau de bord", href: "/sante", icon: "health", section: "Santé" },
    { name: "Séminaristes", href: "/sante/seminaristes", icon: "users", section: "Santé" },
    { name: "Consultations", href: "/sante/consultations", icon: "stethoscope", section: "Santé" },
    { name: "Médicaments", href: "/sante/traitements", icon: "pill", section: "Santé" },
  ],
  manager: [
    { name: "Indicateurs", href: "/pilotage", icon: "dashboard", section: "Pilotage" },
  ],
}

export function navigationFor(role: string | null | undefined): NavItem[] {
  return (role && NAVIGATION[role as UserRole]) || []
}
