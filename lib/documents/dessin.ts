// Outils de dessin jsPDF communs aux badges et aux diplômes (tailles de police exprimées en mm).
import type { jsPDF } from "jspdf"
import QRCode from "qrcode"

import { CADRE, PALETTE_IMPRESSION, segmentsChemin, SILHOUETTES, type PaletteSilhouette, type Silhouette } from "../silhouettes"

/** mm → points typographiques */
export const PT = 1 / 0.352778
export const GRIS = "#5B6678"
export const OR = "#C9A227"

/** Mélange une couleur hexadécimale avec le blanc (pct = part de la couleur). */
export function melange(hex: string, pct: number): string {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return "#" + c.map((v) => Math.round(v * pct + 255 * (1 - pct)).toString(16).padStart(2, "0")).join("")
}

export function police(doc: jsPDF, famille: string, style: string, tailleMm: number, couleur?: string): void {
  doc.setFont(famille, style)
  doc.setFontSize(tailleMm * PT)
  if (couleur) doc.setTextColor(couleur)
}

/** Largeur d'un texte avec espacement des lettres `cs` (mm). */
export function largeur(doc: jsPDF, texte: string, cs = 0): number {
  return doc.getTextWidth(texte) + cs * Math.max(0, texte.length - 1)
}

/**
 * Texte centré sur `cx`, ligne de base `y`. Si `taille` est donnée, la police est réduite (jusqu'à `minK`) tant que
 * le texte dépasse `maxL`.
 */
export function centre(
  doc: jsPDF, texte: string, cx: number, y: number,
  { maxL = Infinity, minK = 0.7, cs = 0, taille }: { maxL?: number; minK?: number; cs?: number; taille?: number } = {},
): void {
  if (!texte) return
  let k = 1
  if (taille) {
    while (largeur(doc, texte, cs * k) > maxL && k > minK) {
      k -= 0.02
      doc.setFontSize(taille * k * PT)
    }
  }
  doc.setCharSpace(cs * k)
  doc.text(texte, cx - largeur(doc, texte, cs * k) / 2, y)
  doc.setCharSpace(0)
}

/** Coupe un texte en deux lignes de largeurs proches (à une espace ou après un trait d'union) ; une ligne sinon. */
export function deuxLignes(doc: jsPDF, texte: string, cs = 0): string[] {
  let meilleure: string[] = [texte]
  let mini = largeur(doc, texte, cs)
  for (const m of texte.matchAll(/ +|-(?=\S)/g)) {
    const coupe = m.index + (m[0] === "-" ? 1 : 0)
    const lignes = [texte.slice(0, coupe), texte.slice(coupe).trimStart()]
    const l = Math.max(...lignes.map((ligne) => largeur(doc, ligne, cs)))
    if (l < mini) [meilleure, mini] = [lignes, l]
  }
  return meilleure
}

/**
 * Nom d'une personne centré sur `cx`, toujours contenu dans `maxL` : une ligne réduite jusqu'à 70 % (comme `centre`),
 * puis deux lignes, réduites autant que nécessaire. `decale` : descente de la seconde ligne sous `y` (mm) ; `k2` :
 * taille de départ des deux lignes (la hauteur libre au-dessus du nom dépend du document).
 */
export function centreNom(
  doc: jsPDF, nom: string, cx: number, y: number,
  { maxL, taille, cs = 0, decale = 0, k2 = 0.7 }: { maxL: number; taille: number; cs?: number; decale?: number; k2?: number },
): void {
  const texte = nom.replace(/\s+/g, " ").trim()
  doc.setFontSize(taille * 0.7 * PT)
  if (largeur(doc, texte, cs * 0.7) <= maxL) {
    doc.setFontSize(taille * PT)
    return centre(doc, texte, cx, y, { maxL, cs, taille, minK: 0.68 })
  }
  const lignes = deuxLignes(doc, texte, cs * 0.7)
  let k = lignes.length > 1 ? k2 : 0.7
  doc.setFontSize(taille * k * PT)
  while (k > 0.1 && lignes.some((ligne) => largeur(doc, ligne, cs * k) > maxL)) {
    k -= 0.01
    doc.setFontSize(taille * k * PT)
  }
  const interligne = taille * k * 1.08
  lignes.forEach((ligne, i) =>
    centre(doc, ligne, cx, y + (lignes.length > 1 ? decale : 0) - (lignes.length - 1 - i) * interligne, { cs: cs * k }))
}

/** Segment de texte d'une ligne composite (polices différentes sur une même ligne). */
export interface Segment {
  texte: string
  famille: string
  style: string
  taille: number
  couleur: string
  cs?: number
}

/** Ligne composite centrée, réduite proportionnellement si elle dépasse `maxL`. */
export function ligneComposite(doc: jsPDF, segments: Segment[], cx: number, y: number, maxL = Infinity, minK = 0.7): void {
  const mesurer = (k: number) =>
    segments.reduce((total, s) => {
      police(doc, s.famille, s.style, s.taille * k)
      return total + largeur(doc, s.texte, (s.cs ?? 0) * k)
    }, 0)
  let k = 1
  while (mesurer(k) > maxL && k > minK) k -= 0.02
  let x = cx - mesurer(k) / 2
  for (const s of segments) {
    police(doc, s.famille, s.style, s.taille * k, s.couleur)
    doc.setCharSpace((s.cs ?? 0) * k)
    doc.text(s.texte, x, y)
    x += largeur(doc, s.texte, (s.cs ?? 0) * k)
    doc.setCharSpace(0)
  }
}

/** QR code vectoriel (modules contigus d'une ligne fusionnés), niveau de correction M. */
export function qr(doc: jsPDF, texte: string, x: number, y: number, taille: number, couleur = "#111111"): void {
  const { size, data } = QRCode.create(texte, { errorCorrectionLevel: "M" }).modules
  const m = taille / size
  doc.setFillColor(couleur)
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!data[r * size + c]) continue
      let fin = c
      while (fin + 1 < size && data[r * size + fin + 1]) fin++
      doc.rect(x + c * m, y + r * m, (fin - c + 1) * m + 0.01, m + 0.01, "F")
      c = fin
    }
  }
}

/** Image recadrée « cover » dans un rectangle arrondi. */
export function photoCouverture(doc: jsPDF, data: string, alias: string, x: number, y: number, l: number, h: number, r: number): void {
  const { width, height } = doc.getImageProperties(data)
  const k = Math.max(l / width, h / height)
  const il = width * k
  const ih = height * k
  doc.saveGraphicsState()
  doc.roundedRect(x, y, l, h, r, r, null)
  doc.clip()
  doc.discardPath()
  doc.addImage(data, "JPEG", x + (l - il) / 2, y + (h - ih) / 2, il, ih, alias, "FAST")
  doc.restoreGraphicsState()
}

/**
 * Silhouette (homme, femme voilée, neutre) à la place d'une photo absente : géométrie commune avec l'écran
 * (lib/silhouettes.ts), recadrée « cover » dans le rectangle arrondi, couleurs d'impression fixes (jamais le thème).
 */
export function silhouette(
  doc: jsPDF, kind: Silhouette, x: number, y: number, l: number, h: number, r: number, P: PaletteSilhouette = PALETTE_IMPRESSION,
): void {
  const k = Math.max(l / CADRE.largeur, h / CADRE.hauteur)
  const ox = x + (l - CADRE.largeur * k) / 2
  const oy = y + (h - CADRE.hauteur * k) / 2
  doc.saveGraphicsState()
  doc.setFillColor(P.fond)
  doc.roundedRect(x, y, l, h, r, r, "F")
  doc.roundedRect(x, y, l, h, r, r, null)
  doc.clip()
  doc.discardPath()
  doc.setDrawColor(P.fond)
  for (const forme of SILHOUETTES[kind]) {
    const remplissage = forme.ton === "aucun" ? null : P[forme.ton]
    if (remplissage) doc.setFillColor(remplissage)
    if (forme.lisere) {
      doc.setLineWidth(forme.lisere * k)
      doc.setLineCap(forme.arrondi ? "round" : "butt")
    }
    const style = remplissage ? (forme.lisere ? "FD" : "F") : "S"
    const g = forme.geometrie
    if (g.type === "cercle") doc.circle(ox + g.cx * k, oy + g.cy * k, g.r * k, style)
    else if (g.type === "ellipse") doc.ellipse(ox + g.cx * k, oy + g.cy * k, g.rx * k, g.ry * k, style)
    else {
      for (const s of segmentsChemin(g.d)) {
        if (s.op === "M") doc.moveTo(ox + s.x * k, oy + s.y * k)
        else if (s.op === "L") doc.lineTo(ox + s.x * k, oy + s.y * k)
        else if (s.op === "C") doc.curveTo(ox + s.x1 * k, oy + s.y1 * k, ox + s.x2 * k, oy + s.y2 * k, ox + s.x * k, oy + s.y * k)
        else doc.close()
      }
      if (style === "FD") doc.fillStroke()
      else if (style === "F") doc.fill()
      else doc.stroke()
    }
  }
  doc.restoreGraphicsState()
}

// ---------- Texte riche des diplômes (HTML limité à <b>) ----------

interface Mot {
  mot: string
  gras: boolean
  espace: boolean
  l?: number
}

function mots(html: string): Mot[] {
  const out: Mot[] = []
  for (const m of html.matchAll(/<b>(.*?)<\/b>|([^<]+)/g)) {
    const gras = m[1] !== undefined
    // coupe sur les espaces ordinaires seulement : une espace insécable (guillemets « … ») lie les mots
    for (const partie of (m[1] ?? m[2] ?? "").split(/([ \t\r\n]+)/)) {
      if (partie.replace(/[ \t\r\n]/g, "")) out.push({ mot: partie, gras, espace: false })
      else if (partie && out.length) out[out.length - 1].espace = true
    }
  }
  return out
}

/** Découpe le paragraphe en lignes (polices déjà enregistrées) ; une espace n'est ajoutée que si le texte en avait une. */
export function lignesParagraphe(doc: jsPDF, html: string, maxL: number, taille: number): Array<{ mots: Mot[]; l: number }> {
  doc.setFontSize(taille * PT)
  doc.setFont("Cormorant", "normal")
  const espace = doc.getTextWidth(" ")
  const lignes: Array<{ mots: Mot[]; l: number }> = []
  let courante: Mot[] = []
  let l = 0
  for (const m of mots(html)) {
    doc.setFont("Cormorant", m.gras ? "bold" : "normal")
    const lm = doc.getTextWidth(m.mot)
    const ecart = courante.length && courante[courante.length - 1].espace ? espace : 0
    if (courante.length && l + ecart + lm > maxL) {
      lignes.push({ mots: courante, l })
      courante = []
      l = 0
    }
    const e = courante.length && courante[courante.length - 1].espace ? espace : 0
    courante.push({ ...m, l: lm })
    l += e + lm
  }
  if (courante.length) lignes.push({ mots: courante, l })
  return lignes
}

/** Dessine le paragraphe centré à partir de `haut` ; renvoie le nombre de lignes. */
export function paragraphe(
  doc: jsPDF, html: string, cx: number, haut: number, maxL: number, taille: number, couleur: string, couleurGras: string,
): number {
  const lignes = lignesParagraphe(doc, html, maxL, taille)
  const espace = (doc.setFont("Cormorant", "normal"), doc.getTextWidth(" "))
  const interligne = taille * 1.32
  lignes.forEach((ligne, i) => {
    let x = cx - ligne.l / 2
    const y = haut + (interligne - taille) / 2 + taille * 0.8 + i * interligne
    ligne.mots.forEach((m, j) => {
      doc.setFont("Cormorant", m.gras ? "bold" : "normal")
      doc.setTextColor(m.gras ? couleurGras : couleur)
      doc.text(m.mot, x, y)
      x += (m.l ?? 0) + (j < ligne.mots.length - 1 && m.espace ? espace : 0)
    })
  })
  return lignes.length
}
