// Réservations de stand (lot 6) : règles d'affichage et de saisie du back-office, alignées sur l'API
// (Backend, app/models/stands_schemas.py). Logique pure, testée par tests/stands.test.mjs.
import type { StatusTone } from "../components/common/status-badge"

export type StatutStand = "en_attente" | "validee" | "refusee"

export const STATUTS_STAND: Record<StatutStand, { libelle: string; ton: StatusTone }> = {
  en_attente: { libelle: "En attente", ton: "warning" },
  validee: { libelle: "Validée", ton: "success" },
  refusee: { libelle: "Refusée", ton: "danger" },
}

export const BADGES_SUPPLEMENTAIRES_MAX = 20
const NUMERO = /^[A-Za-z0-9][A-Za-z0-9-]{0,9}$/

export type CodeOffre = "petit" | "grand"
export type Sexe = "M" | "F"

/** Offres (décisions du 2026-12-07) : libellés et nombre d'exposants inclus ; le prix vient de chaque réservation. */
export const OFFRES_STAND: Record<CodeOffre, { libelle: string; nbExposants: number }> = {
  petit: { libelle: "Petit stand", nbExposants: 1 },
  grand: { libelle: "Grand stand", nbExposants: 2 },
}

/** Une offre = un stand : un seul numéro attribué par réservation. */
export const NUMEROS_PAR_RESERVATION = 1

export const LIBELLES_SEXE: Record<Sexe, string> = { M: "Homme", F: "Femme" }

/** « Grand stand » ; « Offre non renseignée » pour une demande de test antérieure aux offres. */
export function libelleOffre(code: string | null | undefined): string {
  return code && code in OFFRES_STAND ? OFFRES_STAND[code as CodeOffre].libelle : "Offre non renseignée"
}

/** 25000 → « 25 000 FCFA » ; « — » si le prix est inconnu. */
export function formaterPrix(prix: number | null | undefined): string {
  return typeof prix === "number" && Number.isFinite(prix)
    ? `${String(Math.round(prix)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f")}\u00a0FCFA`
    : "—"
}

export interface ExposantStand {
  nom: string
  sexe: string | null
  titulaire: boolean
}

/** Exposants de l'offre : le titulaire, puis le second exposant du grand stand s'il est renseigné. */
export function exposantsDe(r: {
  nom_prenoms: string
  sexe?: string | null
  exposant2_nom_prenoms?: string | null
  exposant2_sexe?: string | null
}): ExposantStand[] {
  return [
    { nom: r.nom_prenoms, sexe: r.sexe ?? null, titulaire: true },
    ...(r.exposant2_nom_prenoms ? [{ nom: r.exposant2_nom_prenoms, sexe: r.exposant2_sexe ?? null, titulaire: false }] : []),
  ]
}

/** « Kone Awa (Femme) » */
export function libelleExposant(e: ExposantStand): string {
  return e.sexe && e.sexe in LIBELLES_SEXE ? `${e.nom} (${LIBELLES_SEXE[e.sexe as Sexe]})` : e.nom
}

/**
 * Numéros de stand saisis (séparés par des virgules, points-virgules ou espaces), en majuscules et sans doublon.
 * Erreur si aucun numéro, numéro invalide, doublon ou plus de `max` numéros.
 */
export function analyserNumerosStand(saisie: string, max: number): { numeros: string[]; erreur: string | null } {
  const morceaux = saisie.split(/[\s,;]+/).map((m) => m.trim()).filter(Boolean)
  if (morceaux.length === 0) return { numeros: [], erreur: "Indiquez au moins un numéro de stand." }
  const invalides = morceaux.filter((m) => !NUMERO.test(m))
  if (invalides.length) return { numeros: [], erreur: `Numéro invalide : ${invalides.join(", ")} (lettres, chiffres et tirets, 10 caractères au plus).` }
  const numeros = morceaux.map((m) => m.toUpperCase())
  if (new Set(numeros).size !== numeros.length) return { numeros: [], erreur: "Un même numéro est saisi deux fois." }
  if (numeros.length > max) return { numeros: [], erreur: `${max} stand${max > 1 ? "s" : ""} demandé${max > 1 ? "s" : ""} au plus.` }
  return { numeros, erreur: null }
}

/** Badges à imprimer : un par exposant de l'offre + badges supplémentaires (super_admin). */
export function badgesPrevus(r: Parameters<typeof exposantsDe>[0] & { badges_supplementaires: number }): number {
  return exposantsDe(r).length + Math.max(0, r.badges_supplementaires || 0)
}

/** Totaux d'une liste de réservations (en-tête de la page) ; montant des demandes validées, à encaisser. */
export function totauxStands(liste: ReadonlyArray<{ statut: StatutStand; stands_attribues: string[]; prix?: number | null }>) {
  const validees = liste.filter((r) => r.statut === "validee")
  return {
    demandes: liste.length,
    enAttente: liste.filter((r) => r.statut === "en_attente").length,
    validees: validees.length,
    standsAttribues: validees.reduce((n, r) => n + r.stands_attribues.length, 0),
    montantValide: validees.reduce((n, r) => n + (typeof r.prix === "number" ? r.prix : 0), 0),
  }
}
