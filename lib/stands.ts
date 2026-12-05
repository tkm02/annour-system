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

/** Badges à imprimer pour une réservation : titulaire + accompagnants + badges supplémentaires. */
export function badgesPrevus(r: { nb_accompagnants: number; badges_supplementaires: number }): number {
  return 1 + Math.max(0, r.nb_accompagnants || 0) + Math.max(0, r.badges_supplementaires || 0)
}

/** Totaux d'une liste de réservations (en-tête de la page). */
export function totauxStands(liste: ReadonlyArray<{ statut: StatutStand; nb_stands: number; stands_attribues: string[] }>) {
  return {
    demandes: liste.length,
    enAttente: liste.filter((r) => r.statut === "en_attente").length,
    validees: liste.filter((r) => r.statut === "validee").length,
    standsDemandes: liste.filter((r) => r.statut !== "refusee").reduce((n, r) => n + r.nb_stands, 0),
    standsAttribues: liste.filter((r) => r.statut === "validee").reduce((n, r) => n + r.stands_attribues.length, 0),
  }
}
