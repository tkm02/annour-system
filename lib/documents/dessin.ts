// Outils de dessin jsPDF communs aux badges et aux diplômes (tailles de police exprimées en mm).
import type { jsPDF } from "jspdf"
import QRCode from "qrcode"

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

/** Silhouette neutre à la place d'une photo absente. */
export function silhouette(doc: jsPDF, x: number, y: number, l: number, h: number, r: number): void {
  doc.saveGraphicsState()
  doc.setFillColor("#E3E8EF")
  doc.roundedRect(x, y, l, h, r, r, "F")
  doc.roundedRect(x, y, l, h, r, r, null)
  doc.clip()
  doc.discardPath()
  doc.setFillColor("#B6C1D1")
  doc.circle(x + l / 2, y + h * 0.38, l * 0.23, "F")
  doc.ellipse(x + l / 2, y + h * 1.02, l * 0.43, h * 0.36, "F")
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
