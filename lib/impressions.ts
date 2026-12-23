// Registre des impressions de badges (2026-12-23, docs/features/impressions-badges.md) : statut de chaque badge,
// empreinte des données imprimées, préparation d'un lot. Logique pure, testée par tests/impressions.test.mjs.
import type { BadgeDonnees } from "./documents/donnees"
import type { ProfilCode } from "./documents/profils"

/** Dernière impression non annulée d'un badge (GET /admin/impressions). */
export interface EtatImpression {
  cle: string
  profil: ProfilCode
  nombre: number
  derniere_at: string
  derniere_par: string
  empreinte: string
  lot_id: string
}

export interface LotImpression {
  id: string
  edition: string
  profil: ProfilCode
  mode: "telechargement" | "marquage"
  reimpression: boolean
  motif: string | null
  nombre: number
  par: string
  created_at: string
  annule: boolean
  annule_par: string | null
  annule_at: string | null
  motif_annulation: string | null
  cles: string[]
}

export interface NouveauLot {
  id_client: string
  profil: ProfilCode
  mode: "telechargement" | "marquage"
  reimpression: boolean
  motif?: string
  badges: Array<{ cle: string; empreinte: string }>
}

/** non_imprime : jamais imprimé (ou lots annulés) ; modifie : données changées depuis la dernière impression. */
export type StatutImpression = "non_imprime" | "imprime" | "modifie"

export const LIBELLES_STATUT: Record<StatutImpression, string> = {
  non_imprime: "Non imprimé",
  imprime: "Imprimé",
  modifie: "Modifié depuis l'impression",
}

/** Filtre de l'écran Badges : « Non imprimés » par défaut (impressions au fur et à mesure). */
export type FiltreImpression = "non_imprimes" | "modifies" | "imprimes" | "tous"
export const FILTRE_IMPRESSION_DEFAUT: FiltreImpression = "non_imprimes"
export const OPTIONS_FILTRE_IMPRESSION: Array<{ value: FiltreImpression; label: string }> = [
  { value: "non_imprimes", label: "Non imprimés" },
  { value: "modifies", label: "Modifiés depuis l'impression" },
  { value: "imprimes", label: "Imprimés" },
  { value: "tous", label: "Tous" },
]

/** Motifs proposés pour une réimpression (motif obligatoire côté API, 3 caractères au moins). */
export const MOTIFS_REIMPRESSION = ["Badge perdu", "Badge abîmé", "Erreur d'impression", "Données modifiées"] as const
export const MOTIF_AUTRE = "Autre"
export const MOTIF_LONGUEUR_MIN = 3
export const MOTIF_LONGUEUR_MAX = 200

/** Texte dont l'empreinte change dès qu'une donnée imprimée change (nom, identifiant, photo, tuiles, numéro). */
export function texteEmpreinte(b: Pick<BadgeDonnees, "nom" | "prenoms" | "identifiant" | "photoUrl" | "sexe" | "tuiles" | "numero">): string {
  return JSON.stringify([
    b.nom, b.prenoms, b.identifiant, b.photoUrl ?? "", b.sexe ?? "", b.numero ?? "",
    b.tuiles.map((t) => [t.libelle, t.valeur]),
  ])
}

/** SHA-256 hexadécimal (64 caractères) du texte d'empreinte : indicateur « modifié depuis », pas une protection. */
export async function empreinte(b: Parameters<typeof texteEmpreinte>[0]): Promise<string> {
  const octets = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texteEmpreinte(b)))
  return Array.from(new Uint8Array(octets), (o) => o.toString(16).padStart(2, "0")).join("")
}

export function statutImpression(etat: EtatImpression | undefined, empreinteActuelle: string | undefined): StatutImpression {
  if (!etat) return "non_imprime"
  return empreinteActuelle && etat.empreinte !== empreinteActuelle ? "modifie" : "imprime"
}

export function correspondFiltre(statut: StatutImpression, filtre: FiltreImpression): boolean {
  switch (filtre) {
    case "non_imprimes": return statut === "non_imprime"
    case "modifies": return statut === "modifie"
    case "imprimes": return statut !== "non_imprime"
    default: return true
  }
}

/** Sépare une sélection en badges jamais imprimés et badges déjà imprimés (modifiés compris). */
export function partager<T extends { cle: string }>(choix: readonly T[], etats: ReadonlyMap<string, EtatImpression>) {
  const nouveaux: T[] = []
  const deja: T[] = []
  for (const c of choix) (etats.has(c.cle) ? deja : nouveaux).push(c)
  return { nouveaux, deja }
}

/** Motif envoyé à l'API : motif proposé, ou texte libre pour « Autre » ; null si incomplet. */
export function motifFinal(choix: string, libre: string): string | null {
  const motif = (choix === MOTIF_AUTRE ? libre : choix).trim()
  return motif.length >= MOTIF_LONGUEUR_MIN && motif.length <= MOTIF_LONGUEUR_MAX ? motif : null
}

/** Badges non imprimés d'une liste, comptés pour les onglets (« 37 à imprimer »). */
export function nombreAImprimer(cles: readonly string[], etats: ReadonlyMap<string, EtatImpression>): number {
  return cles.reduce((n, cle) => n + (etats.has(cle) ? 0 : 1), 0)
}

/** Identifiant de lot créé par le navigateur : un envoi répété ne crée pas un second lot. */
export function nouvelIdLot(): string {
  return crypto.randomUUID()
}
