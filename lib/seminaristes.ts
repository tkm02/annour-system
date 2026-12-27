// Filtrage de la liste des séminaristes (écran /seminaristes), extrait du composant sans changer son comportement.
// Testé par tests/seminaristes.test.mjs. Opère sur les lignes déjà chargées : rien n'est envoyé ni stocké.
import type { Seminariste } from "./api"
import { matchesSearch } from "./table"

/** Valeur « aucun filtre » de chaque liste déroulante. */
export const TOUS = "tous"

/**
 * Filtre de paiement « non vérifiés » : inscriptions dont le paiement n'est pas vérifié (en attente, rejeté, erreur,
 * remboursé, expiré). Elles ne participent à aucune activité (tests, présences, consultations, bulletin, badge) tant
 * que la commission Finances n'a pas vérifié le paiement (décision du 2026-12-22). Lien des notifications de l'API.
 */
export const PAIEMENTS_NON_VERIFIES = "non_verifies"
const STATUTS_VERIFIES = ["verifie", "completed", "verifie_historique"]

/** Vrai si le statut de paiement est connu (administration) et non vérifié. */
export const inscriptionNonVerifiee = (status: string | null | undefined) =>
  !!status && !STATUTS_VERIFIES.includes(status)

export interface SeminaristeFilters {
  /** Texte libre : chaque mot dans le nom, le prénom ou le matricule (casse, accents et ordre ignorés, comme Notes) */
  search: string
  genre: string
  niveau: string
  paiement: string
  reinscription: string
  /** Correspondance partielle insensible à la casse sur le libellé du dortoir */
  dortoir: string
}

export const EMPTY_SEMINARISTE_FILTERS: SeminaristeFilters = {
  search: "",
  genre: TOUS,
  niveau: TOUS,
  paiement: TOUS,
  reinscription: TOUS,
  dortoir: TOUS,
}

/** Longueur maximale d'une valeur de filtre lue dans l'adresse */
const LONGUEUR_FILTRE_MAX = 80

/**
 * Filtres initiaux lus dans l'adresse (liens des cartes indicateurs du tableau de bord, ex. `?genre=F`,
 * `?dortoir=Pépinière`). Seules les clés connues sont reprises, bornées en longueur ; le sexe n'accepte que M ou F.
 * Les filtres restent appliqués aux lignes déjà chargées : rien n'est envoyé au serveur.
 */
export function filtresDepuisAdresse(params: Pick<URLSearchParams, "get"> | null | undefined): SeminaristeFilters {
  const filtres: SeminaristeFilters = { ...EMPTY_SEMINARISTE_FILTERS }
  if (!params) return filtres
  const lire = (cle: string) => {
    const valeur = params.get(cle)?.trim()
    return valeur ? valeur.slice(0, LONGUEUR_FILTRE_MAX) : null
  }
  const genre = lire("genre")
  if (genre === "M" || genre === "F") filtres.genre = genre
  for (const cle of ["niveau", "paiement", "reinscription", "dortoir"] as const) {
    const valeur = lire(cle)
    if (valeur) filtres[cle] = valeur
  }
  const recherche = lire("q")
  if (recherche) filtres.search = recherche
  return filtres
}

type OptionsDortoirs = Record<string, Array<{ code: string; name: string }>>

/** Sexe d'un dortoir du formulaire : groupe « Masculin » / « Féminin », sinon code « …-G » / « …-F » (Pépinière). */
function sexeDortoir(groupe: string, code: string): "M" | "F" | null {
  if (groupe === "Masculin" || code.endsWith("-G")) return "M"
  if (groupe === "Féminin" || code.endsWith("-F")) return "F"
  return null
}

/** Dortoirs proposés pour ce sexe (l'API refuse les autres) ; un dortoir de sexe inconnu reste proposé. */
export function dortoirsPourSexe(dortoirs: OptionsDortoirs, sexe: string): OptionsDortoirs {
  return Object.fromEntries(
    Object.entries(dortoirs)
      .map(([groupe, liste]) => [groupe, liste.filter((d) => [null, sexe].includes(sexeDortoir(groupe, d.code)))] as const)
      .filter(([, liste]) => liste.length > 0),
  )
}

export type SeminaristeFiltrable = Pick<
  Seminariste,
  "nom" | "prenom" | "matricule" | "sexe" | "niveau_academique" | "dortoir" | "payment_status"
  | "matricule_precedent" | "reinscription_a_verifier"
>

/**
 * Filtre de réinscription : `matchesReinscriptionFilter` de lib/reinscription.ts, passé en paramètre car les modules
 * de lib/ n'importent que des types entre eux (exécution des tests par `node --experimental-strip-types`).
 */
export type ReinscriptionMatcher = (s: SeminaristeFiltrable, filtre: string) => boolean

/** Vrai si le séminariste satisfait tous les filtres (même logique que l'écran avant l'extraction). */
export function matchesSeminaristeFilters(
  seminarist: SeminaristeFiltrable,
  filters: SeminaristeFilters,
  matchesReinscription: ReinscriptionMatcher,
): boolean {
  // Recherche commune aux listes (lib/table.ts), alignée sur Notes, Bulletins et Attributions (correctif du 2026-12-09)
  const matchesRecherche = matchesSearch(filters.search, [seminarist.nom, seminarist.prenom, seminarist.matricule])

  const matchesGenre = filters.genre === TOUS || seminarist.sexe === filters.genre
  const matchesDortoir =
    filters.dortoir === TOUS || (seminarist.dortoir ?? "").toLowerCase().includes(filters.dortoir.toLowerCase())
  const matchesNiveau = filters.niveau === TOUS || seminarist.niveau_academique === filters.niveau
  const matchesPaiement = filters.paiement === TOUS
    || (filters.paiement === PAIEMENTS_NON_VERIFIES
      ? inscriptionNonVerifiee(seminarist.payment_status)
      : seminarist.payment_status === filters.paiement)
  const matchesReinscriptionFiltre = matchesReinscription(seminarist, filters.reinscription)

  return matchesRecherche && matchesGenre && matchesDortoir && matchesNiveau && matchesPaiement && matchesReinscriptionFiltre
}

/** Lignes satisfaisant tous les filtres, dans l'ordre d'origine. */
export function filterSeminaristes<T extends SeminaristeFiltrable>(
  rows: readonly T[],
  filters: SeminaristeFilters,
  matchesReinscription: ReinscriptionMatcher,
): T[] {
  return rows.filter((s) => matchesSeminaristeFilters(s, filters, matchesReinscription))
}

/** Options des filtres Niveau et Dortoir : valeurs distinctes non vides présentes dans la liste, triées. */
export function seminaristeFilterOptions(rows: readonly Pick<Seminariste, "niveau_academique" | "dortoir">[]) {
  const niveaux = Array.from(new Set(rows.map((s) => s.niveau_academique))).filter(Boolean).sort()
  const dortoirs = Array.from(new Set(rows.map((s) => s.dortoir))).filter(Boolean).sort()
  return { niveaux, dortoirs }
}

/** Vrai si au moins un filtre ou la recherche réduit la liste. */
export function hasActiveSeminaristeFilters(filters: SeminaristeFilters): boolean {
  return filters.search !== "" || (Object.keys(filters) as Array<keyof SeminaristeFilters>)
    .some((key) => key !== "search" && filters[key] !== TOUS)
}
