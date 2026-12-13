// F-Q3 : données de l'édition du séminaire, utilisées par les certificats, bulletins, badges, fiches PDF et le code
// de l'édition courante (lib/api.ts). SOURCE UNIQUE : pour une nouvelle édition, modifier ce seul objet, puis
// commit et redéploiement. Aucune variable d'environnement (supprimées le 2026-12-13). Valeurs publiques
// (imprimées ou affichées), jamais de secret.
//
// Ce module n'importe rien : lib/api.ts peut le lire sans dépendance circulaire.

const VALEURS = {
  /** Numéro d'édition, ex. « 7 » */
  numero: "8",
  /** Libellé, ex. « 7ème édition » */
  libelle: "8ème édition",
  /** Version courte affichée sous le titre de la fiche d'inscription, ex. « 7.0 » */
  version: "8.0",
  /** Année de l'édition, ex. « 2025 » ; donne aussi le code de l'édition courante (ANNOUR26) dans lib/api.ts */
  annee: "2026",
  /** Période en toutes lettres, ex. « 20 au 25 décembre 2025 » */
  dates: "23 au 29 décembre 2026",
  /** Date de clôture (signature des certificats), ex. « 25 décembre 2025 » */
  dateCloture: "29 décembre 2026",
  /**
   * Lieu, précédé de « au » sur les certificats (« … du 23 au 29 décembre 2026 au <lieu> ») : nom de
   * l'établissement, ex. « Lycée Moderne de Cocody ». 2026 : à Bingerville, établissement À CONFIRMER.
   */
  lieu: "Lycée Moderne de Cocody",
  /** Ville de signature, ex. « Cocody » */
  ville: "Bingerville",
  /** Accueil, ex. « Samedi 20 décembre à partir de 14h00 » */
  arrivee: "Mercredi 23 décembre à partir de 14h00",
  /** Contacts de l'organisation imprimés sur la fiche d'inscription */
  contacts: "+225 0545844135 / +225 0142080535 / +225 0787944973",
  /**
   * Clé de l'année des bulletins côté serveur (champ annee_scolaire) : doit rester identique pendant toute
   * l'édition, sinon les rangs sont calculés séparément. Valeur par défaut du serveur : « AnNour25 ».
   */
  anneeScolaire: "AnNour26",
  /** Année scolaire affichée sur les bulletins, ex. « 2024-2025 » */
  anneeScolaireLibelle: "2025-2026",
  // Badges et diplômes (lot 6) : textes dessinés sur les fonds neutres. Laisser "" tant qu'une valeur n'est pas
  // connue : la génération est alors refusée (champsDocumentsManquants) plutôt que d'imprimer un texte provisoire.
  /** Thème, ligne principale (diplômes) */
  theme: "Le transfert entre générations à l’épreuve du temps",
  /** Thème, seconde ligne (facultative) */
  themeSousTitre: "Pérenniser l’héritage de l’AEEMCI",
  /** Organisation (en-tête des diplômes). 2026 : À CONFIRMER */
  organisation: "AEEMCI · Sous-comités Cocody I & Bingerville",
  /** Nom du signataire des diplômes */
  signataireNom: "Cheick Savadogo",
  /** Titre du signataire */
  signataireTitre: "Le Président du Sous-comité de Bingerville",
  /** Téléphone(s) de l'accueil, imprimés au verso des badges sous le libellé (ligne de 80 mm au plus) */
  telAccueil: "+225 01 42 080 537 / +225 05 74 416 529 / +225 07 87 944 973",
}

/** Valeurs en lecture seule, typées `string` (et non littérales) : le code ne dépend pas de la valeur courante. */
export const EDITION: Readonly<typeof VALEURS> = VALEURS

export type Edition = typeof EDITION

/** Champs obligatoires par type de document (clé de EDITION → libellé affiché si le champ est vide). */
const CHAMPS_DOCUMENTS: Record<"badges" | "diplomes", ReadonlyArray<[keyof Edition, string]>> = {
  badges: [["telAccueil", "Téléphone de l'accueil"]],
  diplomes: [
    ["theme", "Thème"],
    ["organisation", "Organisation"],
    ["signataireNom", "Nom du signataire"],
    ["signataireTitre", "Titre du signataire"],
  ],
}

/** Libellés des champs obligatoires vides pour générer ce type de document (liste vide : génération possible). */
export function champsDocumentsManquants(
  type: "badges" | "diplomes",
  edition: Partial<Record<keyof Edition, string>> = EDITION,
): string[] {
  return CHAMPS_DOCUMENTS[type].filter(([cle]) => !edition[cle]?.trim()).map(([, libelle]) => libelle)
}

/** Adresse du site public imprimée sur les badges (domaine de production depuis 2026-11). */
export const SITE_PUBLIC = "annour.ci"

/** Texte sans accents pour les PDF dont la mise en page historique n'en utilise pas. */
export const sansAccents = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "")
