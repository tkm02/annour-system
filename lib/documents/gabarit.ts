// Gabarit commun des documents A4 du back-office (santé, finances, reçus, scientifique) : en-tête avec logo au ratio
// réel et filet bleu / vert, sections, champs, textes longs sur plusieurs pages, tableaux, pied « Page p / n ».
// Aucune lecture réseau ici : logo et polices arrivent chargés (`chargerGabarit` dans le navigateur).
import { jsPDF } from "jspdf"

import { GRIS, melange, photoCouverture, police } from "./dessin"
import { dateGeneration, lignesAjustees } from "./fiches-co"
import { logoEnPng, type LogoCharge } from "./images"
import { chargerPolices, enregistrerPolices, type PolicesChargees } from "./polices"

export const COULEURS = { bleu: "#004576", vert: "#AACD06", texte: "#1F2937", bordure: "#D9DEE5", fond: "#F4F7FA" } as const

/** Page A4 portrait (mm) : marge, haut du contenu sous l'en-tête, limite basse au-dessus du pied. */
export const A4 = { largeur: 210, hauteur: 297, marge: 14, haut: 37, bas: 279, utile: 182 } as const

export interface RessourcesGabarit {
  polices: PolicesChargees
  /** null : logo illisible, le titre commence à la marge. */
  logo: LogoCharge | null
}

export interface OptionsDocument {
  titre: string
  sousTitre: string
  /** Ligne de l'édition, sous le sous-titre. */
  edition: string
  /** Mention du pied de page (confidentialité). */
  mention: string
  genereLe?: Date
  /** Photo d'identité (data URL JPEG), à droite de l'en-tête de chaque page. */
  photo?: string | null
}

export interface Colonne {
  titre: string
  largeur: number
  aDroite?: boolean
}

export const NON_RENSEIGNE = "Non renseigné"

/** Signes absents de Plus Jakarta Sans, remplacés par un équivalent lisible. */
const EQUIVALENTS: Record<string, string> = {
  "\u202F": "\u00A0", "\u2009": "\u00A0", "\u2007": "\u00A0", "\u2011": "-", "\t": "  ",
  "α": "alpha", "β": "bêta", "γ": "gamma", "δ": "delta", "Δ": "delta ", "μ": "µ", "✓": "oui", "✔": "oui", "✗": "non", "✘": "non",
}

/**
 * Texte imprimable avec la police courante : un signe absent de la police devient son équivalent ou « [?] ».
 * Il ne disparaît jamais en silence (une posologie ne doit pas changer de sens à l'impression).
 */
export function imprimable(doc: jsPDF, texte: string): string {
  const table = (doc.getFont() as { metadata?: { cmap?: { unicode?: { codeMap?: Record<number, number> } } } })
    .metadata?.cmap?.unicode?.codeMap
  let sortie = ""
  for (const signe of texte.normalize("NFC").replace(/\r\n?/g, "\n")) {
    if (signe === "\n") sortie += signe
    else if (EQUIVALENTS[signe]) sortie += EQUIVALENTS[signe]
    else if (/[\u200B-\u200F\uFE0F\u0000-\u0008]/u.test(signe)) continue
    else sortie += !table || table[signe.codePointAt(0)!] ? signe : "[?]"
  }
  return sortie
}

export type Gabarit = ReturnType<typeof creerDocument>

export function creerDocument(options: OptionsDocument, { polices, logo }: RessourcesGabarit) {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true })
  enregistrerPolices(doc, polices)
  const { largeur: L, marge: M, utile: U } = A4
  const genereLe = options.genereLe ?? new Date()
  let y: number = A4.haut

  const enTete = () => {
    let x: number = M
    if (logo) {
      const h = 17
      doc.addImage(logo.data, "PNG", M, 8, h * logo.ratio, h, "logo-annour", "FAST")
      x = M + h * logo.ratio + 5
    }
    if (options.photo) photoCouverture(doc, options.photo, "photo-identite", L - M - 14, 7, 14, 18.5, 1.5)
    const largeurTitre = L - M - x - (options.photo ? 18 : 0)
    const une = (texte: string) => lignesAjustees(doc, imprimable(doc, texte), largeurTitre, 1)[0] ?? ""
    police(doc, "Jakarta", "extrabold", 5, COULEURS.bleu)
    doc.text(une(options.titre), x, 14)
    police(doc, "Jakarta", "semibold", 3.1, COULEURS.texte)
    doc.text(une(options.sousTitre), x, 19.2)
    police(doc, "Jakarta", "normal", 2.7, GRIS)
    doc.text(une(options.edition), x, 23.8)
    doc.setFillColor(COULEURS.bleu)
    doc.rect(M, 27.6, U, 0.7, "F")
    doc.setFillColor(COULEURS.vert)
    doc.rect(M, 28.3, 40, 0.7, "F")
    y = A4.haut
  }

  /** Nouvelle page si `hauteur` ne tient plus ; `apres` redessine ce qui doit être répété. */
  const place = (hauteur: number, apres?: () => void) => {
    if (y + hauteur <= A4.bas) return
    doc.addPage()
    enTete()
    apres?.()
  }

  enTete()

  return {
    doc,
    get y() { return y },
    avance(d: number) { y += d },
    place,

    section(titre: string) {
      place(22)
      doc.setFillColor(melange(COULEURS.bleu, 0.08))
      doc.rect(M, y, U, 8, "F")
      doc.setFillColor(COULEURS.bleu)
      doc.rect(M, y, 1.4, 8, "F")
      police(doc, "Jakarta", "bold", 3.6, COULEURS.bleu)
      doc.text(titre, M + 4.5, y + 5.4)
      y += 13.5
    },

    /** Couples libellé / valeur sur deux colonnes ; une valeur longue passe à la ligne, elle n'est pas coupée. */
    champs(liste: ReadonlyArray<readonly [string, string | number | null | undefined]>) {
      const colonne = (U - 8) / 2
      for (let i = 0; i < liste.length; i += 2) {
        const paire = liste.slice(i, i + 2).map(([libelle, valeur]) => {
          police(doc, "Jakarta", "semibold", 3.5)
          const texte = imprimable(doc, String(valeur ?? "").trim())
          return { libelle, vide: !texte, lignes: lignesAjustees(doc, texte || NON_RENSEIGNE, colonne, 8) }
        })
        const h = 7.2 + Math.max(...paire.map((p) => p.lignes.length)) * 4.8
        place(h)
        paire.forEach((p, n) => {
          const x = M + n * (colonne + 8)
          police(doc, "Jakarta", "normal", 2.7, GRIS)
          doc.text(p.libelle, x, y)
          police(doc, "Jakarta", p.vide ? "normal" : "semibold", 3.5, p.vide ? GRIS : COULEURS.texte)
          doc.text(p.lignes, x, y + 5, { lineHeightFactor: 1.37 })
        })
        y += h
      }
      y += 2
    },

    /** Texte libre, sans limite de longueur : le libellé est répété avec « (suite) » en haut de page. */
    texte(libelle: string, valeur: string | null | undefined) {
      place(14)
      police(doc, "Jakarta", "bold", 3.1, COULEURS.bleu)
      doc.text(libelle, M, y)
      y += 5.2
      const corps = (vide = false) => police(doc, "Jakarta", "normal", 3.5, vide ? GRIS : COULEURS.texte)
      corps()
      const texte = imprimable(doc, (valeur ?? "").trim())
      corps(!texte)
      for (const ligne of doc.splitTextToSize(texte || NON_RENSEIGNE, U) as string[]) {
        place(2, () => {
          police(doc, "Jakarta", "normal", 2.7, GRIS)
          doc.text(`${libelle} (suite)`, M, y)
          y += 5.2
          corps()
        })
        doc.text(ligne, M, y)
        y += 5
      }
      y += 3.5
    },

    /** Encadré (information à voir en premier) : fond et filet rouges si `alerte`, neutres sinon ; texte jamais coupé. */
    encadre(libelle: string, valeur: string, alerte: boolean) {
      police(doc, "Jakarta", "bold", 3.7)
      const lignes = doc.splitTextToSize(imprimable(doc, valeur.trim()), U - 10) as string[]
      for (let debut = 0; debut < lignes.length; debut += 40) {
        const bloc = lignes.slice(debut, debut + 40)
        const h = 9.6 + bloc.length * 5
        place(h + 3)
        doc.setFillColor(alerte ? "#FDECEA" : COULEURS.fond)
        doc.rect(M, y, U, h, "F")
        doc.setFillColor(alerte ? "#B42318" : COULEURS.bordure)
        doc.rect(M, y, 1.4, h, "F")
        police(doc, "Jakarta", "semibold", 2.9, alerte ? "#8E1B1B" : GRIS)
        doc.text(`${libelle}${debut ? " (suite)" : ""}`, M + 5, y + 5)
        police(doc, "Jakarta", alerte ? "bold" : "semibold", 3.7, alerte ? "#8E1B1B" : COULEURS.texte)
        doc.text(bloc, M + 5, y + 10.6, { lineHeightFactor: 5 / 3.7 })
        y += h + 3
      }
    },

    /** Tableau : en-tête répété à chaque page, cellules sur deux lignes au plus (largeurs : total 182 mm). */
    tableau(colonnes: readonly Colonne[], lignes: ReadonlyArray<readonly string[]>, maxLignes = 2) {
      const cellule = (c: Colonne, x: number) => (c.aDroite ? x + c.largeur - 2 : x + 2)
      const titres = () => {
        doc.setFillColor(COULEURS.bleu)
        doc.rect(M, y, U, 7.5, "F")
        police(doc, "Jakarta", "bold", 2.8, "#FFFFFF")
        let x: number = M
        for (const c of colonnes) {
          doc.text(c.titre, cellule(c, x), y + 4.8, { align: c.aDroite ? "right" : "left" })
          x += c.largeur
        }
        y += 7.5
      }
      place(24)
      titres()
      lignes.forEach((ligne, n) => {
        police(doc, "Jakarta", "normal", 2.8)
        const textes = colonnes.map((c, i) => lignesAjustees(doc, imprimable(doc, ligne[i] ?? ""), c.largeur - 4, maxLignes))
        const h = Math.max(1, ...textes.map((t) => t.length)) * 3.7 + 2.8
        place(h, titres)
        if (n % 2) {
          doc.setFillColor(COULEURS.fond)
          doc.rect(M, y, U, h, "F")
        }
        police(doc, "Jakarta", "normal", 2.8, COULEURS.texte)
        let x: number = M
        textes.forEach((t, i) => {
          if (t.length) doc.text(t, cellule(colonnes[i], x), y + 4.1, { align: colonnes[i].aDroite ? "right" : "left", lineHeightFactor: 1.32 })
          x += colonnes[i].largeur
        })
        y += h
        doc.setDrawColor(COULEURS.bordure)
        doc.setLineWidth(0.2)
        doc.line(M, y, L - M, y)
      })
      y += 6
    },

    /** Pieds de page ; à appeler une seule fois, à la fin. */
    terminer(): jsPDF {
      const total = doc.getNumberOfPages()
      for (let p = 1; p <= total; p++) {
        doc.setPage(p)
        doc.setDrawColor(COULEURS.bordure)
        doc.setLineWidth(0.2)
        doc.line(M, A4.hauteur - 13, L - M, A4.hauteur - 13)
        police(doc, "Jakarta", "normal", 2.4, GRIS)
        doc.text(`${options.mention} Édité le ${dateGeneration(genereLe)}.`, M, A4.hauteur - 8.5)
        police(doc, "Jakarta", "semibold", 2.4, GRIS)
        doc.text(`Page ${p} / ${total}`, L - M, A4.hauteur - 8.5, { align: "right" })
      }
      return doc
    },
  }
}

/** Navigateur : polices (gardées en mémoire) et logo. */
export async function chargerGabarit(): Promise<RessourcesGabarit> {
  const [polices, logo] = await Promise.all([chargerPolices(), logoEnPng("/ANNOUR.png")])
  return { polices, logo }
}
