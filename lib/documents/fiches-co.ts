// Export PDF des fiches du recensement CO pour la vérification : A4 paysage, une section par commission (chaque
// commission commence sur une nouvelle page), photo ou avatar à gauche, colonnes à largeur fixe (le texte trop long
// passe à la ligne puis est tronqué par « … », jamais sur la colonne voisine), case « Vérifié » à cocher à la main.
// Logique et mise en page pures, testées par tests/fiches-co-pdf.test.mjs ; chargement des ressources en bas de fichier
// (navigateur seulement). Données des fiches : liste de l'API (sans données médicales).
import { jsPDF } from "jspdf"

import type { ParticipationCOListe } from "../api"
import { sansAccents } from "../edition"
import { silhouetteFor, type Silhouette } from "../silhouettes"
import { GRIS, melange, photoCouverture, police, silhouette } from "./dessin"
import { chargerAvatars, chargerPhotos, type TaillePhoto } from "./images"
import { chargerPolices, enregistrerPolices, type PolicesChargees } from "./polices"

/** Champs d'une fiche utilisés par le PDF. */
export type FicheCOPdf = Pick<
  ParticipationCOListe,
  "id" | "nom" | "prenoms" | "sexe" | "telephone" | "email" | "photo_url" | "commission" | "qualite" | "type" | "statut_fiche"
>

export interface GroupeCommission {
  commission: string
  fiches: FicheCOPdf[]
}

// ---------------------------------------------------------------------------
// Données : regroupement et libellés
// ---------------------------------------------------------------------------

/** Ordre d'une commission : direction d'abord, puis membres ; qualité absente ou inconnue en dernier. */
const RANG_QUALITE: Record<string, number> = {
  manager_general: 0,
  manager_general_adjoint: 1,
  responsable: 2,
  responsable_adjoint: 3,
  membre: 4,
}

const QUALITES: Record<string, string> = {
  membre: "Membre",
  responsable: "Responsable",
  responsable_adjoint: "Responsable adjoint",
  manager_general: "Manager Général",
  manager_general_adjoint: "Manager Général Adjoint",
}
const TYPES: Record<string, string> = { ancien: "Ancien", nouveau: "Nouveau" }
const STATUTS: Record<string, { libelle: string; couleur: string }> = {
  soumise: { libelle: "Soumise", couleur: "#0369A1" },
  a_verifier: { libelle: "À vérifier", couleur: "#B45309" },
  validee: { libelle: "Validée", couleur: "#15803D" },
  rejetee: { libelle: "Rejetée", couleur: "#B91C1C" },
}

const libelle = (table: Record<string, string>, code: string | null | undefined) =>
  code ? (Object.hasOwn(table, code) ? table[code] : code) : ""

const comparer = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base" })

/**
 * Fiches regroupées par commission (ordre alphabétique) ; dans une commission : qualité (direction d'abord), nom,
 * prénoms. Ordre indépendant du tri de l'écran : c'est un document de vérification.
 */
export function grouperParCommission(fiches: readonly FicheCOPdf[]): GroupeCommission[] {
  const groupes = new Map<string, FicheCOPdf[]>()
  for (const f of fiches) {
    const commission = (f.commission ?? "").trim() || "Sans commission"
    groupes.set(commission, [...(groupes.get(commission) ?? []), f])
  }
  const rang = (f: FicheCOPdf) => RANG_QUALITE[f.qualite ?? ""] ?? 5
  return [...groupes.entries()]
    .sort(([a], [b]) => comparer(a, b))
    .map(([commission, liste]) => ({
      commission,
      fiches: [...liste].sort((a, b) => rang(a) - rang(b) || comparer(a.nom, b.nom) || comparer(a.prenoms, b.prenoms) || comparer(a.id, b.id)),
    }))
}

/** Effectifs d'un groupe (en-tête et récapitulatif). */
export function effectifs(fiches: readonly FicheCOPdf[]) {
  return {
    total: fiches.length,
    anciens: fiches.filter((f) => f.type === "ancien").length,
    nouveaux: fiches.filter((f) => f.type === "nouveau").length,
    validees: fiches.filter((f) => f.statut_fiche === "validee").length,
  }
}

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`

/** « 12 membres · 5 anciens · 7 nouveaux » */
export function resumeEffectifs(fiches: readonly FicheCOPdf[]): string {
  const e = effectifs(fiches)
  return [pluriel(e.total, "membre"), pluriel(e.anciens, "ancien"), pluriel(e.nouveaux, "nouveau", "nouveaux")].join(" · ")
}

/** Partie de nom de fichier : sans accents, lettres et chiffres séparés par « _ », 40 caractères au plus. */
export function segmentFichier(texte: string): string {
  return sansAccents(texte).replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40).replace(/_+$/, "")
}

/** fiches_co_ANNOUR26_Communication.pdf ; sans commission : fiches_co_ANNOUR26_toutes_commissions.pdf */
export function nomFichierFichesCO(edition: string | null | undefined, commission?: string | null): string {
  const code = segmentFichier(edition ?? "")
  const portee = commission ? segmentFichier(commission) || "commission" : "toutes_commissions"
  return ["fiches_co", code, portee].filter(Boolean).join("_") + ".pdf"
}

// ---------------------------------------------------------------------------
// Mise en page (mm, A4 paysage)
// ---------------------------------------------------------------------------

export const PAGE = { largeur: 297, hauteur: 210, marge: 12 } as const

const BLEU = "#004576"
const VERT = "#AACD06"
const TEXTE = "#1F2937"
const BORDURE = "#D9DEE5"

const Y_TABLEAU = 31
const H_ENTETE_TABLEAU = 9
const Y_LIGNES = Y_TABLEAU + H_ENTETE_TABLEAU
const Y_BAS = PAGE.hauteur - 15
const PADDING = 1.6

/** Hauteur d'une ligne de fiche (photo 10,5 × 13,8 mm) : 10 fiches par page. */
export const H_LIGNE = 15.5
/** Fiches par page du tableau. */
export const LIGNES_PAR_PAGE = Math.floor((Y_BAS - Y_LIGNES) / H_LIGNE)

/** Photo d'une ligne (mm) et vignette chargée (px, même ratio ≈ 300 dpi et plus). */
const PHOTO_MM = { largeur: 10.5, hauteur: 13.8 } as const
export const VIGNETTE: TaillePhoto = { largeur: 180, hauteur: 236 }

type CleColonne = "numero" | "photo" | "nom" | "prenoms" | "qualite" | "type" | "telephone" | "email" | "statut" | "verifie"

/** Colonnes du tableau : largeurs fixes (mm) dont la somme est la largeur utile de la page. */
export const COLONNES: ReadonlyArray<{ cle: CleColonne; titre: string; largeur: number; centre?: boolean }> = [
  { cle: "numero", titre: "N°", largeur: 9, centre: true },
  { cle: "photo", titre: "Photo", largeur: 15, centre: true },
  { cle: "nom", titre: "Nom", largeur: 40 },
  { cle: "prenoms", titre: "Prénoms", largeur: 42 },
  { cle: "qualite", titre: "Qualité", largeur: 33 },
  { cle: "type", titre: "Ancien / nouveau", largeur: 21 },
  { cle: "telephone", titre: "Téléphone", largeur: 25 },
  { cle: "email", titre: "Email", largeur: 54 },
  { cle: "statut", titre: "Statut", largeur: 20, centre: true },
  { cle: "verifie", titre: "Vérifié", largeur: 14, centre: true },
]

/** Pages d'une section : au moins une (commission vide : page avec la mention « Aucune fiche »). */
export const pagesSection = (n: number) => Math.max(1, Math.ceil(n / LIGNES_PAR_PAGE))

const H_LIGNE_RECAP = 7
/** Commissions par page du récapitulatif (une ligne de total en plus sur la dernière page). */
export const RECAP_PAR_PAGE = Math.floor((Y_BAS - Y_LIGNES - H_LIGNE_RECAP) / H_LIGNE_RECAP)

/** Pages du récapitulatif pour `n` commissions. */
export const pagesRecapitulatif = (n: number) => Math.max(1, Math.ceil(n / RECAP_PAR_PAGE))

/**
 * Lignes d'un texte dans une largeur donnée (police déjà choisie) : coupure aux espaces, mot trop long coupé par
 * caractères, au plus `maxLignes` lignes, la dernière terminée par « … » si le texte ne tient pas.
 */
export function lignesAjustees(doc: jsPDF, texte: string, maxL: number, maxLignes: number): string[] {
  const propre = texte.replace(/\s+/g, " ").trim()
  if (!propre || maxLignes < 1) return []
  const lignes: string[] = []
  for (const morceau of doc.splitTextToSize(propre, maxL) as string[]) {
    let reste = morceau.trim()
    while (reste && doc.getTextWidth(reste) > maxL) {
      let n = reste.length - 1
      while (n > 1 && doc.getTextWidth(reste.slice(0, n)) > maxL) n--
      lignes.push(reste.slice(0, n))
      reste = reste.slice(n)
    }
    if (reste) lignes.push(reste)
  }
  if (lignes.length <= maxLignes) return lignes
  const gardees = lignes.slice(0, maxLignes)
  let derniere = gardees[maxLignes - 1]
  while (derniere && doc.getTextWidth(`${derniere}…`) > maxL) derniere = derniere.slice(0, -1)
  gardees[maxLignes - 1] = `${derniere.trimEnd()}…`
  return gardees
}

/** Email sur deux lignes au plus : coupé avant « @ » s'il ne tient pas sur une ligne. */
export function lignesEmail(doc: jsPDF, email: string, maxL: number): string[] {
  const propre = email.trim()
  if (!propre) return []
  if (doc.getTextWidth(propre) <= maxL) return [propre]
  const arobase = propre.lastIndexOf("@")
  if (arobase <= 0) return lignesAjustees(doc, propre, maxL, 2)
  return [
    ...lignesAjustees(doc, propre.slice(0, arobase), maxL, 1),
    ...lignesAjustees(doc, propre.slice(arobase), maxL, 1),
  ]
}

/** Textes de l'édition et date de génération imprimés sur chaque page. */
export interface TextesFichesCO {
  /** ex. « An-Nour 8ème édition · 23 au 29 décembre 2026 » */
  edition: string
  /** Date et heure de génération */
  genereLe: Date
}

export interface RessourcesFichesCO {
  polices: PolicesChargees
  /** Photos (data URL JPEG) par id de fiche ; absente ou null : avatar ou silhouette */
  photos?: ReadonlyMap<string, string | null>
  /** Avatars gris par silhouette (data URL JPEG) ; absent : silhouette dessinée */
  avatars?: Readonly<Partial<Record<Silhouette, string | null>>>
  /** Logo An-Nour (data URL PNG) et ratio largeur / hauteur */
  logo?: { data: string; ratio: number } | null
}

const deux = (n: number) => String(n).padStart(2, "0")
/** « 13/12/2026 à 14:05 » (heure locale) */
export const dateGeneration = (d: Date) =>
  `${deux(d.getDate())}/${deux(d.getMonth() + 1)}/${d.getFullYear()} à ${deux(d.getHours())}:${deux(d.getMinutes())}`

/**
 * Document PDF des fiches : `recapitulatif` ajoute en tête un tableau des effectifs par commission avec la page de
 * début de chaque section (document « toutes commissions »).
 */
export function fichesCoPDF(
  groupes: readonly GroupeCommission[], ressources: RessourcesFichesCO, textes: TextesFichesCO,
  options: { recapitulatif?: boolean } = {},
): jsPDF {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true })
  enregistrerPolices(doc, ressources.polices)
  const M = PAGE.marge
  const droite = PAGE.largeur - M

  const entete = (titreDroite: string, sousTitreDroite: string) => {
    let x = M
    if (ressources.logo) {
      const h = 15
      const l = h * ressources.logo.ratio
      doc.addImage(ressources.logo.data, "PNG", M, 8, l, h, "logo-annour", "FAST")
      x = M + l + 4
    }
    police(doc, "Jakarta", "extrabold", 5, BLEU)
    doc.text("Comité d'organisation", x, 14)
    police(doc, "Jakarta", "semibold", 3.2, TEXTE)
    doc.text("Fiches de recensement : liste de vérification", x, 19)
    police(doc, "Jakarta", "normal", 2.8, GRIS)
    doc.text(textes.edition, x, 23.5)

    const maxDroite = droite - x - 90
    police(doc, "Jakarta", "extrabold", 5, BLEU)
    const titre = lignesAjustees(doc, titreDroite, Math.max(60, maxDroite), 1)[0] ?? ""
    doc.text(titre, droite, 14, { align: "right" })
    police(doc, "Jakarta", "semibold", 3, TEXTE)
    doc.text(sousTitreDroite, droite, 19.5, { align: "right" })

    doc.setFillColor(BLEU)
    doc.rect(M, 26.2, PAGE.largeur - 2 * M, 0.7, "F")
    doc.setFillColor(VERT)
    doc.rect(M, 26.9, 40, 0.7, "F")
  }

  const enteteTableau = (colonnes: ReadonlyArray<{ titre: string; largeur: number; centre?: boolean }>) => {
    doc.setFillColor(BLEU)
    doc.rect(M, Y_TABLEAU, PAGE.largeur - 2 * M, H_ENTETE_TABLEAU, "F")
    police(doc, "Jakarta", "bold", 2.6, "#FFFFFF")
    let x = M
    for (const c of colonnes) {
      const lignes = lignesAjustees(doc, c.titre, c.largeur - 2 * PADDING, 2)
      const y0 = Y_TABLEAU + H_ENTETE_TABLEAU / 2 - ((lignes.length - 1) * 3.1) / 2 + 0.9
      lignes.forEach((l, i) => {
        if (c.centre) doc.text(l, x + c.largeur / 2, y0 + i * 3.1, { align: "center" })
        else doc.text(l, x + PADDING, y0 + i * 3.1)
      })
      x += c.largeur
    }
  }

  /** Texte d'une cellule, centré verticalement dans la ligne. */
  const cellule = (lignes: string[], x: number, l: number, yLigne: number, h: number, pas: number, centre = false) => {
    const y0 = yLigne + h / 2 - ((lignes.length - 1) * pas) / 2 + 1
    lignes.forEach((t, i) => {
      if (centre) doc.text(t, x + l / 2, y0 + i * pas, { align: "center" })
      else doc.text(t, x + PADDING, y0 + i * pas)
    })
  }

  const ligneFiche = (f: FicheCOPdf, numero: number, y: number, zebre: boolean) => {
    if (zebre) {
      doc.setFillColor("#F4F7FA")
      doc.rect(M, y, PAGE.largeur - 2 * M, H_LIGNE, "F")
    }
    let x = M
    for (const c of COLONNES) {
      const utile = c.largeur - 2 * PADDING
      switch (c.cle) {
        case "numero":
          police(doc, "Jakarta", "semibold", 2.7, GRIS)
          cellule([String(numero)], x, c.largeur, y, H_LIGNE, 3.3, true)
          break
        case "photo": {
          const px = x + (c.largeur - PHOTO_MM.largeur) / 2
          const py = y + (H_LIGNE - PHOTO_MM.hauteur) / 2
          const photo = ressources.photos?.get(f.id)
          const kind = silhouetteFor(f.sexe)
          const avatar = ressources.avatars?.[kind]
          if (photo) photoCouverture(doc, photo, `photo-${f.id}`, px, py, PHOTO_MM.largeur, PHOTO_MM.hauteur, 1)
          else if (avatar) photoCouverture(doc, avatar, `avatar-${kind}`, px, py, PHOTO_MM.largeur, PHOTO_MM.hauteur, 1)
          else silhouette(doc, kind, px, py, PHOTO_MM.largeur, PHOTO_MM.hauteur, 1)
          doc.setDrawColor(BORDURE)
          doc.setLineWidth(0.2)
          doc.roundedRect(px, py, PHOTO_MM.largeur, PHOTO_MM.hauteur, 1, 1, "S")
          break
        }
        case "nom":
          police(doc, "Jakarta", "bold", 3, TEXTE)
          cellule(lignesAjustees(doc, f.nom.toUpperCase(), utile, 2), x, c.largeur, y, H_LIGNE, 3.6)
          break
        case "prenoms":
          police(doc, "Jakarta", "normal", 3, TEXTE)
          cellule(lignesAjustees(doc, f.prenoms, utile, 2), x, c.largeur, y, H_LIGNE, 3.6)
          break
        case "qualite":
          police(doc, "Jakarta", "normal", 2.8, TEXTE)
          cellule(lignesAjustees(doc, libelle(QUALITES, f.qualite) || "—", utile, 2), x, c.largeur, y, H_LIGNE, 3.4)
          break
        case "type":
          police(doc, "Jakarta", f.type === "nouveau" ? "semibold" : "normal", 2.8, f.type === "nouveau" ? BLEU : TEXTE)
          cellule(lignesAjustees(doc, libelle(TYPES, f.type) || "—", utile, 1), x, c.largeur, y, H_LIGNE, 3.4)
          break
        case "telephone":
          police(doc, "Jakarta", "normal", 2.8, TEXTE)
          cellule(lignesAjustees(doc, f.telephone ?? "—", utile, 2), x, c.largeur, y, H_LIGNE, 3.4)
          break
        case "email":
          police(doc, "Jakarta", "normal", 2.6, TEXTE)
          cellule(f.email ? lignesEmail(doc, f.email, utile) : ["—"], x, c.largeur, y, H_LIGNE, 3.2)
          break
        case "statut": {
          const s = STATUTS[f.statut_fiche] ?? { libelle: f.statut_fiche || "—", couleur: GRIS }
          police(doc, "Jakarta", "semibold", 2.5, s.couleur)
          const texte = lignesAjustees(doc, s.libelle, utile - 2, 1)[0] ?? ""
          const l = Math.min(utile, doc.getTextWidth(texte) + 3)
          doc.setFillColor(melange(s.couleur, 0.12))
          doc.roundedRect(x + (c.largeur - l) / 2, y + H_LIGNE / 2 - 2.3, l, 4.6, 2.3, 2.3, "F")
          doc.text(texte, x + c.largeur / 2, y + H_LIGNE / 2 + 0.9, { align: "center" })
          break
        }
        case "verifie":
          doc.setDrawColor(GRIS)
          doc.setLineWidth(0.3)
          doc.roundedRect(x + c.largeur / 2 - 2.5, y + H_LIGNE / 2 - 2.5, 5, 5, 0.6, 0.6, "S")
          break
      }
      x += c.largeur
    }
    doc.setDrawColor(BORDURE)
    doc.setLineWidth(0.2)
    doc.line(M, y + H_LIGNE, droite, y + H_LIGNE)
  }

  const texteVide = (y: number, texte: string) => {
    police(doc, "Jakarta", "normal", 3, GRIS)
    doc.text(texte, PAGE.largeur / 2, y + 10, { align: "center" })
  }

  // Récapitulatif réservé en tête (rempli à la fin, quand les pages de début sont connues)
  const nbRecap = options.recapitulatif ? pagesRecapitulatif(groupes.length) : 0
  for (let i = 1; i < nbRecap; i++) doc.addPage()
  const debuts: number[] = []
  let premiere = nbRecap === 0

  for (const g of groupes) {
    const resume = resumeEffectifs(g.fiches)
    const nbPages = pagesSection(g.fiches.length)
    for (let p = 0; p < nbPages; p++) {
      if (premiere) premiere = false
      else doc.addPage()
      if (p === 0) debuts.push(doc.getNumberOfPages())
      entete(g.commission, nbPages > 1 ? `${resume} · page ${p + 1}/${nbPages} de la commission` : resume)
      enteteTableau(COLONNES)
      const tranche = g.fiches.slice(p * LIGNES_PAR_PAGE, (p + 1) * LIGNES_PAR_PAGE)
      if (tranche.length === 0) texteVide(Y_LIGNES, "Aucune fiche pour cette commission.")
      tranche.forEach((f, i) => ligneFiche(f, p * LIGNES_PAR_PAGE + i + 1, Y_LIGNES + i * H_LIGNE, i % 2 === 1))
    }
  }
  if (groupes.length === 0 && nbRecap === 0) {
    entete("Aucune commission", "0 membre")
    enteteTableau(COLONNES)
    texteVide(Y_LIGNES, "Aucune fiche ne correspond aux critères choisis.")
  }

  if (nbRecap > 0) {
    const cols = [
      { titre: "Commission", largeur: 133 },
      { titre: "Membres", largeur: 28, centre: true },
      { titre: "Anciens", largeur: 28, centre: true },
      { titre: "Nouveaux", largeur: 28, centre: true },
      { titre: "Fiches validées", largeur: 28, centre: true },
      { titre: "Page", largeur: 28, centre: true },
    ]
    const toutes = groupes.flatMap((g) => g.fiches)
    const lignes: Array<{ valeurs: string[]; total?: boolean }> = groupes.map((g, i) => {
      const e = effectifs(g.fiches)
      return { valeurs: [g.commission, String(e.total), String(e.anciens), String(e.nouveaux), String(e.validees), String(debuts[i])] }
    })
    const t = effectifs(toutes)
    lignes.push({ valeurs: ["Total", String(t.total), String(t.anciens), String(t.nouveaux), String(t.validees), ""], total: true })
    for (let p = 0; p < nbRecap; p++) {
      doc.setPage(p + 1)
      entete("Récapitulatif par commission", `${pluriel(groupes.length, "commission")} · ${resumeEffectifs(toutes)}`)
      enteteTableau(cols)
      // la ligne de total suit la dernière commission (place réservée par RECAP_PAR_PAGE)
      const tranche = lignes.slice(p * RECAP_PAR_PAGE, p === nbRecap - 1 ? undefined : (p + 1) * RECAP_PAR_PAGE)
      tranche.forEach((ligne, i) => {
        const y = Y_LIGNES + i * H_LIGNE_RECAP
        if (ligne.total) {
          doc.setFillColor(melange(BLEU, 0.08))
          doc.rect(M, y, PAGE.largeur - 2 * M, H_LIGNE_RECAP, "F")
        } else if (i % 2 === 1) {
          doc.setFillColor("#F4F7FA")
          doc.rect(M, y, PAGE.largeur - 2 * M, H_LIGNE_RECAP, "F")
        }
        let x = M
        cols.forEach((c, j) => {
          police(doc, "Jakarta", ligne.total || j === 0 ? "semibold" : "normal", 2.9, TEXTE)
          const texte = lignesAjustees(doc, ligne.valeurs[j], c.largeur - 2 * PADDING, 1)
          cellule(texte, x, c.largeur, y, H_LIGNE_RECAP, 3.4, c.centre)
          x += c.largeur
        })
        doc.setDrawColor(BORDURE)
        doc.setLineWidth(0.2)
        doc.line(M, y + H_LIGNE_RECAP, droite, y + H_LIGNE_RECAP)
      })
    }
  }

  // Pied de page : mention de confidentialité, date de génération, pagination
  const total = doc.getNumberOfPages()
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    doc.setDrawColor(BORDURE)
    doc.setLineWidth(0.2)
    doc.line(M, PAGE.hauteur - 11, droite, PAGE.hauteur - 11)
    police(doc, "Jakarta", "normal", 2.4, GRIS)
    doc.text(
      `Document interne contenant des données personnelles : ne pas diffuser. Généré le ${dateGeneration(textes.genereLe)}.`,
      M, PAGE.hauteur - 7,
    )
    police(doc, "Jakarta", "semibold", 2.4, GRIS)
    doc.text(`Page ${p} / ${total}`, droite, PAGE.hauteur - 7, { align: "right" })
  }
  return doc
}

// ---------------------------------------------------------------------------
// Navigateur : chargement des ressources
// ---------------------------------------------------------------------------

/** Logo réduit (PNG transparent, `largeurPx` de large) ; null s'il ne peut pas être chargé. */
function logoEnPng(url: string, largeurPx = 480): Promise<{ data: string; ratio: number } | null> {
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

/**
 * Polices, logo, avatars et photos (vignettes) nécessaires au PDF. Une photo illisible donne l'avatar ou la
 * silhouette et son id est renvoyé dans `illisibles`.
 */
export async function chargerRessourcesFichesCO(
  fiches: readonly FicheCOPdf[], progression?: (faits: number, total: number) => void,
): Promise<{ ressources: RessourcesFichesCO; illisibles: string[] }> {
  const [polices, logo, avatars, { photos, illisibles }] = await Promise.all([
    chargerPolices(),
    logoEnPng("/ANNOUR.png"),
    chargerAvatars(),
    chargerPhotos(fiches.map((f) => ({ cle: f.id, photoUrl: f.photo_url })), progression, VIGNETTE),
  ])
  return { ressources: { polices, logo, avatars, photos }, illisibles }
}
