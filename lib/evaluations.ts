// Lot 7 — évaluations 8.0 et présences : règles d'affichage du back-office, alignées sur l'API
// (Backend, app/utils/evaluations.py et app/routes/terrain.py, presences.py). Le serveur calcule le niveau, la conduite,
// la moyenne et la mention : rien n'est recalculé ici. Logique pure, testée par tests/evaluations.test.mjs.
import type { StatusTone } from "../components/common/status-badge"
import { champCsv } from "./comptes"

export type Creneau = "matin" | "apres_midi" | "soir"
export type StatutSeance = "ouverte" | "cloturee"
export type FiltreStatutEvaluation = "all" | "sans_test" | "a_reclasser" | "sans_sortie" | "complet"
export type NoteManquante = "test_entree" | "conduite" | "test_sortie"

export interface Ajustement {
  id: string
  points: number
  motif: string
  par: string
  created_at: string
}

export interface Conduite {
  note: number
  seances: number
  presences: number
  justifiees: number
  absences: number
  ajustements: Ajustement[]
}

export interface LigneEvaluation {
  matricule: string
  nom: string
  prenom: string
  sexe: string
  age: number
  dortoir_code?: string | null
  photo_url?: string | null
  niveau: string | null
  test_entree: number | null
  test_entree_par?: string | null
  test_entree_le?: string | null
  age_retenu?: number | null
  age_declare?: boolean
  coran_niveau: string | null
  coran_a_signaler: boolean
  /** null pour une édition passée (ancien modèle, sans conduite) */
  conduite: Conduite | null
  test_sortie: number | null
  moyenne: number | null
  provisoire: number | null
  mention: string | null
  manquantes: NoteManquante[]
  a_reclasser: boolean
  ancienne_note_entree?: number | null
  /** « ancien » : édition passée (test d'entrée + évaluations 1 à 3, lecture seule), consultée par le super_admin */
  modele?: "pondere" | "ancien"
  /** Ancien modèle : évaluations 1 à 3 (null : manquante) */
  evaluations_anciennes?: (number | null)[]
}

/** Vrai si le tableau vient d'une édition passée (ancien modèle de notes, en lecture). */
export const tableauAncien = (lignes: readonly Pick<LigneEvaluation, "modele">[]) =>
  lignes.some((l) => l.modele === "ancien")

export interface Effectifs {
  total: number
  /** Pépinière : hors évaluation (ni test, ni séance, ni bulletin) */
  pepiniere?: number
  /** Moyenne des moyennes complètes (null : aucune) */
  moyenne_generale?: number | null
  classes: number
  non_classes: number
  tests_entree: number
  a_reclasser: number
  tests_coran: number
  coran_a_signaler: number
  tests_sortie: number
  moyennes: number
  par_niveau: Record<string, number>
  par_coran: Record<string, number>
  mentions: Record<string, number>
}

export interface HistoriqueEvaluation {
  champ: string
  ancienne: string | null
  nouvelle: string | null
  motif: string | null
  par: string
  role: string
  created_at: string
}

export interface Seance {
  id: string
  edition: string
  libelle: string
  date: string
  creneau: Creneau
  niveaux: string[]
  statut: StatutSeance
  cree_par: string
  cloturee_par: string | null
  cloturee_le: string | null
  presents: number
  justifies: number
  attendus: number | null
}

export interface PersonneSeance {
  matricule: string
  nom: string
  prenom: string
  sexe?: string
  niveau?: string | null
  scanne_le?: string
  motif?: string | null
  par?: string
}

export interface FeuilleSeance extends Seance {
  liste_presents: PersonneSeance[]
  liste_justifies: PersonneSeance[]
  liste_absents: PersonneSeance[]
}

/**
 * Barème du test d'entrée (révisé le 2026-12-24 ; remplace 0–8 / 9–12 / 13–15 / 16+ du 2026-12-14, puis
 * 0–4,5 / 5–8,5 / 9–12,5 / 13–20), bornes incluses ; A/B : le groupe le moins rempli. Demi-points (2026-12-18) :
 * réponse incomplète à 0,5 ; un seuil non atteint garde le niveau inférieur (3 → Primaire). Aligné sur l'API
 * (app/utils/evaluations.py:categorie_test_entree).
 */
export const BAREME_TEST_ENTREE: readonly { de: number; a: number; niveau: string }[] = [
  { de: 0, a: 3, niveau: "Primaire A ou B" },
  { de: 3.5, a: 8.5, niveau: "Secondaire A ou B" },
  { de: 9, a: 11.5, niveau: "Supérieur" },
  { de: 12, a: 20, niveau: "Universitaire (14 ans au moins, sinon Supérieur)" },
]

export const NIVEAUX_CORAN = ["Débutant", "Intermédiaire", "Avancé", "Avancé Pro"] as const

/** Mentions du serveur (app/utils/evaluations.py:get_mention), de la meilleure à la plus basse. */
export const MENTIONS = ["Excellent", "Très bien", "Bien", "Passable", "Insuffisant"] as const

export const FILTRES_STATUT_EVALUATION: { valeur: FiltreStatutEvaluation; libelle: string }[] = [
  { valeur: "all", libelle: "Tous les statuts" },
  { valeur: "sans_test", libelle: "Sans test d'entrée" },
  { valeur: "a_reclasser", libelle: "À reclasser (ancien barème)" },
  { valeur: "sans_sortie", libelle: "Sans test de sortie" },
  { valeur: "complet", libelle: "Moyenne complète" },
]

export const CRENEAUX: { valeur: Creneau; libelle: string }[] = [
  { valeur: "matin", libelle: "Matin" },
  { valeur: "apres_midi", libelle: "Après-midi" },
  { valeur: "soir", libelle: "Soir" },
]

const LIBELLES_MANQUANTES: Record<NoteManquante, string> = {
  test_entree: "test d'entrée", conduite: "conduite", test_sortie: "test de sortie",
}

const LIBELLES_CHAMPS: Record<string, string> = {
  test_entree: "Test d'entrée", test_coran: "Test de Coran", test_sortie: "Test de sortie", niveau: "Niveau",
  conduite: "Conduite", dortoir: "Dortoir",
}

export const libelleCreneau = (creneau: string) => CRENEAUX.find((c) => c.valeur === creneau)?.libelle ?? creneau

/** Note sur 20 au format français (« 12,5 ») ; tiret si absente. */
export function formatNote(note: number | null | undefined): string {
  if (note === null || note === undefined || Number.isNaN(note)) return "—"
  return note.toLocaleString("fr-FR", { maximumFractionDigits: 2 })
}

/** « manque : test d'entrée, test de sortie » */
export const libelleManquantes = (manquantes: NoteManquante[]) =>
  manquantes.map((m) => LIBELLES_MANQUANTES[m] ?? m).join(", ")

// ===== Bulletins (guide des écrans métier, § 13.5) =====

/** Les trois notes du bulletin, dans l'ordre d'affichage des pastilles. */
export const PARTIES_BULLETIN: readonly { cle: NoteManquante; libelle: string }[] = [
  { cle: "test_entree", libelle: "Entrée" },
  { cle: "conduite", libelle: "Conduite" },
  { cle: "test_sortie", libelle: "Sortie" },
]

export type OngletBulletin = "tous" | "complets" | "incomplets"
export const ONGLETS_BULLETIN: readonly { value: OngletBulletin; label: string }[] = [
  { value: "tous", label: "Tous" },
  { value: "complets", label: "Complets" },
  { value: "incomplets", label: "Incomplets" },
]

/**
 * Notes qui manquent au bulletin, selon le serveur (`manquantes`). Sans ligne d'évaluation, rien n'est connu : les
 * trois notes sont considérées comme manquantes (jamais un bulletin « Complet » par défaut).
 */
export function notesManquantesBulletin(evaluation: Pick<LigneEvaluation, "manquantes"> | null | undefined): NoteManquante[] {
  return evaluation ? evaluation.manquantes : PARTIES_BULLETIN.map((p) => p.cle)
}

/** Complet si et seulement si les trois notes sont saisies. */
export const bulletinComplet = (evaluation: Pick<LigneEvaluation, "manquantes"> | null | undefined) =>
  notesManquantesBulletin(evaluation).length === 0

export const dansOngletBulletin = (onglet: OngletBulletin, evaluation: Pick<LigneEvaluation, "manquantes"> | null | undefined) =>
  onglet === "tous" || (onglet === "complets") === bulletinComplet(evaluation)

export function compterOngletsBulletin(evaluations: readonly (Pick<LigneEvaluation, "manquantes"> | null | undefined)[]): Record<OngletBulletin, number> {
  const complets = evaluations.filter(bulletinComplet).length
  return { tous: evaluations.length, complets, incomplets: evaluations.length - complets }
}

/** Libellé d'un champ de l'historique ; « presence:<id> » → « Présence ». */
export function libelleChampHistorique(champ: string): string {
  if (champ.startsWith("presence:")) return "Présence"
  return LIBELLES_CHAMPS[champ] ?? champ
}

export function tonMention(mention: string | null | undefined): StatusTone {
  if (!mention) return "neutral"
  if (mention === "Insuffisant") return "danger"
  if (mention === "Passable") return "warning"
  return "success"
}

/** Note saisie au back-office : par demi-point (0, 0,5…20) pour le test d'entrée, 2 décimales au plus sinon. */
export function lireNote(texte: string, { demiPoint = false }: { demiPoint?: boolean } = {}): number | null {
  const brut = texte.trim().replace(",", ".")
  if (!brut || !/^\d{1,2}([.]\d{1,2})?$/.test(brut)) return null
  const valeur = Number(brut)
  if (valeur < 0 || valeur > 20) return null
  if (demiPoint && !Number.isInteger(valeur * 2)) return null
  return valeur
}

/** Taux de présence d'une séance (0 si personne n'est attendu). */
export const tauxSeance = (s: Pick<Seance, "presents" | "attendus">) =>
  s.attendus ? Math.round((100 * s.presents) / s.attendus) : 0

/** Feuille de séance en CSV (séparateur « ; », champs protégés contre l'injection de formules). */
export function feuilleCsv(feuille: FeuilleSeance): string {
  const lignes = [["Matricule", "Nom", "Prénom", "Niveau", "Statut", "Heure du scan", "Motif"].join(";")]
  const heure = (iso?: string) =>
    iso ? new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : ""
  const ajouter = (p: PersonneSeance, statut: string) => lignes.push([
    p.matricule, p.nom, p.prenom, p.niveau ?? "", statut, statut === "Présent" ? heure(p.scanne_le) : "",
    p.motif ?? "",
  ].map(champCsv).join(";"))
  feuille.liste_presents.forEach((p) => ajouter(p, "Présent"))
  feuille.liste_justifies.forEach((p) => ajouter(p, "Absence justifiée"))
  feuille.liste_absents.forEach((p) => ajouter(p, "Absent"))
  return lignes.join("\r\n")
}

/** Nom de fichier de la feuille : presences_2026-12-24_matin_cours-de-fiqh.csv */
export function nomFichierFeuille(feuille: Pick<Seance, "date" | "creneau" | "libelle">): string {
  const slug = feuille.libelle.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "seance"
  return `presences_${feuille.date.slice(0, 10)}_${feuille.creneau}_${slug}.csv`
}

type PageEvaluations = { total: number; data: LigneEvaluation[] }

/** Toutes les lignes du tableau des évaluations (500 au plus par page côté serveur). */
export async function toutesLesEvaluations(
  lister: (params: { page: number; limit: number }) => Promise<PageEvaluations>,
): Promise<LigneEvaluation[]> {
  const lignes: LigneEvaluation[] = []
  for (let page = 1; ; page++) {
    const { total, data } = await lister({ page, limit: 500 })
    lignes.push(...data)
    if (data.length === 0 || lignes.length >= total) return lignes
  }
}
