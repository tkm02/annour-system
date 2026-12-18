// Formulaire « Paramètres de l'édition » : champs, contrôles de confort et liste des changements. L'API refait tous
// les contrôles (app/models/editions_schemas.py du Backend).
import type { SaisieParametresEdition } from "./api"
import { formaterTelephone, type ParametresEdition } from "./edition"

export const NOMBRE_TELEPHONES = 3

/** Champs texte : libellé, longueur maximale (place sur les documents), aide. */
export const CHAMPS = {
  nom_officiel: { libelle: "Nom officiel", max: 100, aide: "Diplômes, reçus, site et emails." },
  numero: { libelle: "Numéro", max: 4, aide: "Exemple : 8.0" },
  libelle_affiche: { libelle: "Libellé", max: 40, aide: "Exemple : 8ème édition" },
  theme: { libelle: "Thème", max: 90, aide: undefined },
  sous_theme: { libelle: "Sous-thème (facultatif)", max: 90, aide: undefined },
  date_debut: { libelle: "Premier jour", max: 10, aide: "Sert aussi à calculer l'âge retenu pour les tests d'entrée." },
  date_fin: { libelle: "Dernier jour", max: 10, aide: "Date de signature des diplômes et certificats." },
  heure_arrivee: { libelle: "Arrivée à partir de", max: 5, aide: "Le premier jour." },
  lieu: { libelle: "Lieu", max: 60, aide: "Ville ou commune du séminaire." },
  ville_signature: { libelle: "Ville de signature", max: 40, aide: "« Fait à … »" },
  organisation: { libelle: "Organisation", max: 80, aide: "En-tête des diplômes et pied de page du site." },
  signataire_nom: { libelle: "Nom du signataire", max: 60, aide: "Diplômes, certificats et bulletins." },
  signataire_titre: { libelle: "Titre du signataire", max: 80, aide: undefined },
  site: { libelle: "Adresse du site", max: 60, aide: "Sans https://, exemple : annour.ci" },
  mention_backoffice: {
    libelle: "Mention du back-office (facultatif)", max: 40,
    aide: "Sous « An-Nour » dans la barre du haut. Vide : « Séminaire & Formation ».",
  },
} as const

/** Champs que l'on peut laisser vides. */
const FACULTATIFS: ReadonlySet<string> = new Set(["sous_theme", "mention_backoffice"])

export type ChampTexte = keyof typeof CHAMPS
export type Formulaire = Record<ChampTexte, string> & { telephones: string[] }
export type Erreurs = Partial<Record<ChampTexte | `telephones.${number}`, string>>

const CLES = Object.keys(CHAMPS) as ChampTexte[]

export function versFormulaire(p: ParametresEdition): Formulaire {
  const textes = Object.fromEntries(CLES.map((cle) => [cle, p[cle] ?? ""])) as Record<ChampTexte, string>
  return {
    ...textes,
    telephones: Array.from({ length: NOMBRE_TELEPHONES }, (_, i) => formaterTelephone(p.telephones[i] ?? "")),
  }
}

/** 10 chiffres, indicatif +225 ou 00225 retiré ; null si le numéro n'est pas valide. */
export function normaliserTelephone(saisie: string): string | null {
  const chiffres = saisie.replace(/\D/g, "").replace(/^(00)?225(?=\d{10}$)/, "")
  return /^\d{10}$/.test(chiffres) ? chiffres : null
}

export function verifier(f: Formulaire, annee: number): Erreurs {
  const erreurs: Erreurs = {}
  for (const cle of CLES) {
    if (!FACULTATIFS.has(cle) && !f[cle].trim()) erreurs[cle] = "Ce champ est obligatoire."
  }
  if (!erreurs.numero && !/^\d{1,2}(\.\d)?$/.test(f.numero.trim())) erreurs.numero = "Format attendu : 8.0"
  if (!erreurs.date_debut && !f.date_debut.startsWith(`${annee}-`)) erreurs.date_debut = `La date doit être en ${annee}.`
  if (!erreurs.date_debut && !erreurs.date_fin && f.date_fin < f.date_debut) {
    erreurs.date_fin = "Le dernier jour doit suivre le premier."
  }
  if (!erreurs.site && /[/\s:]/.test(f.site.trim())) erreurs.site = "Adresse seule, sans https:// ni chemin."
  if (/[<>]/.test(f.mention_backoffice)) erreurs.mention_backoffice = "Les caractères < et > ne sont pas acceptés."
  const numeros = f.telephones.map((t) => t.trim())
  if (numeros.every((t) => !t)) erreurs["telephones.0"] = "Au moins un numéro est obligatoire."
  numeros.forEach((t, i) => {
    if (!t) return
    const numero = normaliserTelephone(t)
    if (!numero) erreurs[`telephones.${i}`] = "10 chiffres attendus, avec ou sans +225."
    else if (numeros.slice(0, i).some((autre) => normaliserTelephone(autre) === numero)) {
      erreurs[`telephones.${i}`] = "Ce numéro est déjà saisi."
    }
  })
  return erreurs
}

/** Corps envoyé à l'API ; à appeler après `verifier`. */
export function versSaisie(f: Formulaire, version: string | null): SaisieParametresEdition {
  const textes = Object.fromEntries(CLES.map((cle) => [cle, f[cle].trim()])) as Record<ChampTexte, string>
  return {
    ...textes,
    sous_theme: textes.sous_theme || null,
    mention_backoffice: textes.mention_backoffice || null,
    telephones: f.telephones.map(normaliserTelephone).filter((t): t is string => t !== null),
    version,
  }
}

// ===== Écran (guide des écrans métier, § 13.6) =====

export const estFacultatif = (cle: ChampTexte) => FACULTATIFS.has(cle)

/** Libellé sans « (facultatif) » : l'écran l'affiche à part (« · facultatif »). */
export const libelleCourt = (cle: ChampTexte) => CHAMPS[cle].libelle.replace(/\s*\(facultatif\)$/, "")

/** Adresse du site : le préfixe https:// (ou http://) collé est retiré, il est déjà affiché dans le champ. */
export const nettoyerSite = (saisie: string) => saisie.replace(/^\s*https?:\/\//i, "")

/** Téléphone affiché « 01 42 08 05 37 » dès qu'il est valide ; sinon la saisie telle quelle (l'erreur la signale). */
export function telephoneAffiche(saisie: string): string {
  const numero = normaliserTelephone(saisie)
  return numero ? formaterTelephone(numero) : saisie
}

/** Champs modifiés (clés), pour les pastilles « Modifié » des sections ; « telephones » pour les trois numéros. */
export function clesModifiees(avant: ParametresEdition, f: Formulaire): (ChampTexte | "telephones")[] {
  const ancien = versFormulaire(avant)
  const cles: (ChampTexte | "telephones")[] = CLES.filter((cle) => ancien[cle] !== f[cle].trim())
  const ligne = (numeros: string[]) => numeros.map((t) => normaliserTelephone(t) ?? t.trim()).filter(Boolean).join("/")
  if (ligne(ancien.telephones) !== ligne(f.telephones)) cles.push("telephones")
  return cles
}

export interface Changement { libelle: string; avant: string; apres: string }

/** Différences entre les valeurs enregistrées et la saisie, affichées avant de confirmer. */
export function changements(avant: ParametresEdition, f: Formulaire): Changement[] {
  const ancien = versFormulaire(avant)
  const liste: Changement[] = CLES.filter((cle) => ancien[cle] !== f[cle].trim())
    .map((cle) => ({ libelle: CHAMPS[cle].libelle, avant: ancien[cle], apres: f[cle].trim() }))
  const ligne = (numeros: string[]) =>
    numeros.filter((t) => t.trim()).map((t) => formaterTelephone(normaliserTelephone(t) ?? t)).join(" / ")
  if (ligne(ancien.telephones) !== ligne(f.telephones)) {
    liste.push({ libelle: "Téléphones", avant: ligne(ancien.telephones), apres: ligne(f.telephones) })
  }
  return liste
}

/** Libellé d'un champ de l'historique (« signataire_nom » → « Nom du signataire »). */
export const libelleChamp = (champ: string) =>
  champ === "telephones" ? "Téléphones" : (CHAMPS[champ as ChampTexte]?.libelle ?? champ)
