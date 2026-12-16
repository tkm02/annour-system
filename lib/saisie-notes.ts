// Saisie des notes par niveau : seules les cellules modifiées partent au serveur (création si la note n'existe pas,
// modification sinon), et chaque échec est rapporté. Logique pure, testée par tests/saisie-notes.test.mjs.
import { lireNote } from "./evaluations"

export interface NoteExistante {
  id: string
  matricule: string
  libelle: string | null
  note: number
}

/** matricule → libellé → dernière note enregistrée, celle qu'affiche le tableau des notes. */
export type IndexNotes = Record<string, Record<string, NoteExistante>>
/** matricule → libellé → texte tapé ; absent tant que la cellule n'a pas été touchée. */
export type Saisies = Record<string, Record<string, string>>

export interface Changement {
  matricule: string
  libelle: string
  note: number
  /** Note à modifier ; absent : note à créer. */
  id?: string
}

export interface Erreur {
  matricule: string
  libelle: string
  message: string
}

export const libelleColonne = (i: number) => `note${i}`

/** Notes indexées (de la plus ancienne à la plus récente) et nombre d'évaluations enregistrées plusieurs fois. */
export function indexerNotes(notes: readonly NoteExistante[]): { index: IndexNotes; doublons: number } {
  const index: IndexNotes = {}
  const vus = new Set<string>()
  const doubles = new Set<string>()
  for (const n of notes) {
    if (!n.libelle) continue
    const cle = `${n.matricule} ${n.libelle}`
    if (vus.has(cle)) doubles.add(cle)
    vus.add(cle)
    ;(index[n.matricule] ??= {})[n.libelle] = n
  }
  return { index, doublons: doubles.size }
}

/** Texte affiché dans une cellule : la saisie en cours, sinon la note enregistrée. */
export const valeurCellule = (saisies: Saisies, index: IndexNotes, matricule: string, libelle: string): string =>
  saisies[matricule]?.[libelle] ?? (index[matricule]?.[libelle] ? String(index[matricule][libelle].note).replace(".", ",") : "")

/** Cellules réellement modifiées, et cellules refusées (hors 0-20, ou note enregistrée effacée). */
export function analyserSaisies(saisies: Saisies, index: IndexNotes): { changements: Changement[]; erreurs: Erreur[] } {
  const changements: Changement[] = []
  const erreurs: Erreur[] = []
  for (const [matricule, cellules] of Object.entries(saisies)) {
    for (const [libelle, texte] of Object.entries(cellules)) {
      const existante = index[matricule]?.[libelle]
      if (!texte.trim()) {
        if (existante) erreurs.push({ matricule, libelle, message: "une note enregistrée ne peut pas être effacée ici" })
        continue
      }
      const note = lireNote(texte)
      if (note === null) erreurs.push({ matricule, libelle, message: "note entre 0 et 20, deux décimales au plus" })
      else if (!existante) changements.push({ matricule, libelle, note })
      else if (existante.note !== note) changements.push({ matricule, libelle, note, id: existante.id })
    }
  }
  return { changements, erreurs }
}

export interface ApiNotes {
  creer: (matricule: string, libelle: string, note: number) => Promise<NoteExistante>
  modifier: (id: string, note: number) => Promise<NoteExistante>
}

/** Envoie les changements un par un ; un échec n'arrête pas les suivants. */
export async function enregistrerChangements(
  changements: readonly Changement[], api: ApiNotes,
): Promise<{ enregistrees: NoteExistante[]; echecs: Erreur[] }> {
  const enregistrees: NoteExistante[] = []
  const echecs: Erreur[] = []
  for (const { matricule, libelle, note, id } of changements) {
    try {
      const reponse = id ? await api.modifier(id, note) : await api.creer(matricule, libelle, note)
      enregistrees.push({ id: reponse.id, matricule, libelle, note })
    } catch (err) {
      echecs.push({ matricule, libelle, message: err instanceof Error && err.message ? err.message : "enregistrement impossible" })
    }
  }
  return { enregistrees, echecs }
}
