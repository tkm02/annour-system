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

/** 25000 → « 25 000 FCFA » (formatMontant : espace insécable, l'espace fine disparaissait) ; « — » si le prix est inconnu. */
export function formaterPrix(prix: number | null | undefined): string {
  // Même rendu que formatMontant (lib/format.ts), sans import de valeur : ce module est chargé tel quel par node --test
  return typeof prix === "number" && Number.isFinite(prix)
    ? `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Math.round(prix))} FCFA`.replace(/\s/g, " ")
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

/**
 * Onglets de statut (guide des écrans métier § 13.1, décision D3 du 2026-12-17) : groupes disjoints, donc la somme
 * des onglets (hors « Toutes ») égale « Toutes ». Une demande en attente est soit non payée (« En attente de
 * paiement »), soit payée (« Payées, à valider ») ; « payée » inclut « à rembourser » (standPaye, lib/paiement-wave).
 */
export type OngletStand = "toutes" | "attente_paiement" | "payees_a_valider" | "validees" | "refusees"

export const ONGLETS_STAND: { value: OngletStand; label: string }[] = [
  { value: "toutes", label: "Toutes" },
  { value: "attente_paiement", label: "En attente de paiement" },
  { value: "payees_a_valider", label: "Payées, à valider" },
  { value: "validees", label: "Validées" },
  { value: "refusees", label: "Refusées" },
]

const payee = (statutPaiement: string | null | undefined) => statutPaiement === "paye" || statutPaiement === "a_rembourser"

/** Onglet d'une réservation (hors « Toutes »). */
export function ongletStand(r: { statut: StatutStand; statut_paiement?: string | null }): Exclude<OngletStand, "toutes"> {
  if (r.statut === "validee") return "validees"
  if (r.statut === "refusee") return "refusees"
  return payee(r.statut_paiement) ? "payees_a_valider" : "attente_paiement"
}

/** Compteurs des onglets, calculés sur les lignes déjà filtrées par les autres filtres (pas par l'onglet). */
export function compterOngletsStand(liste: ReadonlyArray<{ statut: StatutStand; statut_paiement?: string | null }>): Record<OngletStand, number> {
  const n: Record<OngletStand, number> = { toutes: liste.length, attente_paiement: 0, payees_a_valider: 0, validees: 0, refusees: 0 }
  for (const r of liste) n[ongletStand(r)] += 1
  return n
}

/**
 * Tuiles de l'écran Stands (guide § 13.1), sur toutes les réservations de l'édition :
 * - montant validé : Σ prix des réservations validées ;
 * - montant encaissé : Σ prix des réservations au statut de paiement « payé » (même règle qu'avant la refonte : une
 *   demande refusée « à rembourser » n'y figure plus), nombre de ces paiements Wave ;
 * - payées, à valider : nombre et montant en suspens ;
 * - à rembourser : nombre et montant dû.
 */
export function syntheseStands(liste: ReadonlyArray<{ statut: StatutStand; statut_paiement?: string | null; prix?: number | null }>) {
  const prix = (r: { prix?: number | null }) => (typeof r.prix === "number" && Number.isFinite(r.prix) ? r.prix : 0)
  const validees = liste.filter((r) => r.statut === "validee")
  const payees = liste.filter((r) => r.statut_paiement === "paye")
  const enSuspens = liste.filter((r) => ongletStand(r) === "payees_a_valider")
  const aRembourser = liste.filter((r) => r.statut_paiement === "a_rembourser")
  return {
    montantValide: validees.reduce((s, r) => s + prix(r), 0),
    nbValidees: validees.length,
    montantEncaisse: payees.reduce((s, r) => s + prix(r), 0),
    nbPaiements: payees.length,
    nbAValider: enSuspens.length,
    montantEnSuspens: enSuspens.reduce((s, r) => s + prix(r), 0),
    nbARembourser: aRembourser.length,
    montantARembourser: aRembourser.reduce((s, r) => s + prix(r), 0),
  }
}
