// État des listes dans l'adresse (guide des écrans métier, § 5.3, décision D1 du 2026-12-17) : onglet, filtres, tri
// et page sont gardés dans l'URL (lien partageable, bouton retour, rechargement). Le texte recherché n'y est JAMAIS
// écrit : il peut contenir un nom ou un téléphone (données personnelles dans l'historique, les journaux et le
// Referer). Logique pure, testée par tests/filtres-url.test.mjs.

/** Longueur maximale d'une valeur lue dans l'adresse (une adresse forgée ne remplit pas l'écran). */
export const LONGUEUR_VALEUR_MAX = 60

/** Clés interdites dans l'adresse : recherche libre. */
export const CLES_INTERDITES = new Set(["q", "recherche", "search"])

type Lecteur = Pick<URLSearchParams, "get">

/**
 * Valeurs courantes : celles de l'adresse si elles sont autorisées, sinon les valeurs par défaut.
 * `autorises[cle]` (facultatif) : liste fermée des valeurs acceptées pour cette clé.
 */
export function lireFiltres<T extends Record<string, string>>(
  params: Lecteur | null | undefined,
  defauts: T,
  autorises: Partial<Record<keyof T, readonly string[]>> = {},
): T {
  const valeurs = { ...defauts }
  if (!params) return valeurs
  for (const cle of Object.keys(defauts) as (keyof T & string)[]) {
    if (CLES_INTERDITES.has(cle)) continue
    const brute = params.get(cle)?.trim()
    if (!brute || brute.length > LONGUEUR_VALEUR_MAX) continue
    const liste = autorises[cle]
    if (liste && !liste.includes(brute)) continue
    ;(valeurs as Record<string, string>)[cle] = brute
  }
  return valeurs
}

/**
 * Nouvelle chaîne de requête : applique `modif`, retire les valeurs par défaut et les clés interdites, conserve les
 * autres paramètres. Tout changement autre que la page revient à la page 1.
 */
export function ecrireFiltres<T extends Record<string, string>>(
  actuels: string,
  modif: Partial<T>,
  defauts: T,
): string {
  const suivant = new URLSearchParams(actuels)
  for (const [cle, valeur] of Object.entries(modif)) {
    if (CLES_INTERDITES.has(cle)) continue
    if (!valeur || valeur === defauts[cle]) suivant.delete(cle)
    else suivant.set(cle, String(valeur))
  }
  if (!("page" in modif)) suivant.delete("page")
  for (const cle of CLES_INTERDITES) suivant.delete(cle)
  return suivant.toString()
}

/** Clés de filtres actives (différentes de leur valeur par défaut), hors page et tri. */
export function filtresActifs<T extends Record<string, string>>(valeurs: T, defauts: T, horsFiltres: string[] = ["page", "tri", "onglet"]): (keyof T)[] {
  return (Object.keys(defauts) as (keyof T & string)[]).filter((k) => !horsFiltres.includes(k) && valeurs[k] !== defauts[k])
}

/** Tri dans l'adresse : « exposant » (croissant) ou « -exposant » (décroissant). */
export function lireTri(valeur: string | undefined, colonnes: readonly string[]): { id: string; direction: "asc" | "desc" } | null {
  if (!valeur) return null
  const desc = valeur.startsWith("-")
  const id = desc ? valeur.slice(1) : valeur
  return colonnes.includes(id) ? { id, direction: desc ? "desc" : "asc" } : null
}

export function ecrireTri(tri: { id: string; direction: "asc" | "desc" } | null): string {
  return tri ? `${tri.direction === "desc" ? "-" : ""}${tri.id}` : ""
}

/** Page lue dans l'adresse : entier ≥ 1, sinon 1. */
export function lirePage(valeur: string | undefined): number {
  const n = Number(valeur)
  return Number.isInteger(n) && n >= 1 && n <= 100_000 ? n : 1
}
