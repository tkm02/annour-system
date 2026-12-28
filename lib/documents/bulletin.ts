// Bulletin du séminariste (A5 portrait, deux par feuille A4 paysage) : charte commune des documents. Notes, coefficients, moyenne,
// mention, rang et effectif viennent du serveur ; rien n'est calculé ici.
import { jsPDF } from "jspdf"

import type { Bulletin } from "../api"
import type { Edition } from "../edition"
import { silhouetteFor } from "../silhouettes"
import { GRIS, melange, photoCouverture, police, silhouette } from "./dessin"
import { dateGeneration, lignesAjustees } from "./fiches-co"
import { COULEURS, imprimable, NON_RENSEIGNE } from "./gabarit"
import { logoEnPng, type AvatarsCharges, type LogoCharge } from "./images"
import { chargerPolices, enregistrerPolices, type PolicesChargees } from "./polices"

export interface IdentiteBulletin {
  matricule: string
  nom: string
  prenom: string | null
  sexe: string | null
  niveau: string | null
  contact_parent?: string | null
}

export interface RessourcesBulletin {
  polices: PolicesChargees
  logo: LogoCharge | null
  logoAeemci: LogoCharge | null
  avatars?: AvatarsCharges
  /** Signature et cachet (data URL PNG), fournis par l'API à la génération seulement. */
  signature?: string | null
}

export interface PageBulletin {
  bulletin: Bulletin
  identite: IdentiteBulletin
  /** Photo (data URL JPEG) ; null : avatar gris ou silhouette. */
  photo?: string | null
}

export const MENTION_BULLETIN = "Document personnel du séminariste."

export const CITATIONS = [
  ["« Mon Seigneur ! Accroît mon savoir ! »", "Sourate Ta-Ha, verset 114"],
  ["« Sont-ils égaux, ceux qui savent et ceux qui ne savent pas ? »", "Sourate Az-Zumar, verset 9"],
] as const

/** « 12,50 » ; tiret si la note manque. */
export const noteTexte = (note: number | null | undefined) => (note == null ? "–" : note.toFixed(2).replace(".", ","))

/** « 1er / 42 », « 1re / 42 » ou « 2e / 42 » ; tiret si le séminariste n'est pas classé. */
export function rangTexte(rang: number | null | undefined, effectif: number | null | undefined, sexe?: string | null): string {
  if (!rang) return "–"
  const ordinal = rang === 1 ? (silhouetteFor(sexe) === "femme" ? "1re" : "1er") : `${rang}e`
  return effectif ? `${ordinal} / ${effectif}` : ordinal
}

/** Bulletin A5 portrait (mm) : une demi-feuille A4 paysage, deux bulletins par feuille. */
export const FORMAT_BULLETIN = { largeur: 148.5, hauteur: 210, marge: 9 } as const
const P = FORMAT_BULLETIN
/** Encombrement maximal de la signature (mm). */
export const SIGNATURE = { largeur: 24, hauteur: 19.5 } as const
/** Nombre de feuilles A4 imprimées pour n bulletins. */
export const feuillesBulletins = (n: number) => Math.ceil(n / 2)

function dessiner(doc: jsPDF, { bulletin, identite, photo }: PageBulletin, r: RessourcesBulletin, edition: Edition, genereLe: Date, ox: number, ratioSignature: number) {
  const M = ox + P.marge
  const U = P.largeur - 2 * P.marge
  const D = M + U
  const cx = M + U / 2
  const une = (texte: string, maxL: number) => lignesAjustees(doc, imprimable(doc, texte), maxL, 1)[0] ?? ""

  // En-tête : AEEMCI à gauche, An-Nour à droite, aux proportions réelles des logos
  const hl = 14
  if (r.logoAeemci) doc.addImage(r.logoAeemci.data, "PNG", M, 8, hl * r.logoAeemci.ratio, hl, "logo-aeemci", "FAST")
  if (r.logo) doc.addImage(r.logo.data, "PNG", D - hl * r.logo.ratio, 8, hl * r.logo.ratio, hl, "logo-annour", "FAST")
  const maxTitre = U - 2 * 30
  police(doc, "Jakarta", "semibold", 2.6, COULEURS.texte)
  const nomOfficiel = lignesAjustees(doc, imprimable(doc, edition.nomOfficiel), maxTitre, 2)
  doc.text(nomOfficiel, cx, 12, { align: "center", lineHeightFactor: 1.2 })
  police(doc, "Jakarta", "normal", 2.3, GRIS)
  doc.text(une(edition.organisation, maxTitre), cx, 12 + nomOfficiel.length * 3.1 + 0.9, { align: "center" })
  police(doc, "Jakarta", "extrabold", 5, COULEURS.bleu)
  doc.text("BULLETIN DU SÉMINARISTE", cx, 27.5, { align: "center" })
  police(doc, "Jakarta", "semibold", 2.6, COULEURS.texte)
  doc.text(une(`${edition.libelle} · ${edition.dates} · ${edition.lieu}`, U), cx, 32, { align: "center" })
  doc.setFillColor(COULEURS.bleu)
  doc.rect(M, 34.5, U, 0.7, "F")
  doc.setFillColor(COULEURS.vert)
  doc.rect(M, 35.2, 40, 0.7, "F")

  // Identité
  const yi = 40
  const [pl, ph] = [26, 34]
  const kind = silhouetteFor(identite.sexe)
  const avatar = r.avatars?.[kind]
  if (photo) photoCouverture(doc, photo, `photo-${identite.matricule}`, M, yi, pl, ph, 1.6)
  else if (avatar) photoCouverture(doc, avatar, `avatar-${kind}`, M, yi, pl, ph, 1.6)
  else silhouette(doc, kind, M, yi, pl, ph, 1.6)
  doc.setDrawColor(COULEURS.bleu)
  doc.setLineWidth(0.4)
  doc.roundedRect(M, yi, pl, ph, 1.6, 1.6)

  const ecart = 5
  const colonne = (U - pl - 2 * ecart) / 2
  const champ = (libelle: string, valeur: string | null | undefined, n: number, y: number, taille = 3.4, maxLignes = 2) => {
    const x = M + pl + ecart + n * (colonne + ecart)
    police(doc, "Jakarta", "normal", 2.4, GRIS)
    doc.text(libelle, x, y)
    police(doc, "Jakarta", valeur ? "bold" : "normal", taille, valeur ? COULEURS.texte : GRIS)
    doc.text(lignesAjustees(doc, imprimable(doc, valeur || NON_RENSEIGNE), colonne, maxLignes), x, y + 4.4, { lineHeightFactor: 1.25 })
  }
  champ("Nom", identite.nom.toUpperCase(), 0, yi + 3)
  champ("Prénoms", identite.prenom, 0, yi + 15.5)
  champ("Contact du parent", identite.contact_parent, 0, yi + 28.5, 3.1, 1)
  champ("Matricule", identite.matricule, 1, yi + 3, 3.2, 1)
  champ("Niveau au séminaire", bulletin.niveau ?? identite.niveau, 1, yi + 15.5)
  champ("N° du bulletin", bulletin.numero, 1, yi + 28.5, 2.8, 1)

  // Notes, sur toute la largeur
  const titreBloc = (texte: string, y: number) => {
    doc.setFillColor(melange(COULEURS.bleu, 0.08))
    doc.rect(M, y, U, 7, "F")
    doc.setFillColor(COULEURS.bleu)
    doc.rect(M, y, 1.2, 7, "F")
    police(doc, "Jakarta", "bold", 3.1, COULEURS.bleu)
    doc.text(texte, M + 4, y + 4.8)
  }
  const yb = 80
  titreBloc("Évaluations", yb)
  const colNote = D - 36
  const colCoef = D - 4
  let y = yb + 9
  doc.setFillColor(COULEURS.bleu)
  doc.rect(M, y, U, 7.5, "F")
  police(doc, "Jakarta", "bold", 2.7, "#FFFFFF")
  doc.text("Évaluation", M + 4, y + 4.9)
  doc.text("Note / 20", colNote, y + 4.9, { align: "right" })
  doc.text("Coefficient", colCoef, y + 4.9, { align: "right" })
  y += 7.5
  const hn = bulletin.notes_retenues.length > 3 ? 7.5 : 9
  bulletin.notes_retenues.forEach((n, i) => {
    if (i % 2) {
      doc.setFillColor(COULEURS.fond)
      doc.rect(M, y, U, hn, "F")
    }
    const base = y + hn / 2 + 1.2
    police(doc, "Jakarta", "normal", 3.2, COULEURS.texte)
    doc.text(une(n.libelle, colNote - 24 - (M + 4)), M + 4, base)
    police(doc, "Jakarta", "bold", 3.4, COULEURS.texte)
    doc.text(noteTexte(n.note), colNote, base, { align: "right" })
    police(doc, "Jakarta", "normal", 3.2, COULEURS.texte)
    doc.text(String(n.coefficient), colCoef, base, { align: "right" })
    y += hn
    doc.setDrawColor(COULEURS.bordure)
    doc.setLineWidth(0.2)
    doc.line(M, y, D, y)
  })

  // Résultats : moyenne, rang, mention sur une ligne
  const yr = y + 5
  const hr = 17
  const lm = U * 0.44
  doc.setFillColor(COULEURS.bleu)
  doc.roundedRect(M, yr, lm, hr, 2, 2, "F")
  police(doc, "Jakarta", "normal", 2.7, "#FFFFFF")
  doc.text("Moyenne générale", M + lm / 2, yr + 5.5, { align: "center" })
  police(doc, "Jakarta", "extrabold", 7, "#FFFFFF")
  doc.text(`${noteTexte(bulletin.moyenne_generale)} / 20`, M + lm / 2, yr + 13.4, { align: "center" })
  const lp = (U - lm - 8) / 2
  const petite = (libelle: string, valeur: string, x: number) => {
    doc.setDrawColor(COULEURS.bordure)
    doc.setLineWidth(0.3)
    doc.setFillColor(COULEURS.fond)
    doc.roundedRect(x, yr, lp, hr, 2, 2, "FD")
    police(doc, "Jakarta", "normal", 2.5, GRIS)
    doc.text(libelle, x + lp / 2, yr + 5.5, { align: "center" })
    police(doc, "Jakarta", "bold", 4, COULEURS.bleu)
    doc.text(une(valeur, lp - 3), x + lp / 2, yr + 12.6, { align: "center" })
  }
  petite("Rang", rangTexte(bulletin.rang, bulletin.effectif_classe, identite.sexe), M + lm + 4)
  petite("Mention", bulletin.mention ?? "–", M + lm + 4 + lp + 4)

  // Appréciation, sur toute la largeur
  y = yr + hr + 6
  const observations = bulletin.observations?.trim()
  if (observations) {
    police(doc, "Jakarta", "bold", 2.7, COULEURS.bleu)
    doc.text("Observations", M, y)
    police(doc, "Jakarta", "normal", 2.9, COULEURS.texte)
    const lignes = lignesAjustees(doc, imprimable(doc, observations), U, 3)
    doc.text(lignes, M, y + 4.4, { lineHeightFactor: 1.35 })
    y += 4.4 + lignes.length * 3.9 + 2
  }

  // Bas : citations à gauche, signature à droite (titre, espace pour signer et tamponner, nom)
  const yp = P.hauteur - 12
  const ls = 54
  const xs = D - ls
  const lc = U - ls - 5
  const yz = y
  for (const [citation, source] of CITATIONS.slice(0, observations ? 1 : 2)) {
    police(doc, "Jakarta", "semibold", 2.7, COULEURS.texte)
    const lignes = lignesAjustees(doc, imprimable(doc, citation), lc - 3.5, 2)
    const h = lignes.length * 3.5 + 4
    doc.setFillColor(COULEURS.vert)
    doc.rect(M, y - 2.6, 0.9, h + 0.6, "F")
    doc.text(lignes, M + 3.5, y, { lineHeightFactor: 1.3 })
    police(doc, "Jakarta", "normal", 2.3, GRIS)
    doc.text(source, M + 3.5, y + lignes.length * 3.5 + 0.5)
    y += h + 5
  }
  // Sous les observations, en gardant l'espace pour signer et tamponner au-dessus du pied
  const ys = Math.max(yz + 1, yp - 25)
  police(doc, "Jakarta", "normal", 2.5, GRIS)
  doc.text(une(`Fait à ${edition.ville}, le ${edition.dateCloture}`, ls), xs + ls / 2, ys, { align: "center" })
  police(doc, "Jakarta", "semibold", 2.6, COULEURS.texte)
  const titre = lignesAjustees(doc, imprimable(doc, edition.signataireTitre), ls, 2)
  doc.text(titre, xs + ls / 2, ys + 4.3, { align: "center", lineHeightFactor: 1.25 })
  police(doc, "Jakarta", "bold", 3.4, COULEURS.texte)
  doc.text(une(edition.signataireNom, ls), xs + ls / 2, ys + 20, { align: "center" })

  if (r.signature) {
    // Entre le titre et le nom, qui reste lisible : le cachet ne fait que l’effleurer
    const l = Math.min(SIGNATURE.largeur, SIGNATURE.hauteur * ratioSignature)
    const h = l / ratioSignature
    doc.addImage(r.signature, "PNG", xs + (ls - l) / 2, ys + 10.3 - h / 2, l, h, "signature", "FAST")
  }

  // Pied
  doc.setDrawColor(COULEURS.bordure)
  doc.setLineWidth(0.2)
  doc.line(M, yp, D, yp)
  police(doc, "Jakarta", "normal", 2.1, GRIS)
  doc.text(une(`${MENTION_BULLETIN} Édité le ${dateGeneration(genereLe)}.`, U * 0.58), M, yp + 4)
  police(doc, "Jakarta", "semibold", 2.2, COULEURS.bleu)
  doc.text(une("An-Nour, pour une spiritualité étincelante", U * 0.4), D, yp + 4, { align: "right" })
}

/** Trait de coupe pointillé entre les deux bulletins d'une feuille. */
function traitDeCoupe(doc: jsPDF) {
  doc.setDrawColor(GRIS)
  doc.setLineWidth(0.15)
  doc.setLineDashPattern([2, 1.5], 0)
  doc.line(P.largeur, 4, P.largeur, P.hauteur - 4)
  doc.setLineDashPattern([], 0)
}

/** Deux bulletins A5 côte à côte par feuille A4 paysage ; un nombre impair laisse la moitié droite vide. */
export function bulletinsPDF(pages: readonly PageBulletin[], ressources: RessourcesBulletin, edition: Edition, genereLe = new Date()): jsPDF {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true })
  enregistrerPolices(doc, ressources.polices)
  // Image décodée une seule fois : la relire pour chaque bulletin ralentirait les grands lots
  const image = ressources.signature ? doc.getImageProperties(ressources.signature) : null
  const ratioSignature = image ? image.width / image.height : 1
  pages.forEach((page, i) => {
    const gauche = i % 2 === 0
    if (gauche && i) doc.addPage()
    if (gauche && pages.length > i + 1) traitDeCoupe(doc)
    dessiner(doc, page, ressources, edition, genereLe, gauche ? 0 : P.largeur, ratioSignature)
  })
  return doc
}

/** Navigateur : polices et logos. */
export async function chargerRessourcesBulletin(): Promise<Omit<RessourcesBulletin, "avatars" | "signature">> {
  const [polices, logo, logoAeemci] = await Promise.all([
    chargerPolices(), logoEnPng("/ANNOUR.png"), logoEnPng("/Logo_AEEMCI.jpeg", 320),
  ])
  return { polices, logo, logoAeemci }
}
