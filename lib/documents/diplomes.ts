// Diplômes A4 paysage (gabarit v5, 297 × 210 mm) rendus à 94 % pour l'impression en interne. Le fond neutre porte le
// cadre, les logos, la basmala, le titre et le sceau ; jsPDF pose l'organisation, l'intitulé du séminaire, le thème
// (deux lignes), le nom, le texte, la ville et la date, le signataire et la version dans le sceau. Plan : § 3.4, § 3.7.
import { jsPDF } from "jspdf"

import { centre, centreNom, ligneComposite, lignesParagraphe, paragraphe, police } from "./dessin"
import type { DiplomeDonnees } from "./donnees"
import { cadreDiplome, DIPLOME, type Cadre } from "./mise-en-page"
import { enregistrerPolices, type PolicesChargees } from "./polices"
import { PROFILS } from "./profils"

/** Textes de l'édition imprimés sur les diplômes (lib/edition.ts). */
export interface TextesDiplome {
  nomOfficiel: string
  version: string
  organisation: string
  theme: string
  themeSousTitre: string
  ville: string
  dateCloture: string
  signataireNom: string
  signataireTitre: string
}

/** Nombre maximal de lignes du texte (au-delà, il chevaucherait la mention et les signatures). */
export const LIGNES_MAX = 4

const TEXTE = { haut: 113.2, largeur: 175, taille: 5.5 }

/** Nombre de lignes du texte d'un diplôme (polices déjà enregistrées dans `doc`). */
export function lignesDuTexte(doc: jsPDF, d: DiplomeDonnees, k = cadreDiplome().k): number {
  return lignesParagraphe(doc, d.texte, TEXTE.largeur * k, TEXTE.taille * k).length
}

export function dessinerDiplome(
  doc: jsPDF, d: DiplomeDonnees, fond: string, ed: TextesDiplome, c: Cadre = cadreDiplome(), signature?: string | null,
): void {
  const p = PROFILS[d.profil]
  const X = (v: number) => c.x + c.k * v
  const Y = (v: number) => c.y + c.k * v
  const T = (v: number) => v * c.k
  doc.addImage(fond, "JPEG", c.x, c.y, DIPLOME.largeur * c.k, DIPLOME.hauteur * c.k, `fond-d-${d.profil}`, "FAST")

  // en-tête : organisation, séminaire, thème ; resserré quand le thème a deux lignes (basmala au-dessus, accent du titre au-dessous)
  const sousTitre = ed.themeSousTitre.trim()
  const y = sousTitre ? { org: 46.0, sem: 50.4, theme: 54.9, sous: 58.4 } : { org: 46.6, sem: 51.8, theme: 57.6, sous: 0 }
  police(doc, "Jakarta", "normal", T(2.5), "#555555")
  centre(doc, ed.organisation.toUpperCase(), X(148.9), Y(y.org), { cs: T(0.75), maxL: T(160), taille: T(2.5) })
  police(doc, "Jakarta", "bold", T(3), p.c2)
  centre(doc, `${ed.nomOfficiel} · An-Nour ${ed.version}`.toUpperCase(), X(148.7), Y(y.sem), { cs: T(0.42), maxL: T(136), taille: T(3) })
  // tout le thème (ligne principale et seconde ligne) dans une seule paire de guillemets (2026-12-26)
  ligneComposite(doc, [
    { texte: "THÈME  ", famille: "Jakarta", style: "bold", taille: T(2.3), couleur: p.c2, cs: T(0.5) },
    { texte: sousTitre ? `« ${ed.theme}` : `« ${ed.theme} »`, famille: "Cormorant", style: "semibolditalic", taille: T(4), couleur: p.c1 },
  ], X(148.5), Y(y.theme), T(170))
  if (sousTitre) {
    police(doc, "Cormorant", "semibolditalic", T(3.4), p.c1)
    centre(doc, `${sousTitre} »`, X(148.5), Y(y.sous), { maxL: T(150), taille: T(3.4) })
  }

  // sous-titre, nom, texte, mention
  police(doc, "Cormorant", "italic", T(6), p.c2)
  centre(doc, d.sousTitre, X(148.5), Y(79.9), { maxL: T(190), taille: T(6) })
  police(doc, "Cormorant", "semibolditalic", T(15.5), p.c1)
  centreNom(doc, d.nom, X(148.5), Y(105.4), { maxL: T(178), taille: T(15.5), decale: T(0.5), k2: 0.44 })
  paragraphe(doc, d.texte, X(148.5), Y(TEXTE.haut), T(TEXTE.largeur), T(TEXTE.taille), "#2A2A2A", p.c1)
  if (d.mention) {
    police(doc, "Jakarta", "extrabold", T(3.3), p.c1)
    const cs = T(3.3 * 0.18)
    const l = doc.getTextWidth(d.mention) + cs * (d.mention.length - 1) + T(10)
    const h = T(6.2)
    doc.setFillColor("#FFF8E1")
    doc.setDrawColor("#C9A227")
    doc.setLineWidth(T(0.4))
    doc.roundedRect(X(148.5) - l / 2, Y(142.8), l, h, h / 2, h / 2, "FD")
    centre(doc, d.mention, X(148.5), Y(142.8) + h / 2 + T(1.2), { cs })
  }

  // lieu et date (gauche), signataire (droite), version dans le sceau
  police(doc, "Cormorant", "italic", T(4.8), "#3A3A3A")
  centre(doc, `Fait à ${ed.ville},`, X(91), Y(168.4), { maxL: T(56), taille: T(4.8) })
  centre(doc, `le ${ed.dateCloture}`, X(91), Y(174.2), { maxL: T(56), taille: T(4.8) })
  if (signature) {
    const { width, height } = doc.getImageProperties(signature)
    const boite = { x: 179, y: 156, l: 54, h: 11.5 }
    const k = Math.min(boite.l / width, boite.h / height)
    const l = width * k
    const h = height * k
    doc.addImage(signature, "PNG", X(boite.x + (boite.l - l) / 2), Y(boite.y + boite.h - h), T(l), T(h), "signature", "FAST")
  }
  police(doc, "Jakarta", "bold", T(3.3), "#222222")
  centre(doc, ed.signataireNom, X(206), Y(172.6), { maxL: T(60), taille: T(3.3) })
  police(doc, "Jakarta", "normal", T(2.75), "#555555")
  centre(doc, ed.signataireTitre, X(206), Y(176.6), { maxL: T(64), taille: T(2.75) })
  police(doc, "Jakarta", "extrabold", T(3), "#FFFFFF")
  centre(doc, ed.version, X(148.5), Y(171.6))
}

export interface ResultatDiplomes {
  doc: jsPDF
  /** Diplômes non générés : texte trop long (plus de LIGNES_MAX lignes) */
  refuses: DiplomeDonnees[]
}

/** PDF A4 paysage, un diplôme par page ; `fonds` : data URL JPEG par profil. */
export function diplomesPDF(
  liste: readonly DiplomeDonnees[], fonds: Partial<Record<string, string>>, polices: PolicesChargees, ed: TextesDiplome,
  signature?: string | null,
): ResultatDiplomes {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape", compress: true })
  enregistrerPolices(doc, polices)
  const refuses: DiplomeDonnees[] = []
  let premiere = true
  for (const d of liste) {
    if (lignesDuTexte(doc, d) > LIGNES_MAX) {
      refuses.push(d)
      continue
    }
    const fond = fonds[d.profil]
    if (!fond) throw new Error(`Fond de diplôme manquant : ${d.profil}`)
    if (!premiere) doc.addPage()
    premiere = false
    dessinerDiplome(doc, d, fond, ed, cadreDiplome(), signature)
  }
  return { doc, refuses }
}
