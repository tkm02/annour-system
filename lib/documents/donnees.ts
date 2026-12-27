// Préparation des données des badges et diplômes à partir des listes de l'API (lot 6). Logique pure, sans valeur
// inventée : une donnée absente donne une tuile non dessinée et un « manque » signalé avant génération.
// Testé par tests/documents.test.mjs (données fictives).
import { niveauSeminaire } from "../niveaux"
import { qualiteLabel } from "../recensement-co"
import type { ProfilCode, ProfilDiplome } from "./profils"

/** Tuile d'information d'un badge (libellé, valeur, couleur de pastille facultative). */
export interface Tuile {
  libelle: string
  valeur: string
  couleur?: string
}

export interface BadgeDonnees {
  /** Clé de sélection (matricule, identifiant API…) */
  cle: string
  profil: ProfilCode
  nom: string
  prenoms: string
  /** Texte du QR code et identifiant imprimé */
  identifiant: string
  photoUrl?: string | null
  /** « contain » : image entière sur fond blanc (logo d'exposant) ; « cover » par défaut (photo d'identité) */
  photoMode?: "cover" | "contain"
  /** Sexe enregistré (« M », « F ») : avatar gris si la photo manque (lib/silhouettes.ts) ; absent = silhouette neutre */
  sexe?: string | null
  tuiles: Tuile[]
  /** Visiteurs : numéro imprimé en grand */
  numero?: string
  /** Visiteur vierge : numéro seul */
  vierge?: boolean
  /** Groupe d'impression (niveau, dortoir, commission…) */
  groupe?: string
  /**
   * Informations manquantes (colonne « À compléter » avant génération). Une photo absente n'en fait pas partie :
   * l'avatar gris selon le sexe est la photo par défaut des badges (décision du 2026-12-13).
   */
  manques: string[]
}

export interface DiplomeDonnees {
  cle: string
  profil: ProfilDiplome
  /** Sous-titre sous le titre du fond (« de fin de séminaire — … ») */
  sousTitre: string
  /** Nom complet imprimé (« Prénoms NOM ») */
  nom: string
  /** Texte du diplôme : HTML limité à <b>…</b> */
  texte: string
  mention?: string | null
  groupe?: string
  manques: string[]
}

/** Textes de l'édition utilisés dans les textes des diplômes. */
export interface EditionTextes {
  version: string
  dates: string
  ville: string
  /** Établissement d'accueil (lib/edition.ts) ; absent ou vide : « à {ville} » */
  etablissement?: string
}

/** Lieu du séminaire dans le texte des diplômes : « au Lycée … de Bingerville », sinon « à Bingerville ». */
export function aLieu(ed: EditionTextes): string {
  const etablissement = propre(ed.etablissement)
  return etablissement ? `au ${etablissement}` : `à ${propre(ed.ville)}`
}

// ---------- Sources (sous-ensembles des types de lib/api.ts) ----------

export interface SeminaristeSource {
  matricule: string
  nom: string
  prenom: string
  niveau?: string | null
  dortoir?: string | null
  dortoir_code?: string | null
  photo_url?: string | null
  /** B-43 : photo envoyée par la famille (formulaire public), à vérifier avant l'impression */
  photo_a_verifier?: boolean
  sexe?: string | null
}

export interface MembreCOSource {
  id: string
  nom: string
  prenoms: string
  photo_url?: string | null
  sexe?: string | null
  commission?: string | null
  qualite?: string | null
}

export interface PersonneSource {
  id: string
  nom: string
  prenoms?: string | null
  prenom?: string | null
}

export interface FormateurSource extends PersonneSource {
  titre?: string | null
  module?: string | null
  photo_url?: string | null
}

export interface ReservationStandSource {
  id: string
  reference: string
  nom_prenoms: string
  entreprise: string
  logo_url?: string | null
  stands_attribues: string[]
  sexe?: string | null
  exposant2_nom_prenoms?: string | null
  exposant2_sexe?: string | null
  badges_supplementaires: number
}

// ---------- Outils ----------

/** Texte nettoyé : espaces normalisés, chevrons retirés (le texte des diplômes est un HTML limité à <b>). */
export function propre(valeur: string | null | undefined): string {
  return (valeur ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim()
}

/** Code d'édition (ex. « ANNOUR26 ») à partir de l'année (« 2026 »). */
export const codeEditionAnnee = (annee: string) => `ANNOUR${annee.slice(-2)}`

const suffixe = (id: string) => id.slice(-6).toUpperCase()

/** Vrai pour un séminariste d'un dortoir de la Pépinière (codes PEPINIERE-G / PEPINIERE-F). */
export function estPepiniere(s: Pick<SeminaristeSource, "dortoir_code" | "dortoir">): boolean {
  if ((s.dortoir_code ?? "").toUpperCase().startsWith("PEPINIERE")) return true
  return /p[ée]pini[èe]re/i.test(s.dortoir ?? "")
}

const nomComplet = (prenoms: string, nom: string) => [propre(prenoms), propre(nom).toUpperCase()].filter(Boolean).join(" ")

// ---------- Badges ----------

/** Badge d'un séminariste : profil Pépinière (dortoir seul) ou séminariste (niveau + dortoir). QR = matricule. */
export function badgeSeminariste(s: SeminaristeSource): BadgeDonnees {
  const pep = estPepiniere(s)
  const dortoir = propre(s.dortoir)
  const niveau = pep ? undefined : niveauSeminaire(s.niveau)
  const tuiles: Tuile[] = []
  const manques: string[] = []
  if (!pep) {
    if (niveau) tuiles.push({ libelle: "Niveau", valeur: niveau.libelle, couleur: niveau.couleur })
    else manques.push("niveau")
  }
  if (dortoir) tuiles.push({ libelle: "Dortoir", valeur: dortoir })
  else manques.push("dortoir")
  if (s.photo_url && s.photo_a_verifier) manques.push("photo")
  return {
    cle: s.matricule,
    profil: pep ? "pep" : "sem",
    nom: propre(s.nom),
    prenoms: propre(s.prenom),
    identifiant: s.matricule,
    photoUrl: s.photo_url || null,
    sexe: s.sexe ?? null,
    tuiles,
    groupe: pep ? dortoir || "Sans dortoir" : niveau?.libelle ?? "Non classé",
    manques,
  }
}

/** Identifiant d'un membre du CO, identique à la référence calculée par l'API (`CO-{EDITION}-{6 derniers}`). */
export const identifiantCO = (id: string, edition: string) => `CO-${edition}-${suffixe(id)}`

export function badgeMembreCO(p: MembreCOSource, edition: string): BadgeDonnees {
  const commission = propre(p.commission)
  const qualite = p.qualite ? propre(qualiteLabel(p.qualite)) : ""
  const tuiles: Tuile[] = []
  const manques: string[] = []
  if (commission) tuiles.push({ libelle: "Commission", valeur: commission })
  else manques.push("commission")
  if (qualite) tuiles.push({ libelle: "Qualité", valeur: qualite })
  return {
    cle: p.id,
    profil: "co",
    nom: propre(p.nom),
    prenoms: propre(p.prenoms),
    identifiant: identifiantCO(p.id, edition),
    photoUrl: p.photo_url || null,
    sexe: p.sexe ?? null,
    tuiles,
    groupe: commission || "Sans commission",
    manques,
  }
}

/**
 * Badge formateur : titre devant les prénoms (« Dr Moussa »), module enseigné, photo facultative. Le sexe n'est pas
 * enregistré pour les formateurs : silhouette masculine si la photo manque (décision du 2026-12-09).
 */
export function badgeFormateur(f: FormateurSource, edition: string): BadgeDonnees {
  const moduleEnseigne = propre(f.module)
  return {
    cle: f.id,
    profil: "for",
    nom: propre(f.nom),
    prenoms: [propre(f.titre), propre(f.prenoms ?? f.prenom)].filter(Boolean).join(" "),
    identifiant: `FORM-${edition}-${suffixe(f.id)}`,
    photoUrl: f.photo_url || null,
    sexe: "M",
    tuiles: moduleEnseigne ? [{ libelle: "Module", valeur: moduleEnseigne }] : [],
    groupe: moduleEnseigne || "Sans module",
    manques: moduleEnseigne ? [] : ["module"],
  }
}

/** Suffixe d'une référence de stand (STAND-ANNOUR26-XXXXXX → XXXXXX). */
const suffixeReference = (reference: string) => reference.split("-").pop() ?? reference

/** Numéros de stand imprimés (« A1, A2 »). */
export const numerosStand = (r: Pick<ReservationStandSource, "stands_attribues">) => (r.stands_attribues ?? []).join(", ")

/**
 * Badges d'une réservation validée : un badge nominatif par exposant de l'offre (titulaire, puis second exposant du
 * grand stand ; logo de l'enseigne), puis `badges_supplementaires` badges non nominatifs « Exposant », numérotés
 * (décisions du 2026-12-04 et du 2026-12-07). Sans logo : silhouette selon le sexe de l'exposant, neutre pour les
 * badges non nominatifs (décision du 2026-12-09).
 */
export function badgesExposant(r: ReservationStandSource, edition: string): BadgeDonnees[] {
  const enseigne = propre(r.entreprise)
  const stands = numerosStand(r)
  const base = `EXP-${edition}-${suffixeReference(r.reference)}`
  const tuiles: Tuile[] = [
    ...(stands ? [{ libelle: stands.includes(",") ? "Stands" : "Stand", valeur: stands }] : []),
    { libelle: "Enseigne", valeur: enseigne },
  ]
  const commun = {
    profil: "exp" as const, photoUrl: r.logo_url || null, photoMode: "contain" as const, tuiles,
    groupe: stands || "Sans stand", manques: [...(stands ? [] : ["stand"]), ...(r.logo_url ? [] : ["logo"])],
  }
  const nombre = Math.max(0, r.badges_supplementaires || 0)
  const second = propre(r.exposant2_nom_prenoms)
  return [
    { ...commun, cle: `${r.id}-titulaire`, nom: propre(r.nom_prenoms), prenoms: "Titulaire du stand", identifiant: base, sexe: r.sexe ?? null },
    ...(second ? [{ ...commun, cle: `${r.id}-exposant2`, nom: second, prenoms: "Exposant", identifiant: `${base}-E2`, sexe: r.exposant2_sexe ?? null }] : []),
    ...Array.from({ length: nombre }, (_, i) => ({
      ...commun,
      cle: `${r.id}-${i + 1}`,
      nom: enseigne,
      prenoms: `Exposant · badge ${i + 1} / ${nombre}`,
      identifiant: `${base}-${String(i + 1).padStart(2, "0")}`,
    })),
  ]
}

/** Numéro de visiteur sur 3 chiffres au moins. */
export const numeroVisiteur = (n: number) => String(n).padStart(3, "0")

/** Badge visiteur nominatif : numéro, nom et prénoms seulement (décision Q16). */
export function badgeVisiteur(v: PersonneSource, numero: number, edition: string): BadgeDonnees {
  const num = numeroVisiteur(numero)
  return {
    cle: v.id,
    profil: "vis",
    nom: propre(v.nom),
    prenoms: propre(v.prenom ?? v.prenoms),
    identifiant: `VIS-${edition}-${num}`,
    tuiles: [],
    numero: num,
    groupe: "Visiteurs",
    manques: [],
  }
}

/** Série de badges visiteurs vierges numérotés de `debut` à `fin` inclus (bornée à 500). */
export function badgesVisiteursVierges(debut: number, fin: number, edition: string): BadgeDonnees[] {
  const a = Math.max(1, Math.floor(debut))
  const b = Math.min(Math.floor(fin), a + 499)
  const out: BadgeDonnees[] = []
  for (let n = a; n <= b; n++) {
    const num = numeroVisiteur(n)
    out.push({
      cle: `vierge-${num}`, profil: "vis", nom: "", prenoms: "", identifiant: `VIS-${edition}-${num}`,
      tuiles: [], numero: num, vierge: true, groupe: "Visiteurs (vierges)", manques: [],
    })
  }
  return out
}

// ---------- Diplômes ----------

export function diplomeSeminariste(s: SeminaristeSource, ed: EditionTextes): DiplomeDonnees {
  const pep = estPepiniere(s)
  const nom = nomComplet(s.prenom, s.nom)
  if (pep) {
    return {
      cle: s.matricule, profil: "pep", sousTitre: "de la Pépinière", nom, groupe: propre(s.dortoir) || "Pépinière",
      texte: `pour sa participation assidue aux activités éducatives et spirituelles de la <b>Pépinière</b> du <b>Séminaire An-Nour ${propre(ed.version)}</b>, du ${propre(ed.dates)} ${aLieu(ed)}. Qu’Allah bénisse son parcours.`,
      manques: [],
    }
  }
  const niveau = niveauSeminaire(s.niveau)
  return {
    cle: s.matricule,
    profil: "sem",
    sousTitre: niveau ? `de fin de séminaire — ${niveau.valeur}` : "de fin de séminaire",
    nom,
    texte: `pour avoir suivi avec assiduité la formation islamique et managériale du <b>Séminaire An-Nour ${propre(ed.version)}</b>, tenue du <b>${propre(ed.dates)}</b> ${aLieu(ed)}${niveau ? `, au niveau <b>${niveau.libelle}</b>` : ""}.`,
    groupe: niveau?.libelle ?? "Non classé",
    manques: niveau ? [] : ["niveau"],
  }
}

export function diplomeMembreCO(p: MembreCOSource, ed: EditionTextes): DiplomeDonnees {
  const commission = propre(p.commission)
  const qualite = p.qualite ? propre(qualiteLabel(p.qualite)) : ""
  let role: string
  if (qualite && commission) role = `en qualité de <b>${qualite}</b> au sein de la commission <b>${commission}</b>`
  else if (commission) role = `en qualité de <b>${commission}</b>`
  else role = "au sein du <b>Comité d’organisation</b>"
  return {
    cle: p.id,
    profil: "co",
    sousTitre: "de reconnaissance",
    nom: nomComplet(p.prenoms, p.nom),
    texte: `pour son engagement exemplaire ${role} lors du <b>Séminaire An-Nour ${propre(ed.version)}</b>, du ${propre(ed.dates)}. Qu’Allah récompense ses efforts.`,
    groupe: commission || "Sans commission",
    manques: commission ? [] : ["commission"],
  }
}

export function diplomeFormateur(f: FormateurSource, ed: EditionTextes): DiplomeDonnees {
  const moduleEnseigne = propre(f.module)
  const role = moduleEnseigne ? `<b>formateur du module « ${moduleEnseigne} »</b>` : "<b>formateur</b>"
  return {
    cle: f.id,
    profil: "for",
    sousTitre: "d’honneur",
    nom: [propre(f.titre), nomComplet(f.prenoms ?? f.prenom ?? "", f.nom)].filter(Boolean).join(" "),
    texte: `pour sa précieuse contribution en tant que ${role} au <b>Séminaire An-Nour ${propre(ed.version)}</b>, du ${propre(ed.dates)} ${aLieu(ed)}. Que ce savoir partagé soit une aumône continue.`,
    groupe: moduleEnseigne || "Sans module",
    manques: moduleEnseigne ? [] : ["module"],
  }
}

/**
 * Certificats de participation d'une réservation de stand validée : un par exposant de l'offre (titulaire, puis second
 * exposant du grand stand), décision du 2026-12-07.
 */
export function diplomesExposant(r: ReservationStandSource, ed: EditionTextes): DiplomeDonnees[] {
  const stands = numerosStand(r)
  const texte = `pour sa participation en qualité d’<b>exposant</b>, au stand <b>« ${propre(r.entreprise)} »</b>, lors du <b>Séminaire An-Nour ${propre(ed.version)}</b>, du ${propre(ed.dates)} ${aLieu(ed)}. Qu’Allah bénisse son commerce.`
  const commun = { profil: "exp" as const, sousTitre: "de participation", texte, groupe: stands || "Sans stand", manques: [] }
  const second = propre(r.exposant2_nom_prenoms)
  return [
    { ...commun, cle: r.id, nom: propre(r.nom_prenoms) },
    ...(second ? [{ ...commun, cle: `${r.id}-exposant2`, nom: second }] : []),
  ]
}

// ---------- Regroupement et fichiers ----------

/** Trie par groupe puis par nom (ordre français), sans modifier la liste d'origine. */
export function trierParGroupe<T extends { groupe?: string; nom: string; prenoms?: string }>(liste: readonly T[]): T[] {
  const cmp = (a = "", b = "") => a.localeCompare(b, "fr", { sensitivity: "base" })
  return [...liste].sort((a, b) => cmp(a.groupe, b.groupe) || cmp(a.nom, b.nom) || cmp(a.prenoms, b.prenoms))
}

/** Groupes consécutifs d'une liste triée : [groupe, éléments][]. */
export function groupes<T extends { groupe?: string }>(liste: readonly T[]): Array<[string, T[]]> {
  const out: Array<[string, T[]]> = []
  for (const el of liste) {
    const g = el.groupe ?? ""
    if (out.length && out[out.length - 1][0] === g) out[out.length - 1][1].push(el)
    else out.push([g, [el]])
  }
  return out
}

/** Fragment de nom de fichier : minuscules, sans accents ni caractères spéciaux. */
export function slug(texte: string): string {
  return texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
}

/** Nom de fichier, ex. badges-seminaristes-secondaire-a-2026-12-04.pdf */
export function nomFichier(type: "badges" | "diplomes", profil: string, groupe: string | null, date = new Date()): string {
  const jour = date.toISOString().slice(0, 10)
  return [type, slug(profil), groupe ? slug(groupe) : null, jour].filter(Boolean).join("-") + ".pdf"
}
