// « Sortir de la Pépinière » (décision du 2026-12-27) : contrôle de la saisie et corps envoyé à l'API.
// Testé par tests/sortie-pepiniere.test.mjs. L'API refait tous les contrôles.
import type { SortiePepiniere } from "./api"

/** Valeur « aucun niveau fixé à la main » : le test décidera. */
export const PAR_LES_TESTS = "tests"
export const MOTIF_MIN = 3
export const MOTIF_MAX = 300

export interface SaisieSortie {
  dortoir: string
  niveau: string
  coran: string
  motif: string
}

export type ErreursSortie = Partial<Record<"dortoir" | "motif", string>>

export function erreursSortie(saisie: SaisieSortie): ErreursSortie {
  const erreurs: ErreursSortie = {}
  if (!saisie.dortoir) erreurs.dortoir = "Choisissez le nouveau dortoir."
  if (saisie.motif.trim().length < MOTIF_MIN) erreurs.motif = `Indiquez le motif (${MOTIF_MIN} caractères au moins).`
  return erreurs
}

/** Un niveau laissé aux tests n'est pas envoyé. */
export function corpsSortie(saisie: SaisieSortie): SortiePepiniere {
  return {
    dortoir_code: saisie.dortoir,
    motif: saisie.motif.trim(),
    ...(saisie.niveau !== PAR_LES_TESTS && { niveau: saisie.niveau }),
    ...(saisie.coran !== PAR_LES_TESTS && { coran_niveau: saisie.coran }),
  }
}
