// Motifs de suppression d'un séminariste, alignés sur l'API (MOTIFS_SUPPRESSION, dette B-25)
export const MOTIFS_SUPPRESSION = [
  { value: "doublon", label: "Doublon" },
  { value: "erreur_saisie", label: "Erreur de saisie" },
  { value: "desistement", label: "Désistement" },
  { value: "autre", label: "Autre" },
] as const

export type MotifSuppression = (typeof MOTIFS_SUPPRESSION)[number]["value"]
