// Génération des PDF de badges et de diplômes dans le navigateur : polices, fonds neutres (public/documents/fonds),
// photos, puis dessin et téléchargement. Les textes de l'édition viennent des paramètres de l'édition (lib/edition.ts).
import { EDITION } from "../edition"
import { parametresPrets } from "../parametres-edition"
import { fondsNecessaires, planchesBadges, type FondsBadges, type TextesBadge } from "./badges"
import type { DispositionBadges } from "./mise-en-page"
import { diplomesPDF, type TextesDiplome } from "./diplomes"
import type { BadgeDonnees, DiplomeDonnees } from "./donnees"
import { chargerAvatars, chargerPhotos, fichierEnDataUrl } from "./images"
import { chargerPolices } from "./polices"

const FONDS = "/documents/fonds/"

export const textesBadge = (): TextesBadge => ({
  nomOfficiel: EDITION.nomOfficiel,
  version: EDITION.version, annee: EDITION.annee, dates: EDITION.dates, ville: EDITION.ville,
  telAccueil: EDITION.telAccueil, site: EDITION.site,
})

export const textesDiplome = (): TextesDiplome => ({
  nomOfficiel: EDITION.nomOfficiel, version: EDITION.version, organisation: EDITION.organisation, theme: EDITION.theme,
  themeSousTitre: EDITION.themeSousTitre, ville: EDITION.ville, dateCloture: EDITION.dateCloture,
  signataireNom: EDITION.signataireNom, signataireTitre: EDITION.signataireTitre,
})

/** Étape en cours, pour l'affichage de la progression. */
export type Etape = { libelle: string; faits?: number; total?: number }

export interface ResultatBadges {
  blob: Blob
  /** Clés des personnes dont la photo n'a pas pu être lue (avatar gris ou silhouette imprimé) */
  photosIllisibles: string[]
}

/** Badges (liste déjà triée) : PDF A4, recto-verso (par défaut) ou côte à côte. */
export async function genererBadges(
  liste: readonly BadgeDonnees[],
  options: { intercalaires?: boolean; disposition?: DispositionBadges; etape?: (e: Etape) => void } = {},
): Promise<ResultatBadges> {
  const { etape } = options
  etape?.({ libelle: "Chargement des polices et des fonds" })
  await parametresPrets()
  const [polices, fonds, avatars] = await Promise.all([chargerPolices(), chargerFondsBadges(liste), chargerAvatars()])
  const { photos, illisibles } = await chargerPhotos(liste, (faits, total) => etape?.({ libelle: "Chargement des photos", faits, total }))
  etape?.({ libelle: "Mise en page du PDF" })
  await new Promise((r) => setTimeout(r, 0)) // laisse l'interface afficher l'étape
  const doc = planchesBadges(liste, fonds, polices, textesBadge(), {
    photos, avatars, intercalaires: options.intercalaires, disposition: options.disposition,
  })
  return { blob: doc.output("blob"), photosIllisibles: illisibles }
}

async function chargerFondsBadges(liste: readonly BadgeDonnees[]): Promise<FondsBadges> {
  const fonds: FondsBadges = { recto: {}, verso: {} }
  await Promise.all(fondsNecessaires(liste).map(async ([face, cle]) => {
    fonds[face][cle] = await fichierEnDataUrl(`${FONDS}badge_${cle.replace("-", "_")}_${face}.jpg`)
  }))
  return fonds
}

export interface ResultatDiplomesNavigateur {
  blob: Blob | null
  /** Diplômes non générés (texte trop long) */
  refuses: DiplomeDonnees[]
}

/** Diplômes : un par page, A4 paysage. `signature` : data URL PNG facultative. */
export async function genererDiplomes(
  liste: readonly DiplomeDonnees[], options: { signature?: string | null; etape?: (e: Etape) => void } = {},
): Promise<ResultatDiplomesNavigateur> {
  options.etape?.({ libelle: "Chargement des polices et des fonds" })
  await parametresPrets()
  const profils = [...new Set(liste.map((d) => d.profil))]
  const [polices, ...images] = await Promise.all([
    chargerPolices(),
    ...profils.map((p) => fichierEnDataUrl(`${FONDS}diplome_${p}.jpg`)),
  ])
  const fonds = Object.fromEntries(profils.map((p, i) => [p, images[i] as string]))
  options.etape?.({ libelle: "Mise en page du PDF" })
  await new Promise((r) => setTimeout(r, 0))
  const { doc, refuses } = diplomesPDF(liste, fonds, polices as Record<string, string>, textesDiplome(), options.signature)
  return { blob: refuses.length === liste.length ? null : doc.output("blob"), refuses }
}

/** Téléchargement d'un PDF généré. */
export function telecharger(blob: Blob, nom: string): void {
  const url = URL.createObjectURL(blob)
  const lien = document.createElement("a")
  lien.href = url
  lien.download = nom
  document.body.appendChild(lien)
  lien.click()
  lien.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
