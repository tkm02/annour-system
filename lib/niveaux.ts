// Niveaux du séminaire attribués par le test d'entrée (page Attributions). Les valeurs sont celles enregistrées par
// l'API (inchangées) ; les libellés courts sont ceux déjà affichés par le back-office. Couleurs des pastilles des
// badges (lot 6, décision du 2026-12-04) : dérivées du logo An-Nour (bleu #004576, sarcelle #2A665C, vert anis
// #AACD06), une famille par cycle, contraste du texte blanc ≥ 4,5. Testé par tests/documents.test.mjs.

export interface NiveauSeminaire {
  /** Valeur enregistrée par l'API */
  valeur: string
  /** Libellé court affiché (badges, filtres) */
  libelle: string
  /** Couleur de la pastille (texte blanc) */
  couleur: string
}

export const NIVEAUX_SEMINAIRE: readonly NiveauSeminaire[] = [
  { valeur: "Universitaire - Djoumada Thaniya", libelle: "Universitaire", couleur: "#004576" },
  { valeur: "Supérieur - Djoumada Oula", libelle: "Supérieur", couleur: "#1F6FA8" },
  { valeur: "Secondaire A - Rabioul Awal", libelle: "Secondaire A", couleur: "#2A665C" },
  { valeur: "Secondaire B - Rabioul Thani", libelle: "Secondaire B", couleur: "#2E7D61" },
  { valeur: "Primaire A - Mouharram", libelle: "Primaire A", couleur: "#5C7A0A" },
  { valeur: "Primaire B - Sofar", libelle: "Primaire B", couleur: "#8A6D0B" },
]

/** Niveau correspondant à une valeur enregistrée (ou à son libellé court) ; `undefined` si absent ou inconnu. */
export function niveauSeminaire(valeur: string | null | undefined): NiveauSeminaire | undefined {
  const v = valeur?.trim()
  if (!v) return undefined
  return NIVEAUX_SEMINAIRE.find(
    (n) => v === n.valeur || v === n.libelle || v.startsWith(`${n.libelle} `) || v.startsWith(`${n.libelle}-`),
  )
}

/**
 * Filtre « Niveau » des listes : "all" = tous ; "none" = non classé (niveau absent, `null` pour l'API, ou vide) ;
 * sinon égalité avec la valeur enregistrée.
 */
export function correspondNiveauFiltre(niveau: string | null | undefined, filtre: string): boolean {
  if (filtre === "all") return true
  if (filtre === "none") return !niveau?.trim()
  return niveau === filtre
}
