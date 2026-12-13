// Filtrage du tableau des notes (Scientifique) : recherche commune (chaque mot, casse, accents et ordre ignorés,
// comme Séminaristes, Notes et Bulletins) et évaluation. Testé par tests/notes.test.mjs.
// Opère sur les lignes déjà chargées : rien n'est envoyé ni stocké.
import { matchesSearch } from "./table"

/** Valeur « toutes les évaluations » du filtre. */
export const TOUTES_EVALUATIONS = "toutes"

export interface NoteFiltrable {
  matricule: string
  nom_seminariste?: string | null
  prenom_seminariste?: string | null
  libelle: string | null
}

export function filtrerNotes<T extends NoteFiltrable>(notes: T[], recherche: string, libelle: string): T[] {
  return notes.filter(
    (note) =>
      matchesSearch(recherche, [note.nom_seminariste, note.prenom_seminariste, note.matricule]) &&
      (libelle === TOUTES_EVALUATIONS || note.libelle === libelle)
  )
}
