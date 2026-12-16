// Numéros à appeler depuis la fiche médicale (même règle que la PWA de terrain : src/services/format.js).

// Numéros ivoiriens (10 chiffres par paires, indicatif facultatif), internationaux (+…) ou anciens à 8 chiffres
const TELEPHONE =
  /(?:\+|00)225[ .-]?\d{2}(?:[ .-]?\d{2}){4}|\+\d(?:[ .-]?\d){7,13}|(?<!\d)\d{2}(?:[ .-]?\d{2}){3,4}(?!\d)/g

export interface NumeroTelephone {
  affiche: string
  /** Lien `tel:` (chiffres et « + » seulement) */
  lien: string
}

/** Numéros trouvés dans un texte libre (« 07 00 00 00 01 / 05… »). */
export function numerosTelephone(texte: string | null | undefined): NumeroTelephone[] {
  return (texte?.match(TELEPHONE) ?? []).map((numero) => ({
    affiche: numero.trim(),
    lien: `tel:${numero.replace(/[^\d+]/g, "")}`,
  }))
}
