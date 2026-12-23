// Mise en page des badges et diplômes (lot 6, plan docs/taf/05_BADGES_DIPLOMES_PLAN.md § 3.5) — impression en interne.
// Les gabarits sont dessinés dans les coordonnées de la maquette v5 (badge 100 × 145 mm, diplôme 297 × 210 mm),
// puis réduits (échelle) et décalés (marges) sur la feuille. Logique pure, testée par tests/documents.test.mjs.

/** Gabarit d'un badge (unités de la maquette, mm). */
export const BADGE = { largeur: 100, hauteur: 145 } as const

/** Fond perdu ajouté autour des fonds de badge : 24 px à 300 dpi sur une largeur de 1181 px (≈ 2,03 mm). */
export const FOND_PERDU_BADGE = (24 * BADGE.largeur) / 1181

/** Planche A4 portrait : 4 badges (2 × 2) à 96 % avec 4 mm d'espace, centrés (marges ≈ 7 mm et 7,3 mm). */
export const PLANCHE = { largeur: 210, hauteur: 297, echelle: 0.96, espace: 4 } as const

/** Diplôme A4 paysage rendu à 94 %, centré (marges ≈ 8,9 mm et 6,3 mm). */
export const DIPLOME = { largeur: 297, hauteur: 210, echelle: 0.94 } as const

/** Distance minimale au bord de la feuille de tout élément imprimé (zone non imprimable des imprimantes de bureau). */
export const MARGE_IMPRIMABLE = 5

/** Origine (mm, sur la feuille) et échelle d'un gabarit : un point (x, y) du gabarit est posé en (x0 + k·x, y0 + k·y). */
export interface Cadre {
  x: number
  y: number
  k: number
}

const largeurBadge = BADGE.largeur * PLANCHE.echelle
const hauteurBadge = BADGE.hauteur * PLANCHE.echelle
const x0 = (PLANCHE.largeur - (2 * largeurBadge + PLANCHE.espace)) / 2
const y0 = (PLANCHE.hauteur - (2 * hauteurBadge + PLANCHE.espace)) / 2
/** Lignes de coupe horizontales (bords haut et bas des deux rangées), communes aux deux dispositions. */
const ordonneesLignes = [y0, y0 + hauteurBadge, y0 + hauteurBadge + PLANCHE.espace, y0 + 2 * hauteurBadge + PLANCHE.espace]

/** Les 4 emplacements d'une planche, dans l'ordre de lecture (haut gauche, haut droite, bas gauche, bas droite). */
export function cadresPlanche(): Cadre[] {
  return [0, 1, 2, 3].map((i) => ({
    x: x0 + (i % 2) * (largeurBadge + PLANCHE.espace),
    y: y0 + Math.floor(i / 2) * (hauteurBadge + PLANCHE.espace),
    k: PLANCHE.echelle,
  }))
}

/**
 * Emplacement du verso du badge n° i : colonnes inversées (miroir) pour un retournement bord long. Les colonnes sont
 * symétriques par rapport au centre de la feuille, le verso tombe donc exactement derrière le recto.
 */
export function cadreVerso(i: number): Cadre {
  return cadresPlanche()[i ^ 1]
}

/** Rectangle (mm, sur la feuille) occupé par le fond d'un badge, fond perdu compris. */
export function rectFondBadge(c: Cadre): { x: number; y: number; largeur: number; hauteur: number } {
  return {
    x: c.x - FOND_PERDU_BADGE * c.k,
    y: c.y - FOND_PERDU_BADGE * c.k,
    largeur: (BADGE.largeur + 2 * FOND_PERDU_BADGE) * c.k,
    hauteur: (BADGE.hauteur + 2 * FOND_PERDU_BADGE) * c.k,
  }
}

/** Segment [x1, y1, x2, y2] en mm. */
export type Segment = [number, number, number, number]

/** Repères (traits courts dans les marges) prolongeant les lignes verticales `xs` et horizontales `ys`. */
function reperes(xs: readonly number[], ys: readonly number[]): Segment[] {
  const debut = MARGE_IMPRIMABLE - 0.5
  const bas = PLANCHE.hauteur - debut
  const droite = PLANCHE.largeur - debut
  const [xMin, xMax, yMin, yMax] = [xs[0], xs[xs.length - 1], ys[0], ys[ys.length - 1]]
  const segments: Segment[] = []
  for (const x of xs) {
    segments.push([x, debut, x, yMin - 1], [x, yMax + 1, x, bas])
  }
  for (const y of ys) {
    segments.push([debut, y, xMin - 1, y], [xMax + 1, y, droite, y])
  }
  return segments
}

/**
 * Repères de coupe d'une planche : traits courts dans les marges, entre MARGE_IMPRIMABLE − 0,5 mm du bord et 1 mm
 * avant le badge, prolongeant chaque ligne de coupe (bords des badges).
 */
export function reperesDeCoupe(): Segment[] {
  const xs = [x0, x0 + largeurBadge, x0 + largeurBadge + PLANCHE.espace, x0 + 2 * largeurBadge + PLANCHE.espace]
  return reperes(xs, ordonneesLignes)
}

// ---------- Disposition « côte à côte » (décision du 2026-12-23 : variante à plier, recto-verso gardé au choix) ----------

/** recto-verso : page de rectos puis page de versos en miroir ; cote-a-cote : recto | verso jointifs, à plier. */
export type DispositionBadges = "recto-verso" | "cote-a-cote"

/** Badges par page selon la disposition. */
export const BADGES_PAR_PAGE: Readonly<Record<DispositionBadges, number>> = { "recto-verso": 4, "cote-a-cote": 2 }

/** Bord gauche du recto en côte à côte : la paire (2 × 96 mm) est centrée, le pli tombe au milieu de la feuille. */
const xPaire = (PLANCHE.largeur - 2 * largeurBadge) / 2

/**
 * Les 2 paires d'une page côte à côte (haut, bas) : recto à gauche, verso à droite, sans espace entre les deux. Le pli
 * est au milieu de la feuille : plier la feuille en deux bord contre bord amène le verso exactement derrière le recto.
 */
export function cadresCoteACote(): Array<{ recto: Cadre; verso: Cadre }> {
  return [0, 1].map((r) => {
    const y = y0 + r * (hauteurBadge + PLANCHE.espace)
    return { recto: { x: xPaire, y, k: PLANCHE.echelle }, verso: { x: xPaire + largeurBadge, y, k: PLANCHE.echelle } }
  })
}

/** Abscisse du pli en côte à côte (mm, sur la feuille). */
export const X_PLI = xPaire + largeurBadge

/**
 * Zone de dessin d'une face en côte à côte : fond perdu sur trois côtés, rien du côté du pli (le fond perdu
 * déborderait sur l'autre face).
 */
export function zoneFaceCoteACote(c: Cadre, face: "recto" | "verso"): { x: number; y: number; largeur: number; hauteur: number } {
  const r = rectFondBadge(c)
  const perdu = FOND_PERDU_BADGE * c.k
  return face === "recto"
    ? { ...r, largeur: r.largeur - perdu }
    : { ...r, x: r.x + perdu, largeur: r.largeur - perdu }
}

/** Repères d'une page côte à côte : coupe (contour des paires) et pli (milieu de la feuille, en pointillé). */
export function reperesCoteACote(): { coupe: Segment[]; pli: Segment[] } {
  const debut = MARGE_IMPRIMABLE - 0.5
  const yMin = ordonneesLignes[0]
  const yMax = ordonneesLignes[ordonneesLignes.length - 1]
  return {
    coupe: reperes([xPaire, xPaire + 2 * largeurBadge], ordonneesLignes),
    pli: [[X_PLI, debut, X_PLI, yMin - 1], [X_PLI, yMax + 1, X_PLI, PLANCHE.hauteur - debut]],
  }
}

/** Cadre du diplôme sur la feuille A4 paysage. */
export function cadreDiplome(): Cadre {
  const k = DIPLOME.echelle
  return { x: (DIPLOME.largeur * (1 - k)) / 2, y: (DIPLOME.hauteur * (1 - k)) / 2, k }
}
