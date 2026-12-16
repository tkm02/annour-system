// Bulletin du séminariste (A4 paysage, une page) : charte commune des documents. Notes, coefficients, moyenne,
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

/** Page A4 paysage (mm). */
const P = { largeur: 297, hauteur: 210, marge: 13, utile: 271 } as const

function dessiner(doc: jsPDF, { bulletin, identite, photo }: PageBulletin, r: RessourcesBulletin, edition: Edition, genereLe: Date) {
  const { largeur: L, marge: M, utile: U } = P
  const une = (texte: string, maxL: number) => lignesAjustees(doc, imprimable(doc, texte), maxL, 1)[0] ?? ""

  // En-tête : AEEMCI à gauche, An-Nour à droite, aux proportions réelles des logos
  if (r.logoAeemci) doc.addImage(r.logoAeemci.data, "PNG", M, 9, 20 * r.logoAeemci.ratio, 20, "logo-aeemci", "FAST")
  if (r.logo) doc.addImage(r.logo.data, "PNG", L - M - 20 * r.logo.ratio, 9, 20 * r.logo.ratio, 20, "logo-annour", "FAST")
  const cx = L / 2
  const maxTitre = U - 2 * 42
  police(doc, "Jakarta", "semibold", 3.4, COULEURS.texte)
  doc.text(une(edition.nomOfficiel, maxTitre), cx, 13, { align: "center" })
  police(doc, "Jakarta", "normal", 2.9, GRIS)
  doc.text(une(edition.organisation, maxTitre), cx, 17.8, { align: "center" })
  police(doc, "Jakarta", "extrabold", 6.4, COULEURS.bleu)
  doc.text("BULLETIN DU SÉMINARISTE", cx, 25.8, { align: "center" })
  police(doc, "Jakarta", "semibold", 3, COULEURS.texte)
  doc.text(une(`${edition.libelle} · ${edition.dates} · ${edition.lieu}`, maxTitre), cx, 31, { align: "center" })
  doc.setFillColor(COULEURS.bleu)
  doc.rect(M, 34.5, U, 0.8, "F")
  doc.setFillColor(COULEURS.vert)
  doc.rect(M, 35.3, 60, 0.8, "F")

  // Identité
  const yi = 42
  const [pl, ph] = [33, 43]
  const kind = silhouetteFor(identite.sexe)
  const avatar = r.avatars?.[kind]
  if (photo) photoCouverture(doc, photo, `photo-${identite.matricule}`, M, yi, pl, ph, 2)
  else if (avatar) photoCouverture(doc, avatar, `avatar-${kind}`, M, yi, pl, ph, 2)
  else silhouette(doc, kind, M, yi, pl, ph, 2)
  doc.setDrawColor(COULEURS.bleu)
  doc.setLineWidth(0.5)
  doc.roundedRect(M, yi, pl, ph, 2, 2)

  const colonne = (U - pl - 8 - 8) / 2
  const champ = (libelle: string, valeur: string | null | undefined, n: number, y: number, taille = 4.2, maxLignes = 2) => {
    const x = M + pl + 8 + n * (colonne + 8)
    police(doc, "Jakarta", "normal", 2.9, GRIS)
    doc.text(libelle, x, y)
    police(doc, "Jakarta", valeur ? "bold" : "normal", taille, valeur ? COULEURS.texte : GRIS)
    doc.text(lignesAjustees(doc, imprimable(doc, valeur || NON_RENSEIGNE), colonne, maxLignes), x, y + 5.4, { lineHeightFactor: 1.25 })
  }
  champ("Nom", identite.nom.toUpperCase(), 0, yi + 4)
  champ("Prénoms", identite.prenom, 0, yi + 18.5)
  champ("Contact du parent", identite.contact_parent, 0, yi + 36, 3.8, 1)
  champ("Matricule", identite.matricule, 1, yi + 4, 4.2, 1)
  champ("Niveau au séminaire", bulletin.niveau ?? identite.niveau, 1, yi + 18.5)
  champ("N° du bulletin", bulletin.numero, 1, yi + 36, 3.4, 1)

  // Notes
  const yb = 93
  const lb = 158
  const titreBloc = (texte: string, x: number, l: number) => {
    doc.setFillColor(melange(COULEURS.bleu, 0.08))
    doc.rect(x, yb, l, 8, "F")
    doc.setFillColor(COULEURS.bleu)
    doc.rect(x, yb, 1.4, 8, "F")
    police(doc, "Jakarta", "bold", 3.7, COULEURS.bleu)
    doc.text(texte, x + 4.5, yb + 5.4)
  }
  titreBloc("Évaluations", M, lb)
  const colNote = M + 118
  const colCoef = M + lb - 4
  let y = yb + 11
  doc.setFillColor(COULEURS.bleu)
  doc.rect(M, y, lb, 8.5, "F")
  police(doc, "Jakarta", "bold", 3.1, "#FFFFFF")
  doc.text("Évaluation", M + 4, y + 5.5)
  doc.text("Note / 20", colNote, y + 5.5, { align: "right" })
  doc.text("Coefficient", colCoef, y + 5.5, { align: "right" })
  y += 8.5
  const hl = bulletin.notes_retenues.length > 3 ? 9 : 11.5
  bulletin.notes_retenues.forEach((n, i) => {
    if (i % 2) {
      doc.setFillColor(COULEURS.fond)
      doc.rect(M, y, lb, hl, "F")
    }
    const base = y + hl / 2 + 1.4
    police(doc, "Jakarta", "normal", 3.8, COULEURS.texte)
    doc.text(une(n.libelle, 90), M + 4, base)
    police(doc, "Jakarta", "bold", 4, COULEURS.texte)
    doc.text(noteTexte(n.note), colNote, base, { align: "right" })
    police(doc, "Jakarta", "normal", 3.8, COULEURS.texte)
    doc.text(String(n.coefficient), colCoef, base, { align: "right" })
    y += hl
    doc.setDrawColor(COULEURS.bordure)
    doc.setLineWidth(0.2)
    doc.line(M, y, M + lb, y)
  })

  // Appréciation puis citations, sous le tableau
  y += 7
  const observations = bulletin.observations?.trim()
  if (observations) {
    police(doc, "Jakarta", "bold", 3.1, COULEURS.bleu)
    doc.text("Observations", M, y)
    police(doc, "Jakarta", "normal", 3.3, COULEURS.texte)
    const lignes = lignesAjustees(doc, imprimable(doc, observations), lb, 3)
    doc.text(lignes, M, y + 5, { lineHeightFactor: 1.35 })
    y += 5 + lignes.length * 4.6 + 2
  }
  for (const [citation, source] of CITATIONS.slice(0, observations ? 1 : 2)) {
    doc.setFillColor(COULEURS.vert)
    doc.rect(M, y - 3, 1, 8.6, "F")
    police(doc, "Jakarta", "semibold", 3.2, COULEURS.texte)
    doc.text(citation, M + 4, y)
    police(doc, "Jakarta", "normal", 2.7, GRIS)
    doc.text(source, M + 4, y + 4.8)
    y += 13
  }

  // Résultats
  const xr = M + lb + 9
  const lr = U - lb - 9
  titreBloc("Résultats", xr, lr)
  doc.setFillColor(COULEURS.bleu)
  doc.roundedRect(xr, yb + 11, lr, 25, 2.5, 2.5, "F")
  police(doc, "Jakarta", "normal", 3.2, "#FFFFFF")
  doc.text("Moyenne générale", xr + lr / 2, yb + 18, { align: "center" })
  police(doc, "Jakarta", "extrabold", 10, "#FFFFFF")
  doc.text(`${noteTexte(bulletin.moyenne_generale)} / 20`, xr + lr / 2, yb + 30.2, { align: "center" })
  const demi = (lr - 5) / 2
  const petite = (libelle: string, valeur: string, x: number) => {
    doc.setDrawColor(COULEURS.bordure)
    doc.setLineWidth(0.3)
    doc.setFillColor(COULEURS.fond)
    doc.roundedRect(x, yb + 41, demi, 19, 2.5, 2.5, "FD")
    police(doc, "Jakarta", "normal", 2.9, GRIS)
    doc.text(libelle, x + demi / 2, yb + 47, { align: "center" })
    police(doc, "Jakarta", "bold", 4.8, COULEURS.bleu)
    doc.text(une(valeur, demi - 4), x + demi / 2, yb + 55, { align: "center" })
  }
  petite("Rang", rangTexte(bulletin.rang, bulletin.effectif_classe, identite.sexe), xr)
  petite("Mention", bulletin.mention ?? "–", xr + demi + 5)

  // Signature : titre, espace pour signer et tamponner, nom
  const ys = yb + 69
  police(doc, "Jakarta", "normal", 2.9, GRIS)
  doc.text(une(`Fait à ${edition.ville}, le ${edition.dateCloture}`, lr), xr + lr / 2, ys, { align: "center" })
  police(doc, "Jakarta", "semibold", 3.1, COULEURS.texte)
  doc.text(une(edition.signataireTitre, lr), xr + lr / 2, ys + 5.2, { align: "center" })
  police(doc, "Jakarta", "bold", 4, COULEURS.texte)
  doc.text(une(edition.signataireNom, lr), xr + lr / 2, ys + 26, { align: "center" })

  // Pied
  const yp = P.hauteur - 12
  doc.setDrawColor(COULEURS.bordure)
  doc.setLineWidth(0.2)
  doc.line(M, yp, L - M, yp)
  police(doc, "Jakarta", "normal", 2.4, GRIS)
  doc.text(`${MENTION_BULLETIN} Édité le ${dateGeneration(genereLe)}.`, M, yp + 4.5)
  police(doc, "Jakarta", "semibold", 2.6, COULEURS.bleu)
  doc.text("An-Nour, pour une spiritualité étincelante", L - M, yp + 4.5, { align: "right" })
}

/** Un bulletin par page. */
export function bulletinsPDF(pages: readonly PageBulletin[], ressources: RessourcesBulletin, edition: Edition, genereLe = new Date()): jsPDF {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true })
  enregistrerPolices(doc, ressources.polices)
  pages.forEach((page, i) => {
    if (i) doc.addPage()
    dessiner(doc, page, ressources, edition, genereLe)
  })
  return doc
}

/** Navigateur : polices et logos. */
export async function chargerRessourcesBulletin(): Promise<Omit<RessourcesBulletin, "avatars">> {
  const [polices, logo, logoAeemci] = await Promise.all([
    chargerPolices(), logoEnPng("/ANNOUR.png"), logoEnPng("/Logo_AEEMCI.jpeg", 320),
  ])
  return { polices, logo, logoAeemci }
}
