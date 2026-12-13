// Silhouettes de photo d'identité (homme, femme voilée en jilbab, neutre) affichées quand une personne n'a pas de
// photo : une seule géométrie pour l'écran (components/common/id-photo-placeholder.tsx) et les PDF
// (lib/documents/dessin.ts). Logique pure, testée par tests/silhouettes.test.mjs.

export type Silhouette = "homme" | "femme" | "neutre"

const SEXE_HOMME = new Set(["M", "H", "HOMME", "MASCULIN", "GARCON"])
const SEXE_FEMME = new Set(["F", "FEMME", "FEMININ", "FILLE"])

/**
 * Silhouette selon le sexe enregistré. L'API n'écrit que « M » ou « F » ; les variantes en toutes lettres (avec ou
 * sans accents, toute casse) sont acceptées par prudence pour d'éventuelles données anciennes. Tout le reste : neutre.
 */
export function silhouetteFor(sexe: string | null | undefined): Silhouette {
  const valeur = (sexe ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase()
  if (SEXE_HOMME.has(valeur)) return "homme"
  if (SEXE_FEMME.has(valeur)) return "femme"
  return "neutre"
}

export const SILHOUETTE_LABELS: Record<Silhouette, string> = {
  homme: "Avatar d'homme : photo non fournie",
  femme: "Avatar de femme voilée : photo non fournie",
  neutre: "Silhouette neutre : photo non fournie",
}

/**
 * Avatars gris (public/avatars, 600 × 600 px, fond transparent) : photo par défaut du back-office et des impressions
 * (badges, bulletins) quand le sexe est connu (décision du 2026-12-13). Les avatars bleus restent ceux du site public.
 * Sexe inconnu : pas d'avatar, la silhouette neutre dessinée reste.
 */
export const AVATARS: Readonly<Partial<Record<Silhouette, string>>> = {
  homme: "/avatars/avatar-homme-gris.png",
  femme: "/avatars/avatar-femme-gris.png",
}

/** Adresse de l'avatar gris selon le sexe, ou null (sexe inconnu : silhouette neutre). */
export function avatarFor(sexe: string | null | undefined): string | null {
  return AVATARS[silhouetteFor(sexe)] ?? null
}

/** Libellé court des listes (la version complète est réservée au détail). */
export const PHOTO_NON_FOURNIE = "Photo non fournie"
/** Photo enregistrée mais impossible à afficher (adresse cassée, format illisible). */
export const PHOTO_INDISPONIBLE = "Photo indisponible"

// ---------- Géométrie (repère 120 × 150, format 4:5) ----------

export const CADRE = { largeur: 120, hauteur: 150 } as const

/**
 * Ton d'une forme : `figure` = couleur pleine ; `attenue` = figure à 80 % sur le fond ; `visage` = fond voilé à 20 %
 * par la figure (visage encadré par le voile) ; `aucun` = pas de remplissage (trait seul).
 */
export type Ton = "figure" | "attenue" | "visage" | "aucun"

export type Geometrie =
  | { type: "chemin"; d: string }
  | { type: "cercle"; cx: number; cy: number; r: number }
  | { type: "ellipse"; cx: number; cy: number; rx: number; ry: number }

export interface Forme {
  geometrie: Geometrie
  ton: Ton
  /** Liseré de la couleur du fond (épaisseur dans le repère 120 × 150), qui sépare deux formes voisines */
  lisere?: number
  /** Extrémités arrondies du liseré */
  arrondi?: boolean
}

export const SILHOUETTES: Record<Silhouette, readonly Forme[]> = {
  homme: [
    // Cou et visage
    { geometrie: { type: "chemin", d: "M50 76h20v14l-10 14-10-14z" }, ton: "attenue" },
    { geometrie: { type: "cercle", cx: 60, cy: 54, r: 23 }, ton: "attenue" },
    // Cheveux courts et épaules avec col en V, séparés du visage par un liseré
    { geometrie: { type: "chemin", d: "M37 52c0-17 10-27 23-27s23 10 23 27c-3-8-11-13-23-13s-20 5-23 13z" }, ton: "figure", lisere: 2 },
    { geometrie: { type: "chemin", d: "M12 150c0-36 17-55 38-60l10 14 10-14c21 5 38 24 38 60z" }, ton: "figure", lisere: 2 },
  ],
  femme: [
    // Voile et jilbab couvrant la tête, les épaules et le corps
    {
      geometrie: { type: "chemin", d: "M60 20c-21 0-31 17-31 37 0 13 3 23 9 30-17 8-29 28-31 63h106c-2-35-14-55-31-63 6-7 9-17 9-30 0-20-10-37-31-37z" },
      ton: "figure",
    },
    // Visage encadré par le voile
    { geometrie: { type: "ellipse", cx: 60, cy: 58, rx: 15, ry: 19 }, ton: "visage" },
    // Pli du voile sous le menton
    { geometrie: { type: "chemin", d: "M42 84q18 14 36 0" }, ton: "aucun", lisere: 2.5, arrondi: true },
  ],
  neutre: [
    { geometrie: { type: "cercle", cx: 60, cy: 56, r: 22 }, ton: "attenue" },
    { geometrie: { type: "chemin", d: "M16 150c0-36 19-58 44-58s44 22 44 58z" }, ton: "attenue", lisere: 2 },
  ],
}

// ---------- Couleurs d'impression (fixes : le thème de l'écran n'atteint jamais un PDF ni un aperçu papier) ----------

/** Mélange `couleur` (part `pct`) avec `fond`. */
export function melangeSur(couleur: string, fond: string, pct: number): string {
  const rvb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const a = rvb(couleur)
  const b = rvb(fond)
  return "#" + a.map((v, i) => Math.round(v * pct + b[i] * (1 - pct)).toString(16).padStart(2, "0")).join("").toUpperCase()
}

const FOND_IMPRESSION = "#E3E8EF"
const FIGURE_IMPRESSION = "#5B6678"

export type PaletteSilhouette = { readonly fond: string; readonly figure: string; readonly attenue: string; readonly visage: string }

/** Palette déclinée d'une figure posée sur un fond : figure atténuée (cheveux, corps neutre) et visage. */
const palette = (figure: string, fond: string): PaletteSilhouette => ({
  fond,
  figure,
  attenue: melangeSur(figure, fond, 0.8),
  visage: melangeSur(figure, fond, 0.2),
})

/**
 * Gris : écrans en version imprimable, bulletins, badges (silhouette neutre et secours si un avatar ne se charge pas),
 * fond des avatars à l'écran.
 */
export const PALETTE_IMPRESSION = palette(FIGURE_IMPRESSION, FOND_IMPRESSION)

// ---------- Chemins SVG → segments absolus (pour jsPDF) ----------

export type Segment =
  | { op: "M" | "L"; x: number; y: number }
  | { op: "C"; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { op: "Z" }

const ARITE: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, Z: 0 }

/**
 * Convertit un chemin SVG en segments absolus M / L / C / Z. Sous-ensemble utilisé par les silhouettes :
 * M L H V C S Q Z (absolus et relatifs, répétitions implicites) ; les quadratiques deviennent des cubiques.
 * Toute autre commande lève une erreur (détectée par les tests).
 */
export function segmentsChemin(d: string): Segment[] {
  const jetons = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? []
  const segments: Segment[] = []
  let i = 0
  let cmd = ""
  let x = 0, y = 0, debutX = 0, debutY = 0
  let ctrlX = 0, ctrlY = 0 // dernier point de contrôle cubique (pour S)
  const nombre = () => {
    const v = Number(jetons[i++])
    if (Number.isNaN(v)) throw new Error(`Chemin invalide : « ${d} »`)
    return v
  }
  while (i < jetons.length) {
    if (/[a-zA-Z]/.test(jetons[i])) {
      cmd = jetons[i++]
      if (!(cmd.toUpperCase() in ARITE)) throw new Error(`Commande de chemin non prise en charge : ${cmd}`)
    } else if (!cmd) {
      throw new Error(`Chemin invalide : « ${d} »`)
    }
    const rel = cmd === cmd.toLowerCase()
    const C = cmd.toUpperCase()
    const ox = rel ? x : 0, oy = rel ? y : 0
    const precedentCubique = segments.length > 0 && segments[segments.length - 1].op === "C"
    switch (C) {
      case "M":
        x = ox + nombre(); y = oy + nombre(); debutX = x; debutY = y
        segments.push({ op: "M", x, y })
        cmd = rel ? "l" : "L" // coordonnées suivantes = lignes
        break
      case "L":
        x = ox + nombre(); y = oy + nombre()
        segments.push({ op: "L", x, y })
        break
      case "H":
        x = ox + nombre()
        segments.push({ op: "L", x, y })
        break
      case "V":
        y = oy + nombre()
        segments.push({ op: "L", x, y })
        break
      case "C": {
        const x1 = ox + nombre(), y1 = oy + nombre(), x2 = ox + nombre(), y2 = oy + nombre()
        x = ox + nombre(); y = oy + nombre()
        segments.push({ op: "C", x1, y1, x2, y2, x, y })
        ctrlX = x2; ctrlY = y2
        break
      }
      case "S": {
        const x1 = precedentCubique ? 2 * x - ctrlX : x
        const y1 = precedentCubique ? 2 * y - ctrlY : y
        const x2 = ox + nombre(), y2 = oy + nombre()
        x = ox + nombre(); y = oy + nombre()
        segments.push({ op: "C", x1, y1, x2, y2, x, y })
        ctrlX = x2; ctrlY = y2
        break
      }
      case "Q": {
        const qx = ox + nombre(), qy = oy + nombre()
        const ex = ox + nombre(), ey = oy + nombre()
        segments.push({
          op: "C",
          x1: x + (2 / 3) * (qx - x), y1: y + (2 / 3) * (qy - y),
          x2: ex + (2 / 3) * (qx - ex), y2: ey + (2 / 3) * (qy - ey),
          x: ex, y: ey,
        })
        x = ex; y = ey
        break
      }
      case "Z":
        segments.push({ op: "Z" })
        x = debutX; y = debutY
        cmd = "" // aucune coordonnée implicite après Z
        if (i < jetons.length && !/[a-zA-Z]/.test(jetons[i])) throw new Error(`Chemin invalide : « ${d} »`)
        break
    }
  }
  return segments
}
