// Champs santé d'un séminariste (F-42) : l'API renvoie `null` quand le rôle n'y a pas accès (ex. scientifique).
// `null` (masqué) ne doit être confondu ni avec « RAS » / « Néant » (rien à signaler), ni renvoyé à l'API.

export const CHAMPS_SANTE = ["allergie", "antecedent_medical"] as const
export type ChampSante = (typeof CHAMPS_SANTE)[number]

/** Valeur par défaut d'un champ santé vide (création, ancienne fiche sans valeur). */
export const SANTE_DEFAUT: Record<ChampSante, string> = { allergie: "RAS", antecedent_medical: "Néant" }

/** Libellé imprimé quand l'API a masqué la donnée (`null`). */
export const SANTE_NON_COMMUNIQUE = "Non communiqué"

/** Valeur initiale du formulaire : vide si masquée par l'API, défaut si chaîne vide, sinon la valeur réelle. */
export function santeFormulaire(valeur: string | null | undefined, champ: ChampSante): string {
  if (valeur === null) return ""
  return valeur || SANTE_DEFAUT[champ]
}

/** Valeur affichée (reçu) : « Non communiqué » si masquée par l'API, défaut si vide, sinon la valeur réelle. */
export function santeAffichee(valeur: string | null | undefined, champ: ChampSante): string {
  if (valeur === null) return SANTE_NON_COMMUNIQUE
  return valeur || SANTE_DEFAUT[champ]
}

/**
 * Corps du PUT de modification : les champs santé ne sont envoyés que s'ils ont été modifiés dans le formulaire
 * (l'API ignore les champs absents), pour ne jamais écraser une donnée réelle masquée au rôle courant.
 */
export function corpsModification<T extends Record<ChampSante, string>>(initial: T, saisie: T): Partial<T> {
  const corps: Partial<T> = { ...saisie }
  for (const champ of CHAMPS_SANTE) {
    if (saisie[champ] === initial[champ]) delete corps[champ]
  }
  return corps
}

/** Valeurs signifiant « rien à signaler » (comme l'API : app/models/schemas.py, SANTE_SANS_OBJET ; un tiret seul reste « inconnu »). */
const SANS_OBJET = new Set(["ras", "r.a.s", "r.a.s.", "neant", "aucun", "aucune", "non", "rien", "rien a signaler"])

/**
 * État d'une information de santé : « alerte » (à lire), « neant » (déclaré sans objet) ou « inconnu » (jamais
 * renseigné : ne veut pas dire qu'il n'y a rien).
 */
export function etatSante(valeur: string | null | undefined): "alerte" | "neant" | "inconnu" {
  const texte = (valeur ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase()
  if (!texte || texte === "-" || texte === "—") return "inconnu"
  return SANS_OBJET.has(texte) ? "neant" : "alerte"
}
