// Barres de défilement discrètes (refonte 2026-12-17) : la zone qui défile reçoit `data-defile`, que la feuille de
// style (app/globals.css) utilise pour afficher sa barre ; l'attribut est retiré peu après le dernier mouvement.
// Aucune donnée n'est lue ni conservée : seul l'élément qui défile est marqué.

export const ATTRIBUT_DEFILEMENT = "data-defile"
export const DELAI_DEFILEMENT_MS = 900

type Marquable = Pick<Element, "setAttribute" | "removeAttribute">
type DocumentDefilable = Pick<Document, "addEventListener" | "removeEventListener" | "documentElement" | "body">

const estMarquable = (cible: unknown): cible is Marquable =>
  typeof cible === "object" && cible !== null && typeof (cible as Marquable).setAttribute === "function"

/**
 * Écoute tous les défilements du document (phase de capture : le défilement d'un élément ne remonte pas).
 * Le défilement de la page est porté par `html`. Renvoie la fonction qui retire l'écoute et les marques.
 */
export function installerDefilementDiscret(doc: DocumentDefilable, delai = DELAI_DEFILEMENT_MS): () => void {
  const minuteries = new Map<Marquable, ReturnType<typeof setTimeout>>()

  const surDefilement = (event: Event) => {
    const source: unknown = event.target
    const cible = source === doc || source === doc.body ? doc.documentElement : source
    if (!estMarquable(cible)) return
    const enCours = minuteries.get(cible)
    // L'attribut n'est posé qu'au premier mouvement : pas de recalcul de style à chaque événement
    if (enCours === undefined) cible.setAttribute(ATTRIBUT_DEFILEMENT, "")
    else clearTimeout(enCours)
    minuteries.set(cible, setTimeout(() => {
      cible.removeAttribute(ATTRIBUT_DEFILEMENT)
      minuteries.delete(cible)
    }, delai))
  }

  doc.addEventListener("scroll", surDefilement, { capture: true, passive: true })
  return () => {
    doc.removeEventListener("scroll", surDefilement, { capture: true })
    for (const [cible, minuterie] of minuteries) {
      clearTimeout(minuterie)
      cible.removeAttribute(ATTRIBUT_DEFILEMENT)
    }
    minuteries.clear()
  }
}
