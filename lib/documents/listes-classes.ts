// Listes de classes à imprimer et afficher devant chaque classe (décision du 2026-12-24) : par niveau du séminaire
// (Pépinière à part) ou par classe de Coran. A4 portrait, chaque classe commence sur une nouvelle page, gros
// caractères lisibles de loin ; identité minimale (N°, nom, prénoms, matricule) : la feuille est affichée.
// Logique et mise en page pures, testées par tests/listes-classes-pdf.test.mjs. Données : GET /scientific/listes-classes.
import { jsPDF } from "jspdf"

import type { ListeClasse, TypeListeClasses } from "../api"
import { NIVEAUX_CORAN } from "../evaluations"
import { niveauSeminaire, NIVEAUX_SEMINAIRE } from "../niveaux"
import { GRIS, police } from "./dessin"
import { dateGeneration, lignesAjustees, segmentFichier } from "./fiches-co"
import { logoEnPng, type LogoCharge } from "./images"
import { chargerPolices, enregistrerPolices, type PolicesChargees } from "./polices"

/** Classe d'affichage de la Pépinière (même valeur que l'API : pas de test d'entrée, donc pas de niveau). */
export const PEPINIERE = "Pépinière"

const BLEU = "#004576"
const SARCELLE = "#2A665C"
const VERT = "#AACD06"
const TEXTE = "#1F2937"
const BORDURE = "#D9DEE5"

// ---------------------------------------------------------------------------
// Données : classes, libellés, tri, fichiers
// ---------------------------------------------------------------------------

/** Classes proposées dans la fenêtre, dans l'ordre de l'API (valeur envoyée, libellé affiché). */
export function classesDisponibles(type: TypeListeClasses): Array<{ valeur: string; libelle: string }> {
  if (type === "coran") return NIVEAUX_CORAN.map((c) => ({ valeur: c, libelle: c }))
  return [...NIVEAUX_SEMINAIRE.map((n) => ({ valeur: n.valeur, libelle: n.libelle })), { valeur: PEPINIERE, libelle: PEPINIERE }]
}

/** Titre affiché en gros, sous-titre (nom du mois de la classe, ou « Classe de Coran ») et couleur de la classe. */
export function titreClasse(type: TypeListeClasses, classe: string): { titre: string; sousTitre: string; couleur: string } {
  if (type === "coran") return { titre: classe, sousTitre: "Classe de Coran", couleur: SARCELLE }
  if (classe === PEPINIERE) return { titre: PEPINIERE, sousTitre: "", couleur: SARCELLE }
  const niveau = niveauSeminaire(classe)
  if (!niveau) return { titre: classe, sousTitre: "", couleur: BLEU }
  const mois = classe.includes(" - ") ? classe.slice(classe.indexOf(" - ") + 3).trim() : ""
  return { titre: niveau.libelle, sousTitre: mois, couleur: niveau.couleur }
}

const comparer = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base" })

/** Classe triée par nom, prénoms puis matricule (ordre alphabétique français, accents compris). */
export function trierClasse(liste: ListeClasse): ListeClasse {
  const seminaristes = [...liste.seminaristes].sort(
    (a, b) => comparer(a.nom, b.nom) || comparer(a.prenom, b.prenom) || comparer(a.matricule, b.matricule))
  return { ...liste, seminaristes, effectif: seminaristes.length }
}

const pluriel = (n: number, mot: string) => `${n} ${n > 1 ? `${mot}s` : mot}`

/** « 32 séminaristes » */
export const texteEffectif = (n: number) => pluriel(n, "séminariste")

/** listes_classes_niveaux_ANNOUR26.pdf, listes_classes_coran_ANNOUR26.pdf ou liste_classe_ANNOUR26_Secondaire_A….pdf */
export function nomFichierListes(edition: string | null | undefined, type: TypeListeClasses, classe?: string | null): string {
  const code = segmentFichier(edition ?? "")
  if (classe) return ["liste_classe", code, segmentFichier(classe) || "classe"].filter(Boolean).join("_") + ".pdf"
  return ["listes_classes", type === "coran" ? "coran" : "niveaux", code].filter(Boolean).join("_") + ".pdf"
}

// ---------------------------------------------------------------------------
// Mise en page (mm, A4 portrait)
// ---------------------------------------------------------------------------

export const PAGE = { largeur: 210, hauteur: 297, marge: 14 } as const

const Y_TABLEAU = 66
const H_ENTETE_TABLEAU = 9
const Y_LIGNES = Y_TABLEAU + H_ENTETE_TABLEAU
const Y_BAS = PAGE.hauteur - 16
const PADDING = 2

/** Hauteur d'une ligne : nom et prénoms en 4,2 mm (≈ 12 pt), lisibles à distance. */
export const H_LIGNE = 8.4
/** Séminaristes par page. */
export const LIGNES_PAR_PAGE = Math.floor((Y_BAS - Y_LIGNES) / H_LIGNE)

/** Pages d'une classe : au moins une. */
export const pagesClasse = (n: number) => Math.max(1, Math.ceil(n / LIGNES_PAR_PAGE))

type CleColonne = "numero" | "nom" | "prenom" | "matricule"

/** Colonnes à largeur fixe (mm) dont la somme est la largeur utile de la page. */
export const COLONNES: ReadonlyArray<{ cle: CleColonne; titre: string; largeur: number; centre?: boolean }> = [
  { cle: "numero", titre: "N°", largeur: 14, centre: true },
  { cle: "nom", titre: "Nom", largeur: 58 },
  { cle: "prenom", titre: "Prénom(s)", largeur: 70 },
  { cle: "matricule", titre: "Matricule", largeur: 40 },
]

const TAILLE_TEXTE = 4.2
const TAILLE_MIN = 3.2

/**
 * Texte sur une ligne dans `maxL` : la police est réduite jusqu'à `min` avant de tronquer par « … » (un nom affiché
 * doit rester entier autant que possible). Laisse la police réglée à la taille retenue.
 */
export function texteUneLigne(doc: jsPDF, texte: string, maxL: number, famille: string, style: string,
  taille: number, min: number, couleur: string): string {
  let t = taille
  police(doc, famille, style, t, couleur)
  while (t > min && doc.getTextWidth(texte) > maxL) {
    t = Math.max(min, t - 0.2)
    police(doc, famille, style, t, couleur)
  }
  return lignesAjustees(doc, texte, maxL, 1)[0] ?? ""
}

export interface TextesListes {
  /** ex. « An-Nour 8ème édition · 23 au 29 décembre 2026 » */
  edition: string
  /** Date et heure de génération (pied de page : « Liste arrêtée le … ») */
  genereLe: Date
}

export interface RessourcesListes {
  polices: PolicesChargees
  /** Logo An-Nour (data URL PNG) et ratio largeur / hauteur ; absent : en-tête sans logo */
  logo?: LogoCharge | null
}

/** Document PDF des listes : une section par classe, chaque classe commence sur une nouvelle page. */
export function listesClassesPDF(
  type: TypeListeClasses, listes: readonly ListeClasse[], ressources: RessourcesListes, textes: TextesListes,
): jsPDF {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true })
  enregistrerPolices(doc, ressources.polices)
  const M = PAGE.marge
  const droite = PAGE.largeur - M
  const utile = PAGE.largeur - 2 * M
  const pieds: Array<{ classe: string; page: number; pages: number }> = []

  const entete = (classe: string, effectif: number, page: number, pages: number) => {
    let x = M
    if (ressources.logo) {
      const h = 16
      const l = h * ressources.logo.ratio
      doc.addImage(ressources.logo.data, "PNG", M, 9, l, h, "logo-annour", "FAST")
      x = M + l + 4
    }
    police(doc, "Jakarta", "extrabold", 4.6, BLEU)
    doc.text("Séminaire An-Nour", x, 15.5)
    police(doc, "Jakarta", "normal", 3, GRIS)
    doc.text(lignesAjustees(doc, textes.edition, droite - x - 45, 1)[0] ?? "", x, 21)
    police(doc, "Jakarta", "semibold", 3.4, TEXTE)
    doc.text(type === "coran" ? "Liste de classe · Coran" : "Liste de classe", droite, 15.5, { align: "right" })

    doc.setFillColor(BLEU)
    doc.rect(M, 28, utile, 0.7, "F")
    doc.setFillColor(VERT)
    doc.rect(M, 28.7, 40, 0.7, "F")

    const { titre, sousTitre, couleur } = titreClasse(type, classe)
    const titreAjuste = texteUneLigne(doc, titre, utile - 60, "Jakarta", "extrabold", 12, 7, couleur)
    doc.text(titreAjuste, M, 46)
    if (sousTitre) {
      police(doc, "Jakarta", "semibold", 5, TEXTE)
      doc.text(lignesAjustees(doc, sousTitre, utile - 60, 1)[0] ?? "", M, 55)
    }
    police(doc, "Jakarta", "bold", 5, couleur)
    doc.text(texteEffectif(effectif), droite, 46, { align: "right" })
    if (pages > 1) {
      police(doc, "Jakarta", "semibold", 3.4, GRIS)
      doc.text(`Feuille ${page} / ${pages}`, droite, 55, { align: "right" })
    }

    doc.setFillColor(couleur)
    doc.rect(M, Y_TABLEAU, utile, H_ENTETE_TABLEAU, "F")
    police(doc, "Jakarta", "bold", 3.4, "#FFFFFF")
    let xc = M
    for (const c of COLONNES) {
      const y = Y_TABLEAU + H_ENTETE_TABLEAU / 2 + 1.2
      if (c.centre) doc.text(c.titre, xc + c.largeur / 2, y, { align: "center" })
      else doc.text(c.titre, xc + PADDING, y)
      xc += c.largeur
    }
  }

  const ligne = (numero: number, s: ListeClasse["seminaristes"][number], y: number, zebre: boolean) => {
    if (zebre) {
      doc.setFillColor("#F4F7FA")
      doc.rect(M, y, utile, H_LIGNE, "F")
    }
    const base = y + H_LIGNE / 2 + 1.4
    let x = M
    for (const c of COLONNES) {
      const maxL = c.largeur - 2 * PADDING
      switch (c.cle) {
        case "numero":
          police(doc, "Jakarta", "semibold", 3.6, GRIS)
          doc.text(String(numero), x + c.largeur / 2, base, { align: "center" })
          break
        case "nom":
          doc.text(texteUneLigne(doc, s.nom.toUpperCase(), maxL, "Jakarta", "bold", TAILLE_TEXTE, TAILLE_MIN, TEXTE), x + PADDING, base)
          break
        case "prenom":
          doc.text(texteUneLigne(doc, s.prenom, maxL, "Jakarta", "normal", TAILLE_TEXTE, TAILLE_MIN, TEXTE), x + PADDING, base)
          break
        case "matricule":
          doc.text(texteUneLigne(doc, s.matricule, maxL, "Mono", "normal", 3, 2.4, GRIS), x + PADDING, base - 0.2)
          break
      }
      x += c.largeur
    }
    doc.setDrawColor(BORDURE)
    doc.setLineWidth(0.2)
    doc.line(M, y + H_LIGNE, droite, y + H_LIGNE)
  }

  let premiere = true
  for (const brute of listes) {
    const liste = trierClasse(brute)
    const pages = pagesClasse(liste.effectif)
    for (let p = 0; p < pages; p++) {
      if (premiere) premiere = false
      else doc.addPage()
      entete(liste.classe, liste.effectif, p + 1, pages)
      pieds.push({ classe: titreClasse(type, liste.classe).titre, page: p + 1, pages })
      const tranche = liste.seminaristes.slice(p * LIGNES_PAR_PAGE, (p + 1) * LIGNES_PAR_PAGE)
      if (tranche.length === 0) {
        police(doc, "Jakarta", "normal", 3.6, GRIS)
        doc.text("Aucun séminariste dans cette classe.", PAGE.largeur / 2, Y_LIGNES + 12, { align: "center" })
      }
      tranche.forEach((s, i) => ligne(p * LIGNES_PAR_PAGE + i + 1, s, Y_LIGNES + i * H_LIGNE, i % 2 === 1))
    }
  }
  if (listes.length === 0) {
    entete(type === "coran" ? "Aucune classe" : "Aucun niveau", 0, 1, 1)
    pieds.push({ classe: "", page: 1, pages: 1 })
    police(doc, "Jakarta", "normal", 3.6, GRIS)
    doc.text("Aucun séminariste classé pour le moment.", PAGE.largeur / 2, Y_LIGNES + 12, { align: "center" })
  }

  // Pied : date d'arrêt de la liste (une liste affichée doit montrer sa version) et feuille de la classe
  pieds.forEach((pied, i) => {
    doc.setPage(i + 1)
    doc.setDrawColor(BORDURE)
    doc.setLineWidth(0.2)
    doc.line(M, PAGE.hauteur - 12, droite, PAGE.hauteur - 12)
    police(doc, "Jakarta", "normal", 2.8, GRIS)
    doc.text(`Liste arrêtée le ${dateGeneration(textes.genereLe)}.`, M, PAGE.hauteur - 7.5)
    if (pied.classe) {
      police(doc, "Jakarta", "semibold", 2.8, GRIS)
      doc.text(pied.pages > 1 ? `${pied.classe} · feuille ${pied.page} / ${pied.pages}` : pied.classe,
        droite, PAGE.hauteur - 7.5, { align: "right" })
    }
  })
  return doc
}

// ---------------------------------------------------------------------------
// Navigateur : chargement des ressources
// ---------------------------------------------------------------------------

/** Polices et logo nécessaires au PDF (pas de photo sur une liste affichée). */
export async function chargerRessourcesListes(): Promise<RessourcesListes> {
  const [polices, logo] = await Promise.all([chargerPolices(), logoEnPng("/ANNOUR.png")])
  return { polices, logo }
}
