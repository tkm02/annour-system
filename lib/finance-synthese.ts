// Vue d'ensemble Finances (guide des écrans métier, § 13.2) : synthèse, entrées par source, sorties par catégorie,
// message de solde négatif (décision D5). Logique pure, testée par tests/finance-synthese.test.mjs.
import type { DashboardFinance } from "./api"

export interface LigneSource {
  cle: string
  libelle: string
  count: number
  montant: number
  /** Largeur de la barre : montant / montant de la plus grosse ligne */
  barre: number
  /** Part du total : montant / total */
  part: number
}

function lignes(brutes: { cle: string; libelle: string; count: number; montant: number }[], total: number): LigneSource[] {
  const max = Math.max(0, ...brutes.map((l) => l.montant))
  return brutes.map((l) => ({ ...l, barre: max > 0 ? l.montant / max : 0, part: total > 0 ? l.montant / total : 0 }))
}

const SOURCES: { cle: keyof Pick<DashboardFinance, "inscriptions" | "dons" | "ventes" | "stands" | "autres_entrees">; libelle: string }[] = [
  { cle: "inscriptions", libelle: "Inscriptions" },
  { cle: "stands", libelle: "Stands" },
  { cle: "dons", libelle: "Dons" },
  { cle: "ventes", libelle: "Ventes" },
  { cle: "autres_entrees", libelle: "Autres entrées" },
]

/**
 * Entrées par source, dans un ordre fixe (les sources à 0 restent affichées, atténuées). La somme des montants
 * égale le total des entrées : « Autres » regroupe tout ce qui n'est ni inscription, ni stand, ni don, ni vente.
 */
export function entreesParSource(d: Pick<DashboardFinance, "inscriptions" | "dons" | "ventes" | "stands" | "autres_entrees" | "total_entrees">): LigneSource[] {
  const brutes = SOURCES.map(({ cle, libelle }) => {
    const v = d[cle] ?? { count: 0, montant: 0 }
    return { cle, libelle, count: v.count ?? 0, montant: v.montant ?? 0 }
  })
  return lignes(brutes, d.total_entrees)
}

/** Sorties par catégorie, de la plus forte à la plus faible ; nombre d'opérations si l'API le donne (sinon null). */
export function sortiesParCategorie(d: Pick<DashboardFinance, "repartition_sorties" | "sorties_par_categorie" | "total_sorties">): (LigneSource & { countConnu: boolean })[] {
  const detail = d.sorties_par_categorie
  const brutes = detail
    ? Object.entries(detail).map(([cat, v]) => ({ cle: cat, libelle: cat, count: v.count ?? 0, montant: v.montant ?? 0 }))
    : Object.entries(d.repartition_sorties ?? {}).map(([cat, montant]) => ({ cle: cat, libelle: cat, count: 0, montant: montant ?? 0 }))
  brutes.sort((a, b) => b.montant - a.montant || a.libelle.localeCompare(b.libelle, "fr"))
  return lignes(brutes, d.total_sorties).map((l) => ({ ...l, countConnu: !!detail }))
}

/** Largeur des barres de comparaison : valeur / max(entrées, sorties). */
export function comparaison(entrees: number, sorties: number): { entrees: number; sorties: number } {
  const max = Math.max(entrees, sorties, 0)
  return max > 0 ? { entrees: Math.max(0, entrees) / max, sorties: Math.max(0, sorties) / max } : { entrees: 0, sorties: 0 }
}

/**
 * Message d'un solde négatif (décision D5) : seulement l'écart. Aucune réservation « validée mais non payée » ne
 * peut le couvrir (une demande doit être payée pour être validée) ; on ne cite donc aucun montant déjà encaissé.
 */
export function ecartSoldeNegatif(solde: number): number | null {
  return Number.isFinite(solde) && solde < 0 ? Math.abs(solde) : null
}
