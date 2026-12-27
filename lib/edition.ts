// Données de l'édition du séminaire, utilisées par les documents, le tableau de bord et le code de l'édition courante
// (lib/api.ts).
//
// Depuis le 2026-12-15, le super_admin modifie ces valeurs sur la page « Paramètres de l'édition » : l'API les
// enregistre et lib/parametres-edition.ts les applique ici (appliquerParametres). VALEURS n'est plus que le repli
// (API injoignable, aucune valeur connue) ; seuls `annee` et `anneeScolaire` restent propres au code.
// Valeurs publiques (imprimées ou affichées), jamais de secret.
//
// Ce module n'importe rien : lib/api.ts peut le lire sans dépendance circulaire.

/** « 0142080537 » → « 01 42 08 05 37 » */
export const formaterTelephone = (numero: string) => numero.replace(/\D/g, "").replace(/(\d{2})(?=\d)/g, "$1 ")

/** Numéros de l'organisation sur une ligne, comme imprimés sur les badges et les reçus. */
export const texteTelephones = (numeros: readonly string[]) => numeros.map(formaterTelephone).join(" / ")

const VALEURS = {
  /** Nom officiel du séminaire */
  nomOfficiel: "Séminaire Intercommunal de Formation Islamique et Managériale",
  /** Libellé, ex. « 7ème édition » */
  libelle: "8ème édition",
  /** Numéro imprimé, ex. « 7.0 » */
  version: "8.0",
  /** Année de l'édition ; donne aussi le code de l'édition courante (ANNOUR26) dans lib/api.ts. Propre au code. */
  annee: "2026",
  /** Période en toutes lettres, ex. « 20 au 25 décembre 2025 » */
  dates: "23 au 29 décembre 2026",
  /** Date de clôture (signature des certificats), ex. « 25 décembre 2025 » */
  dateCloture: "29 décembre 2026",
  /** Lieu (ville ou commune), précédé de « à » sur les anciens certificats */
  lieu: "Bingerville",
  /** Ville de signature */
  ville: "Bingerville",
  /**
   * Établissement d'accueil, imprimé dans le texte des diplômes (« au … », 2026-12-26). Propre au code tant que les
   * Paramètres de l'édition n'ont pas de champ dédié : le champ « Lieu » (ville) est aussi repris par le site public
   * (« à {lieu} »). Vide : le texte revient à « à {ville} ».
   */
  etablissement: "Lycée Mamie Houphouët Faitai de Bingerville",
  /** Accueil, ex. « Samedi 20 décembre à partir de 14h00 » */
  arrivee: "Mercredi 23 décembre à partir de 14h00",
  /**
   * Clé de l'année des bulletins côté serveur (champ annee_scolaire) : doit rester identique pendant toute
   * l'édition, sinon les rangs sont calculés séparément. Propre au code.
   */
  anneeScolaire: "AnNour26",
  /** Thème, ligne principale (diplômes) */
  theme: "Le transfert entre générations à l’épreuve du temps",
  /** Thème, seconde ligne (facultative) */
  themeSousTitre: "Pérenniser l’héritage de l’AEEMCI",
  /** Organisation (en-tête des diplômes) */
  organisation: "AEEMCI · Sous-comités Cocody I & Bingerville",
  /** Nom du signataire des diplômes, certificats et bulletins */
  signataireNom: "Cissé Bema",
  /** Titre du signataire */
  signataireTitre: "Le Président du Sous-comité de Bingerville",
  /** Téléphones de l'organisation : verso des badges (ligne de 84 mm au plus) et pied des reçus */
  telAccueil: texteTelephones(["0142080537", "0574416529", "0787944973"]),
  /** Mention sous « An-Nour » dans la barre du haut du back-office (guide de refonte § 4 ; modifiable dans les
   *  Paramètres de l'édition une fois le champ ajouté à l'API) */
  mentionBackoffice: "Séminaire & Formation",
  /** Adresse du site public imprimée sur les badges et les reçus */
  site: "annour.ci",
}

export type Edition = Readonly<typeof VALEURS>

/**
 * Valeurs en lecture seule, typées `string` (et non littérales). L'objet est mis à jour sur place : le lire au moment
 * d'imprimer. Dans un composant, utiliser le hook useEdition (hooks/use-edition.ts), qui provoque un nouveau rendu.
 */
export const EDITION: Edition = VALEURS

/** Réponse de GET /editions/parametres (null : valeur jamais renseignée pour cette édition). */
export interface ParametresEdition {
  code: string
  annee: number
  nom_officiel: string | null
  numero: string | null
  libelle_affiche: string | null
  theme: string | null
  sous_theme: string | null
  date_debut: string | null
  date_fin: string | null
  heure_arrivee: string | null
  lieu: string | null
  ville_signature: string | null
  organisation: string | null
  signataire_nom: string | null
  signataire_titre: string | null
  telephones: string[]
  site: string | null
  /** Texte sous « An-Nour » dans la barre du back-office (refonte, partie 6) ; absent d'une API antérieure. */
  mention_backoffice?: string | null
  dates: string | null
  periode_longue: string | null
  date_cloture: string | null
  arrivee: string | null
  nombre_jours: number | null
  version: string | null
}

let instantane: Edition = Object.freeze({ ...VALEURS })
const abonnes = new Set<() => void>()

/** Copie figée des valeurs, remplacée à chaque modification (useSyncExternalStore). */
export const instantaneEdition = () => instantane

export function abonnerEdition(rappel: () => void): () => void {
  abonnes.add(rappel)
  return () => { abonnes.delete(rappel) }
}

/**
 * Applique les paramètres reçus de l'API. Ignorés s'ils concernent une autre édition que celle du code. Une valeur
 * absente garde la précédente : jamais de document avec un champ vide. Seul le sous-thème peut être retiré.
 */
export function appliquerParametres(p: ParametresEdition): boolean {
  if (String(p?.annee) !== VALEURS.annee) return false
  const recues: Partial<Record<keyof typeof VALEURS, string | null>> = {
    nomOfficiel: p.nom_officiel, libelle: p.libelle_affiche, version: p.numero, dates: p.dates,
    dateCloture: p.date_cloture, lieu: p.lieu, ville: p.ville_signature, arrivee: p.arrivee, theme: p.theme,
    organisation: p.organisation, signataireNom: p.signataire_nom, signataireTitre: p.signataire_titre,
    telAccueil: Array.isArray(p.telephones) ? texteTelephones(p.telephones) : null, site: p.site,
    mentionBackoffice: p.mention_backoffice,
  }
  for (const [cle, valeur] of Object.entries(recues)) {
    if (typeof valeur === "string" && valeur.trim()) VALEURS[cle as keyof typeof VALEURS] = valeur
  }
  VALEURS.themeSousTitre = p.sous_theme ?? ""
  instantane = Object.freeze({ ...VALEURS })
  abonnes.forEach((rappel) => rappel())
  return true
}

export type TypeDocument = "badges" | "diplomes" | "bulletins"

/** Champs obligatoires par type de document (clé de EDITION → libellé affiché si le champ est vide). */
const CHAMPS_DOCUMENTS: Record<TypeDocument, ReadonlyArray<[keyof Edition, string]>> = {
  badges: [["telAccueil", "Téléphones"]],
  diplomes: [
    ["theme", "Thème"],
    ["organisation", "Organisation"],
    ["signataireNom", "Nom du signataire"],
    ["signataireTitre", "Titre du signataire"],
  ],
  bulletins: [["signataireNom", "Nom du signataire"], ["signataireTitre", "Titre du signataire"]],
}

/** Libellés des champs obligatoires vides pour générer ce type de document (liste vide : génération possible). */
export function champsDocumentsManquants(
  type: TypeDocument,
  edition: Partial<Record<keyof Edition, string>> = EDITION,
): string[] {
  return CHAMPS_DOCUMENTS[type].filter(([cle]) => !edition[cle]?.trim()).map(([, libelle]) => libelle)
}

/** Texte sans accents pour les PDF dont la mise en page historique n'en utilise pas. */
export const sansAccents = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "")
