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
  tuiles: Tuile[]
  /** Visiteurs : numéro imprimé en grand */
  numero?: string
  /** Visiteur vierge : numéro seul */
  vierge?: boolean
  /** Groupe d'impression (niveau, dortoir, commission…) */
  groupe?: string
  /** Informations manquantes (affichées avant génération) */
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
}

export interface MembreCOSource {
  id: string
  nom: string
  prenoms: string
  photo_url?: string | null
  commission?: string | null
  qualite?: string | null
}

export interface PersonneSource {
  id: string
  nom: string
  prenoms?: string | null
  prenom?: string | null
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
  if (!s.photo_url) manques.push("photo")
  return {
    cle: s.matricule,
    profil: pep ? "pep" : "sem",
    nom: propre(s.nom),
    prenoms: propre(s.prenom),
    identifiant: s.matricule,
    photoUrl: s.photo_url || null,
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
  if (!p.photo_url) manques.push("photo")
  return {
    cle: p.id,
    profil: "co",
    nom: propre(p.nom),
    prenoms: propre(p.prenoms),
    identifiant: identifiantCO(p.id, edition),
    photoUrl: p.photo_url || null,
    tuiles,
    groupe: commission || "Sans commission",
    manques,
  }
}

/** Badge formateur (données actuelles de l'API : nom et prénoms ; module et photo arriveront avec l'étape 6.5). */
export function badgeFormateur(f: PersonneSource, edition: string): BadgeDonnees {
  return {
    cle: f.id,
    profil: "for",
    nom: propre(f.nom),
    prenoms: propre(f.prenoms ?? f.prenom),
    identifiant: `FORM-${edition}-${suffixe(f.id)}`,
    photoUrl: null,
    tuiles: [],
    groupe: "Formateurs",
    manques: [],
  }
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
      texte: `pour sa participation assidue aux activités éducatives et spirituelles de la <b>Pépinière</b> du <b>Séminaire An-Nour ${propre(ed.version)}</b>, du ${propre(ed.dates)} à ${propre(ed.ville)}. Qu’Allah bénisse son parcours.`,
      manques: [],
    }
  }
  const niveau = niveauSeminaire(s.niveau)
  return {
    cle: s.matricule,
    profil: "sem",
    sousTitre: niveau ? `de fin de séminaire — ${niveau.valeur}` : "de fin de séminaire",
    nom,
    texte: `pour avoir suivi avec assiduité la formation islamique et managériale du <b>Séminaire An-Nour ${propre(ed.version)}</b>, tenu du <b>${propre(ed.dates)}</b> à ${propre(ed.ville)}${niveau ? `, au niveau <b>${niveau.libelle}</b>` : ""}.`,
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

export function diplomeFormateur(f: PersonneSource, ed: EditionTextes): DiplomeDonnees {
  return {
    cle: f.id,
    profil: "for",
    sousTitre: "d’honneur",
    nom: nomComplet(f.prenoms ?? f.prenom ?? "", f.nom),
    texte: `pour sa précieuse contribution en tant que <b>formateur</b> au <b>Séminaire An-Nour ${propre(ed.version)}</b>, du ${propre(ed.dates)} à ${propre(ed.ville)}. Que ce savoir partagé soit une aumône continue.`,
    groupe: "Formateurs",
    manques: [],
  }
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
