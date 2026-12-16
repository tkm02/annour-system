import type { Metadata } from "next"

/** Métadonnées d'une page connectée : titre d'onglet propre à la page (historique, onglets, lecteurs d'écran). */
export const titrePage = (titre: string): Metadata => ({
  title: `${titre} — An-Nour`,
  robots: { index: false, follow: false },
})
