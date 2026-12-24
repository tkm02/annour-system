// Mise en forme des indicateurs du comité managérial (page /pilotage, GET /tableau-de-bord/indicateurs, 2026-12-24).
// Totaux seulement : l'API ne renvoie aucune donnée nominative ni aucun montant. Testé par tests/pilotage.test.mjs.
import type { IndicateursSeminaire } from "./api"

export interface LigneStatut {
  cle: string
  libelle: string
  nombre: number
  ton: "success" | "warning" | "danger" | "neutral"
}

// Ordre d'affichage ; « verifie » et « verifie_historique » (inscriptions antérieures) sont réunis
const STATUTS: Array<{ cle: string; libelle: string; ton: LigneStatut["ton"]; valeurs: string[]; toujours?: boolean }> = [
  { cle: "verifiees", libelle: "Vérifiées", ton: "success", valeurs: ["verifie", "verifie_historique"], toujours: true },
  { cle: "en_attente", libelle: "En attente de paiement", ton: "warning", valeurs: ["en_attente"], toujours: true },
  { cle: "rejete", libelle: "Rejetées", ton: "danger", valeurs: ["rejete"] },
  { cle: "erreur", libelle: "Erreurs de vérification", ton: "neutral", valeurs: ["erreur"] },
  { cle: "rembourse", libelle: "Remboursées", ton: "neutral", valeurs: ["rembourse"] },
  { cle: "expiree", libelle: "Expirées", ton: "neutral", valeurs: ["expiree"] },
]

/** Inscriptions par statut : vérifiées et en attente toujours affichées, les autres seulement si non nulles ;
 *  un statut inconnu de l'interface reste visible sous sa valeur brute. */
export function lignesStatuts(parStatut: Record<string, number> | null | undefined): LigneStatut[] {
  const valeurs = parStatut ?? {}
  const connues = new Set(STATUTS.flatMap((s) => s.valeurs))
  const lignes: LigneStatut[] = STATUTS
    .map((s) => ({ cle: s.cle, libelle: s.libelle, ton: s.ton, nombre: s.valeurs.reduce((n, v) => n + (valeurs[v] ?? 0), 0), toujours: s.toujours }))
    .filter((s) => s.toujours || s.nombre > 0)
    .map(({ toujours: _toujours, ...ligne }) => ligne)
  for (const [cle, nombre] of Object.entries(valeurs)) {
    if (!connues.has(cle) && nombre > 0) lignes.push({ cle, libelle: cle, nombre, ton: "neutral" })
  }
  return lignes
}

export interface LigneDortoir {
  code: string
  nom: string
  sexe: string
  occupees: number
  capacite: number
  /** Taux d'occupation (0 → 1, peut dépasser 1) */
  taux: number
  etat: "complet" | "presque" | "disponible"
}

/** Seuils des notifications de dortoir (90 % puis 100 %, docs/features/notifications-tableau-de-bord.md côté API) */
const SEUIL_PRESQUE = 0.9

export function lignesDortoirs(dortoirs: IndicateursSeminaire["dortoirs"] | null | undefined): LigneDortoir[] {
  return (dortoirs ?? []).map((d) => {
    const taux = d.capacite > 0 ? d.occupees / d.capacite : 0
    const etat = d.capacite > 0 && taux >= 1 ? "complet" : taux >= SEUIL_PRESQUE ? "presque" : "disponible"
    return { ...d, taux, etat }
  })
}

/** Places occupées et capacité de tous les dortoirs. */
export function totalDortoirs(lignes: readonly LigneDortoir[]): { occupees: number; capacite: number; taux: number } {
  const occupees = lignes.reduce((n, d) => n + d.occupees, 0)
  const capacite = lignes.reduce((n, d) => n + d.capacite, 0)
  return { occupees, capacite, taux: capacite > 0 ? occupees / capacite : 0 }
}

/** Part d'un effectif dans le total (0 → 1) ; 0 si le total est nul. */
export const part = (n: number, total: number) => (total > 0 ? n / total : 0)

export interface LigneEntree {
  cle: string
  libelle: string
  nombre: number
  montant: number
}

// Catégories d'entrée renvoyées par l'API, dans l'ordre du tableau de bord Finances
const CATEGORIES_ENTREE: Array<[string, string]> = [
  ["inscriptions", "Inscriptions"], ["dons", "Dons"], ["ventes", "Ventes"], ["stands", "Stands"], ["autres", "Autres entrées"],
]

/** Entrées par catégorie : les catégories sans opération sont omises ; une catégorie inconnue reste visible. */
export function lignesEntrees(
  parCategorie: Record<string, { nombre: number; montant: number }> | null | undefined,
): LigneEntree[] {
  const valeurs = parCategorie ?? {}
  const connues = new Set(CATEGORIES_ENTREE.map(([cle]) => cle))
  const lignes = CATEGORIES_ENTREE.map(([cle, libelle]) => ({ cle, libelle, nombre: valeurs[cle]?.nombre ?? 0, montant: valeurs[cle]?.montant ?? 0 }))
  for (const [cle, v] of Object.entries(valeurs)) if (!connues.has(cle)) lignes.push({ cle, libelle: cle, nombre: v.nombre, montant: v.montant })
  return lignes.filter((l) => l.nombre > 0 || l.montant !== 0)
}
