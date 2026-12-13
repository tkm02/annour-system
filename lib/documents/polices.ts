// Polices des badges et diplômes (TTF sous licence OFL : public/documents/fonts/OFL.txt). Seules les 9 graisses
// réellement dessinées par jsPDF sont servies ; elles sont chargées à la demande, une fois par session.
import type { jsPDF } from "jspdf"

/** Fichier TTF → [famille jsPDF, style jsPDF]. */
export const POLICES: Readonly<Record<string, readonly [string, string]>> = {
  "PlusJakartaSans-Regular.ttf": ["Jakarta", "normal"],
  "PlusJakartaSans-SemiBold.ttf": ["Jakarta", "semibold"],
  "PlusJakartaSans-Bold.ttf": ["Jakarta", "bold"],
  "PlusJakartaSans-ExtraBold.ttf": ["Jakarta", "extrabold"],
  "CormorantGaramond-Medium.ttf": ["Cormorant", "normal"],
  "CormorantGaramond-Bold.ttf": ["Cormorant", "bold"],
  "CormorantGaramond-MediumItalic.ttf": ["Cormorant", "italic"],
  "CormorantGaramond-SemiBoldItalic.ttf": ["Cormorant", "semibolditalic"],
  "JetBrainsMono-Medium.ttf": ["Mono", "normal"],
}

/** Contenu base64 de chaque fichier TTF. */
export type PolicesChargees = Record<string, string>

export function enregistrerPolices(doc: jsPDF, polices: PolicesChargees): void {
  for (const [fichier, [famille, style]] of Object.entries(POLICES)) {
    const contenu = polices[fichier]
    if (!contenu) throw new Error(`Police manquante : ${fichier}`)
    doc.addFileToVFS(fichier, contenu)
    doc.addFont(fichier, famille, style)
  }
}

function enBase64(buffer: ArrayBuffer): string {
  const octets = new Uint8Array(buffer)
  let binaire = ""
  for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000))
  return btoa(binaire)
}

let enCours: Promise<PolicesChargees> | null = null

/** Navigateur : charge les TTF servis sous `base` (mis en cache pour la session ; nouvel essai après un échec). */
export function chargerPolices(base = "/documents/fonts/"): Promise<PolicesChargees> {
  if (!enCours) {
    enCours = Promise.all(
      Object.keys(POLICES).map(async (fichier) => {
        const reponse = await fetch(base + fichier)
        if (!reponse.ok) throw new Error(`Police introuvable : ${fichier} (${reponse.status})`)
        return [fichier, enBase64(await reponse.arrayBuffer())] as const
      }),
    ).then(Object.fromEntries)
    enCours.catch(() => { enCours = null })
  }
  return enCours
}
