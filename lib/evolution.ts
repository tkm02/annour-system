// Évolution des cartes indicateurs (guide de refonte § 7.3, partie 6) : valeurs actuelle et précédente fournies par
// l'API (GET /tableau-de-bord/evolution), à la même distance de l'ouverture des deux éditions. Testé par
// tests/evolution.test.mjs.
import type { EvolutionIndicateurs, IndicateurEvolution } from "./api"

export interface LigneEvolution {
  sens: "hausse" | "baisse" | "stable"
  /** « ↑ +12 % », « = 0 % » si stable */
  valeur: string
  /** « par rapport à l'édition 7.0 » */
  reference: string
  /** Règle de comparaison, en infobulle */
  infobulle: string
  /** Complément de l'aria-label de la carte : « en hausse de 12 % par rapport à l'édition 7.0 » */
  aria: string
}

const pourcent = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0, signDisplay: "exceptZero" })
const jour = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })

/** Ligne d'évolution d'un indicateur ; null si l'API n'en fournit pas (règle, données ou édition absentes). */
export function ligneEvolution(
  evolution: EvolutionIndicateurs | null | undefined,
  indicateur: IndicateurEvolution,
): LigneEvolution | null {
  const valeurs = evolution?.disponible ? evolution.indicateurs?.[indicateur] : null
  const precedente = evolution?.edition_precedente
  if (!valeurs || !precedente || !valeurs.precedent) return null
  const delta = Math.round(((valeurs.actuel - valeurs.precedent) / valeurs.precedent) * 100)
  const sens = delta > 0 ? "hausse" : delta < 0 ? "baisse" : "stable"
  const reference = `par rapport à ${precedente.libelle}`
  const date = evolution?.date_reference ? ` (${jour.format(new Date(`${evolution.date_reference}T00:00:00Z`))})` : ""
  return {
    sens,
    valeur: `${{ hausse: "↑", baisse: "↓", stable: "=" }[sens]} ${pourcent.format(delta)} %`,
    reference,
    infobulle: `Comparé à ${precedente.libelle} au même nombre de jours avant son ouverture${date} : ` +
      `${valeurs.precedent.toLocaleString("fr-FR").replace(/\s/g, " ")} à cette date.`,
    aria: sens === "stable" ? `stable ${reference}` : `en ${sens} de ${Math.abs(delta)} % ${reference}`,
  }
}
