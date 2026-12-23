// Badges 100 × 145 mm (gabarit v5) posés à 96 % sur A4 : 4 badges par planche, recto puis verso en miroir, ou
// 2 badges par page, recto | verso côte à côte, à plier.
// Le fond (JPEG 300 dpi, fond perdu compris) porte tout ce qui est constant ; jsPDF pose les données de la personne et
// les textes de l'édition aux coordonnées de la maquette (moteur-fonds.js). Plan : § 3.4 et § 3.5.
import { jsPDF } from "jspdf"

import { silhouetteFor, type Silhouette } from "../silhouettes"
import { centre, centreNom, deuxLignes, GRIS, largeur, melange, photoCouverture, police, qr, silhouette } from "./dessin"
import { lignesAjustees } from "./fiches-co"
import type { BadgeDonnees, Tuile } from "./donnees"
import {
  BADGES_PAR_PAGE, cadresCoteACote, cadresPlanche, cadreVerso, rectFondBadge, reperesCoteACote, reperesDeCoupe, zoneFaceCoteACote,
  PLANCHE, type Cadre, type DispositionBadges, type Segment,
} from "./mise-en-page"
import { enregistrerPolices, type PolicesChargees } from "./polices"
import { PROFILS, type Profil } from "./profils"

/** Textes de l'édition imprimés sur les badges (lib/edition.ts). */
export interface TextesBadge {
  /** Nom officiel du séminaire, sur deux lignes en tête */
  nomOfficiel: string
  version: string
  annee: string
  dates: string
  ville: string
  telAccueil: string
  site: string
}

/** Fonds (data URL JPEG) par clé : profil (`sem`, `co`…) ou `vis-vierge` au recto. */
export interface FondsBadges {
  recto: Partial<Record<string, string>>
  verso: Partial<Record<string, string>>
}

export const cleFondRecto = (b: Pick<BadgeDonnees, "profil" | "vierge">) => (b.vierge ? "vis-vierge" : b.profil)

/** Fonds nécessaires à une liste : [face, clé][] sans doublon. */
export function fondsNecessaires(liste: readonly BadgeDonnees[]): Array<["recto" | "verso", string]> {
  const cles = new Set<string>()
  for (const b of liste) {
    cles.add(`recto:${cleFondRecto(b)}`)
    cles.add(`verso:${b.profil}`)
  }
  return [...cles].map((c) => c.split(":") as ["recto" | "verso", string])
}

/** Convertisseurs gabarit → feuille. */
function repere(c: Cadre) {
  return { X: (v: number) => c.x + c.k * v, Y: (v: number) => c.y + c.k * v, T: (v: number) => v * c.k }
}

function poserFond(doc: jsPDF, fond: string, alias: string, c: Cadre): void {
  const r = rectFondBadge(c)
  doc.addImage(fond, "JPEG", r.x, r.y, r.largeur, r.hauteur, alias, "FAST")
}

/** Hauteurs de Plus Jakarta Sans ExtraBold (em) : majuscule accentuée (Î, É) et jambage (g, p, y). */
const ASCENDANT_ACCENT = 1.02
const JAMBAGE = 0.22
/** Bas du libellé de la tuile (ligne de base) et espace minimal sous lui, haut de la bordure basse (gabarit, mm). */
const BAS_LIBELLE = 4.1
const ESPACE_LIBELLE = 0.8
const BAS_TUILE = 15.5

/**
 * Lignes de base (mm sous le haut de la tuile) d'une valeur de `n` lignes en police de `taille` mm : une ligne à 9,4 ;
 * sur deux lignes, bloc centré sur 9,4 mais abaissé si besoin pour qu'une majuscule accentuée ne touche pas le libellé.
 */
export function lignesValeurTuile(n: number, taille: number): number[] {
  const pas = taille * 1.12
  const premiere = n > 1
    ? Math.max(9.4 - (n - 1) * taille * 0.5, BAS_LIBELLE + ESPACE_LIBELLE + ASCENDANT_ACCENT * taille)
    : 9.4
  return Array.from({ length: n }, (_, i) => premiere + i * pas)
}

/** Limites verticales de la zone de la valeur, pour les tests. */
export const ZONE_VALEUR_TUILE = { haut: BAS_LIBELLE + ESPACE_LIBELLE, bas: BAS_TUILE, ascendant: ASCENDANT_ACCENT, jambage: JAMBAGE } as const

function tuile(doc: jsPDF, p: Profil, c: Cadre, x: number, y: number, l: number, t: Tuile): void {
  const { X, Y, T } = repere(c)
  doc.setLineWidth(T(0.45))
  doc.setDrawColor(melange(p.c2, 0.24))
  doc.setFillColor(melange(p.c2, 0.05))
  doc.roundedRect(X(x), Y(y), T(l), T(16.5), T(3), T(3), "FD")
  const cx = X(x + l / 2)
  police(doc, "Jakarta", "bold", T(2.3), GRIS)
  centre(doc, t.libelle.toUpperCase(), cx, Y(y + 4.1), { cs: T(0.28) })
  if (t.couleur) {
    police(doc, "Jakarta", "extrabold", T(3.4), "#FFFFFF")
    let taille = T(3.4)
    while (largeur(doc, t.valeur) + T(6) > T(l - 2) && taille > T(2.4)) {
      taille -= T(0.1)
      doc.setFontSize(taille * (1 / 0.352778))
    }
    const lp = largeur(doc, t.valeur) + T(6)
    doc.setFillColor(t.couleur)
    doc.roundedRect(cx - lp / 2, Y(y + 6.2), lp, T(5), T(2.5), T(2.5), "F")
    centre(doc, t.valeur, cx, Y(y + 9.9))
  } else {
    let taille = t.valeur.length > 22 ? 3.4 : 4
    police(doc, "Jakarta", "extrabold", T(taille), p.c2)
    // valeur longue : police réduite tant qu'elle ne tient pas sur deux lignes, puis « … »
    while (taille > 2.4 && lignesAjustees(doc, t.valeur, T(l - 4), 9).length > 2) police(doc, "Jakarta", "extrabold", T(taille -= 0.1))
    const lignes = lignesAjustees(doc, t.valeur, T(l - 4), 2)
    lignesValeurTuile(lignes.length, taille).forEach((dy, i) =>
      centre(doc, lignes[i], cx, Y(y + dy), { maxL: T(l - 3), taille: T(taille) }),
    )
  }
}

/** Nom officiel du séminaire sur deux lignes, entre les deux logos de l'en-tête (zone de 60 mm). */
function nomOfficiel(doc: jsPDF, ed: TextesBadge, c: Cadre, y: number, couleur: string): void {
  const { X, Y, T } = repere(c)
  police(doc, "Jakarta", "semibold", T(1.9), couleur)
  deuxLignes(doc, ed.nomOfficiel.toUpperCase(), T(0.22)).forEach((ligne, i) =>
    centre(doc, ligne, X(50.1), Y(y + i * 2.5), { cs: T(0.22), maxL: T(59), taille: T(1.9), minK: 0.5 }))
}

/** Avatars gris (data URL JPEG) par silhouette ; absent ou null : silhouette dessinée. */
export type AvatarsImpression = Readonly<Partial<Record<Silhouette, string | null>>>

/**
 * Recto d'un badge ; `photo` = data URL JPEG ou null. Sans photo : avatar gris selon le sexe (décision du
 * 2026-12-13), sinon (sexe inconnu, avatar non chargé) silhouette dessinée en gris.
 */
export function dessinerRecto(
  doc: jsPDF, b: BadgeDonnees, c: Cadre, fond: string, photo: string | null, ed: TextesBadge, avatars: AvatarsImpression = {},
): void {
  const p = PROFILS[b.profil]
  const { X, Y, T } = repere(c)
  poserFond(doc, fond, `fond-r-${cleFondRecto(b)}`, c)
  // en-tête de l'édition
  nomOfficiel(doc, ed, c, 5.3, "#FFFFFF")
  police(doc, "Jakarta", "extrabold", T(5.9), "#FFFFFF")
  centre(doc, `AN-NOUR ${ed.version}`, X(50.2), Y(14), { cs: T(0.35) })
  police(doc, "Jakarta", "normal", T(2.6), "#FFFFFF")
  centre(doc, [ed.dates, ed.ville].filter(Boolean).join(" · "), X(50), Y(18.2), { maxL: T(60), taille: T(2.6) })

  if (b.profil !== "vis") {
    // alias par adresse : une image partagée (logo d'un stand) n'est intégrée qu'une fois dans le PDF
    const kind = silhouetteFor(b.sexe)
    const avatar = avatars[kind]
    if (photo) photoCouverture(doc, photo, `photo-${b.photoUrl || b.cle}`, X(34.6), Y(23.6), T(30.8), T(40.8), T(3.6))
    // alias par silhouette : chaque avatar n'est intégré qu'une fois dans le PDF
    else if (avatar) photoCouverture(doc, avatar, `avatar-${kind}`, X(34.6), Y(23.6), T(30.8), T(40.8), T(3.6))
    else silhouette(doc, kind, X(34.6), Y(23.6), T(30.8), T(40.8), T(3.6))
    police(doc, "Jakarta", "extrabold", T(7.2), p.c1)
    centreNom(doc, b.nom.toUpperCase(), X(50), Y(77), { maxL: T(88), taille: T(7.2), cs: T(0.2), decale: T(0.6) })
    police(doc, "Jakarta", "semibold", T(5), "#3A4657")
    centreNom(doc, b.prenoms, X(50), Y(83.6), { maxL: T(88), taille: T(5), decale: T(3) })
    const n = b.tuiles.length
    if (n) {
      const espace = 2.6
      const l = (86 - espace * (n - 1)) / n
      b.tuiles.forEach((t, i) => tuile(doc, p, c, 7 + i * (l + espace), 90, l, t))
    }
    police(doc, "Mono", "normal", T(3.4), GRIS)
    centre(doc, b.identifiant, X(50), Y(116), { cs: T(0.2) })
    return
  }
  // visiteur : grand numéro (vierge) ou numéro + nom
  if (b.vierge) {
    police(doc, "Jakarta", "extrabold", T(22), p.c2)
    centre(doc, b.numero ?? "", X(50), Y(86))
    police(doc, "Mono", "normal", T(3.2), GRIS)
    centre(doc, b.identifiant, X(50), Y(115))
    return
  }
  police(doc, "Jakarta", "extrabold", T(15), p.c2)
  centre(doc, b.numero ?? "", X(50), Y(60))
  police(doc, "Jakarta", "extrabold", T(7), p.c1)
  centreNom(doc, b.nom.toUpperCase(), X(50), Y(78), { maxL: T(88), taille: T(7), decale: T(0.6) })
  police(doc, "Jakarta", "semibold", T(5), "#3A4657")
  centreNom(doc, b.prenoms, X(50), Y(84.4), { maxL: T(88), taille: T(5), decale: T(3) })
  police(doc, "Mono", "normal", T(3.4), GRIS)
  centre(doc, b.identifiant, X(50), Y(116), { cs: T(0.2) })
}

/** Verso : QR code, identifiant, textes de l'édition (téléphone de l'accueil, ville). */
export function dessinerVerso(doc: jsPDF, b: BadgeDonnees, c: Cadre, fond: string, ed: TextesBadge): void {
  const p = PROFILS[b.profil]
  const { X, Y, T } = repere(c)
  poserFond(doc, fond, `fond-v-${b.profil}`, c)
  nomOfficiel(doc, ed, c, 5.6, p.c2)
  police(doc, "Jakarta", "extrabold", T(4.9), p.c1)
  centre(doc, `AN-NOUR ${ed.version} · ${ed.annee}`, X(50.2), Y(14.2), { cs: T(0.3) })
  qr(doc, b.identifiant, X(28.5), Y(32.5), T(43))
  police(doc, "Mono", "normal", T(3.9), p.c1)
  centre(doc, b.identifiant, X(50), Y(84.6), { cs: T(0.15) })
  // Trois lignes entre le séparateur pointillé du fond (y ≈ 115,5) et la frise du pied (y ≈ 126,2) : libellé, puis
  // téléphone(s) de l'accueil sur leur propre ligne (2026 : trois numéros, ≈ 77 mm en gras), puis lieu.
  police(doc, "Jakarta", "normal", T(2.5), GRIS)
  centre(doc, "Accueil / urgences organisation :", X(50), Y(118.5), { maxL: T(84), taille: T(2.5) })
  police(doc, "Jakarta", "bold", T(2.7), p.c1)
  centre(doc, ed.telAccueil, X(50), Y(121.6), { maxL: T(84), taille: T(2.7) })
  police(doc, "Jakarta", "normal", T(2.5), GRIS)
  centre(doc, `Lieu : ${[ed.ville, ed.site].filter(Boolean).join(" · ")}`, X(50), Y(124.6), { maxL: T(84), taille: T(2.5) })
}

/** Repères en gris ; `pointilles` pour la ligne de pli. */
function traits(doc: jsPDF, segments: readonly Segment[], pointilles = false): void {
  doc.setDrawColor("#777777")
  doc.setLineWidth(0.15)
  if (pointilles) doc.setLineDashPattern([1, 1], 0)
  for (const [x1, y1, x2, y2] of segments) doc.line(x1, y1, x2, y2)
  if (pointilles) doc.setLineDashPattern([], 0)
}

/** Dessin limité à un rectangle (rognage du fond perdu au pli). */
function dansZone(doc: jsPDF, r: { x: number; y: number; largeur: number; hauteur: number }, dessin: () => void): void {
  doc.saveGraphicsState()
  doc.rect(r.x, r.y, r.largeur, r.hauteur, null)
  doc.clip()
  doc.discardPath()
  dessin()
  doc.restoreGraphicsState()
}

/** Consigne d'impression, reprise sur les pages de séparation. */
export const CONSIGNE_IMPRESSION: Readonly<Record<DispositionBadges, string>> = {
  "recto-verso": "impression recto-verso, bord long, taille réelle (100 %)",
  "cote-a-cote": "impression recto seul, taille réelle (100 %), feuille pliée en deux puis découpée",
}

/** Page de séparation d'un groupe ; en recto-verso, suivie d'une page blanche pour garder l'alignement des faces. */
function intercalaire(doc: jsPDF, titre: string, nombre: number, disposition: DispositionBadges): void {
  police(doc, "Jakarta", "extrabold", 9, "#004576")
  centre(doc, titre, PLANCHE.largeur / 2, 140, { maxL: 180, taille: 9 })
  police(doc, "Jakarta", "normal", 4, GRIS)
  centre(doc, `${nombre} badge${nombre > 1 ? "s" : ""} — ${CONSIGNE_IMPRESSION[disposition]}`, PLANCHE.largeur / 2, 150)
  if (disposition === "recto-verso") doc.addPage()
}

export interface OptionsPlanches {
  /** Photos (data URL JPEG) par clé de badge */
  photos?: ReadonlyMap<string, string | null>
  /** Avatars gris posés à la place d'une photo absente ou illisible (lib/documents/images.ts, chargerAvatars) */
  avatars?: AvatarsImpression
  /** Page de séparation avant chaque groupe (la liste doit être triée par groupe) */
  intercalaires?: boolean
  /** recto-verso par défaut */
  disposition?: DispositionBadges
}

/**
 * PDF A4 portrait. recto-verso : 4 badges par page, page verso en miroir après chaque page recto ; cote-a-cote :
 * 2 badges par page, recto à gauche et verso à droite, jointifs au pli.
 */
export function planchesBadges(
  liste: readonly BadgeDonnees[], fonds: FondsBadges, polices: PolicesChargees, ed: TextesBadge, options: OptionsPlanches = {},
): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true })
  enregistrerPolices(doc, polices)
  const lots: Array<[string | null, BadgeDonnees[]]> = []
  for (const b of liste) {
    const g = options.intercalaires ? b.groupe ?? "" : null
    const dernier = lots[lots.length - 1]
    if (dernier && dernier[0] === g) dernier[1].push(b)
    else lots.push([g, [b]])
  }
  const disposition = options.disposition ?? "recto-verso"
  const parPage = BADGES_PAR_PAGE[disposition]
  const cadres = cadresPlanche()
  const paires = cadresCoteACote()
  const fondRecto = (b: BadgeDonnees) => {
    const fond = fonds.recto[cleFondRecto(b)]
    if (!fond) throw new Error(`Fond recto manquant : ${cleFondRecto(b)}`)
    return fond
  }
  const fondVerso = (b: BadgeDonnees) => {
    const fond = fonds.verso[b.profil]
    if (!fond) throw new Error(`Fond verso manquant : ${b.profil}`)
    return fond
  }
  const photo = (b: BadgeDonnees) => options.photos?.get(b.cle) ?? null
  let premiere = true
  const nouvellePage = () => {
    if (!premiere) doc.addPage()
    premiere = false
  }
  for (const [groupe, badges] of lots) {
    if (groupe !== null) {
      nouvellePage()
      intercalaire(doc, groupe || "Sans groupe", badges.length, disposition)
    }
    for (let k = 0; k < badges.length; k += parPage) {
      const page = badges.slice(k, k + parPage)
      nouvellePage()
      if (disposition === "cote-a-cote") {
        page.forEach((b, i) => {
          const { recto, verso } = paires[i]
          dansZone(doc, zoneFaceCoteACote(recto, "recto"), () => dessinerRecto(doc, b, recto, fondRecto(b), photo(b), ed, options.avatars))
          dansZone(doc, zoneFaceCoteACote(verso, "verso"), () => dessinerVerso(doc, b, verso, fondVerso(b), ed))
        })
        const { coupe, pli } = reperesCoteACote()
        traits(doc, coupe)
        traits(doc, pli, true)
        continue
      }
      page.forEach((b, i) => dessinerRecto(doc, b, cadres[i], fondRecto(b), photo(b), ed, options.avatars))
      traits(doc, reperesDeCoupe())
      doc.addPage()
      page.forEach((b, i) => dessinerVerso(doc, b, cadreVerso(i), fondVerso(b), ed))
      traits(doc, reperesDeCoupe())
    }
  }
  return doc
}
