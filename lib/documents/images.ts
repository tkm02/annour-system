// Chargement des images des badges dans le navigateur : fonds (JPEG statiques) et photos converties en JPEG
// recadré (jsPDF ne lit pas le WebP ; une photo réduite garde le PDF léger). Une photo illisible donne `null`
// (avatar gris ou silhouette) et est signalée, sans bloquer la génération.

import { AVATARS, PALETTE_IMPRESSION, type Silhouette } from "../silhouettes"

/** Taille des photos intégrées (ratio du cadre photo 30,8 × 40,8 mm). */
export const PHOTO = { largeur: 400, hauteur: 530 } as const

/** Taille (px) d'une photo intégrée. */
export type TaillePhoto = { readonly largeur: number; readonly hauteur: number }

/** URL Cloudinary transformée (JPEG, recadrage sur le visage) ; autre URL : inchangée. */
export function urlPhotoOptimisee(url: string, taille: TaillePhoto = PHOTO): string {
  if (!/^https:\/\/res\.cloudinary\.com\//.test(url) || !url.includes("/upload/")) return url
  return url.replace("/upload/", `/upload/f_jpg,q_85,c_fill,g_face,w_${taille.largeur},h_${taille.hauteur}/`)
}

/** URL Cloudinary d'un logo : JPEG sans recadrage (le logo est posé entier dans le cadre). */
export function urlLogoOptimisee(url: string): string {
  if (!/^https:\/\/res\.cloudinary\.com\//.test(url) || !url.includes("/upload/")) return url
  return url.replace("/upload/", `/upload/f_jpg,q_90,c_limit,w_${PHOTO.largeur * 2},h_${PHOTO.hauteur * 2}/`)
}

/** Lit un fichier servi par le back-office en data URL. */
export async function fichierEnDataUrl(url: string): Promise<string> {
  const reponse = await fetch(url)
  if (!reponse.ok) throw new Error(`Fichier introuvable : ${url} (${reponse.status})`)
  return blobEnDataUrl(await reponse.blob())
}

/** Contenu binaire en data URL. */
export function blobEnDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const lecteur = new FileReader()
    lecteur.onload = () => resolve(String(lecteur.result))
    lecteur.onerror = () => reject(lecteur.error)
    lecteur.readAsDataURL(blob)
  })
}

/**
 * Photo en data URL JPEG au format du cadre photo, ou null si elle ne peut pas être chargée.
 * « cover » : recadrée (photo d'identité) ; « contain » : image entière sur fond blanc (logo).
 * `fond` : couleur posée sous une image transparente (blanc par défaut) ; `taille` : photo réduite (vignette d'une liste).
 */
export function photoEnJpeg(
  url: string, mode: "cover" | "contain" = "cover", fond = "#FFFFFF", taille: TaillePhoto = PHOTO,
): Promise<string | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.crossOrigin = "anonymous"
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas")
        canvas.width = taille.largeur
        canvas.height = taille.hauteur
        const ctx = canvas.getContext("2d")
        if (!ctx || !image.naturalWidth) return resolve(null)
        const ajuste = mode === "contain" ? Math.min : Math.max
        const k = ajuste(taille.largeur / image.naturalWidth, taille.hauteur / image.naturalHeight)
        const l = image.naturalWidth * k
        const h = image.naturalHeight * k
        ctx.fillStyle = fond
        ctx.fillRect(0, 0, taille.largeur, taille.hauteur)
        ctx.drawImage(image, (taille.largeur - l) / 2, (taille.hauteur - h) / 2, l, h)
        resolve(canvas.toDataURL("image/jpeg", 0.85))
      } catch {
        resolve(null) // image « contaminée » (CORS) ou erreur de dessin
      }
    }
    image.onerror = () => resolve(null)
    image.src = mode === "contain" ? urlLogoOptimisee(url) : urlPhotoOptimisee(url, taille)
  })
}

/**
 * Photos de plusieurs personnes (6 téléchargements en parallèle au plus), à la taille `taille` (badges par défaut).
 * Renvoie les photos par clé et les clés dont la photo existe mais n'a pas pu être lue.
 */
export async function chargerPhotos(
  liste: ReadonlyArray<{ cle: string; photoUrl?: string | null; photoMode?: "cover" | "contain" }>,
  progression?: (faits: number, total: number) => void,
  taille: TaillePhoto = PHOTO,
): Promise<{ photos: Map<string, string | null>; illisibles: string[] }> {
  const photos = new Map<string, string | null>()
  const illisibles: string[] = []
  const aCharger = liste.filter((p) => p.photoUrl)
  // même image pour plusieurs badges (logo d'un stand) : un seul téléchargement
  const cache = new Map<string, Promise<string | null>>()
  let suivant = 0
  let faits = 0
  const travailleur = async () => {
    while (suivant < aCharger.length) {
      const p = aCharger[suivant++]
      const cle = `${p.photoMode ?? "cover"}|${p.photoUrl}`
      if (!cache.has(cle)) cache.set(cle, photoEnJpeg(p.photoUrl as string, p.photoMode, "#FFFFFF", taille))
      const data = await (cache.get(cle) as Promise<string | null>)
      photos.set(p.cle, data)
      if (!data) illisibles.push(p.cle)
      progression?.(++faits, aCharger.length)
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, aCharger.length) }, travailleur))
  return { photos, illisibles }
}

export type AvatarsCharges = Partial<Record<Silhouette, string | null>>

let avatarsEnCache: Promise<AvatarsCharges> | null = null

/**
 * Avatars gris (public/avatars) en JPEG au format du cadre photo, sur le fond clair des silhouettes : photo par défaut
 * des impressions quand le sexe est connu. Un avatar illisible vaut null (silhouette dessinée à la place). Chargés une
 * fois par session ; nouvel essai à l'appel suivant si l'un d'eux a échoué.
 */
export function chargerAvatars(): Promise<AvatarsCharges> {
  avatarsEnCache ??= (async () => {
    const entrees = Object.entries(AVATARS) as Array<[Silhouette, string]>
    const images = await Promise.all(entrees.map(([, url]) => photoEnJpeg(url, "cover", PALETTE_IMPRESSION.fond)))
    if (images.some((image) => !image)) avatarsEnCache = null
    return Object.fromEntries(entrees.map(([kind], i) => [kind, images[i]])) as AvatarsCharges
  })()
  return avatarsEnCache
}

/** Logo prêt pour jsPDF : image et ratio réel (largeur / hauteur), à respecter au dessin. */
export type LogoCharge = { data: string; ratio: number }

/** Logo réduit (PNG transparent, `largeurPx` de large) ; null s'il ne peut pas être chargé. */
export function logoEnPng(url: string, largeurPx = 480): Promise<LogoCharge | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => {
      try {
        if (!image.naturalWidth || !image.naturalHeight) return resolve(null)
        const ratio = image.naturalWidth / image.naturalHeight
        const canvas = document.createElement("canvas")
        canvas.width = largeurPx
        canvas.height = Math.round(largeurPx / ratio)
        const ctx = canvas.getContext("2d")
        if (!ctx) return resolve(null)
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
        resolve({ data: canvas.toDataURL("image/png"), ratio })
      } catch {
        resolve(null)
      }
    }
    image.onerror = () => resolve(null)
    image.src = url
  })
}
