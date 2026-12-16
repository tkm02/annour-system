// Chargement des paramètres de l'édition (API) : valeurs du code → dernières valeurs connues du navigateur → API.
// Une panne de l'API ne bloque rien : les documents gardent les dernières valeurs connues.
import { editionsApi } from "./api"
import { appliquerParametres, type ParametresEdition } from "./edition"

// Valeurs imprimées sur les documents uniquement : aucune donnée personnelle de séminariste, aucun secret
const CLE = "annour.parametres-edition"
const FRAICHEUR_MS = 5 * 60 * 1000
/** Attente maximale avant d'imprimer avec les dernières valeurs connues (API en veille). */
const ATTENTE_MS = 8000

let derniere = 0
let enCours: Promise<void> | null = null

function memoriser(p: ParametresEdition) {
  try {
    window.localStorage.setItem(CLE, JSON.stringify(p))
  } catch {
    // stockage indisponible : les valeurs seront relues à la prochaine ouverture
  }
}

function appliquerDernieresConnues() {
  try {
    const texte = window.localStorage.getItem(CLE)
    if (texte) appliquerParametres(JSON.parse(texte) as ParametresEdition)
  } catch {
    // valeur illisible : ignorée, l'API la remplacera
  }
}

/** Valeurs venant d'être lues ou enregistrées pour l'édition courante. */
export function retenirParametres(p: ParametresEdition) {
  if (!appliquerParametres(p)) return
  derniere = Date.now()
  memoriser(p)
}

/** Lit les paramètres si la dernière lecture date de plus de cinq minutes. Ne lève jamais d'erreur. */
export function chargerParametresEdition(): Promise<void> {
  if (derniere && Date.now() - derniere < FRAICHEUR_MS) return Promise.resolve()
  if (enCours) return enCours
  if (!derniere) appliquerDernieresConnues()
  enCours = editionsApi.lire()
    .then(retenirParametres)
    .catch(() => {})
    .finally(() => { enCours = null })
  return enCours
}

/** À attendre avant d'imprimer : paramètres à jour, ou derniers connus après quelques secondes. */
export const parametresPrets = (): Promise<void> =>
  Promise.race([chargerParametresEdition(), new Promise<void>((fin) => setTimeout(fin, ATTENTE_MS))])
