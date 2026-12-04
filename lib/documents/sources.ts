// Chargement complet des listes paginées qui renvoient `{ total, data }` (fiches CO, visiteurs, stands) pour les
// badges et diplômes. `fetchAllPages` de lib/api.ts ne convient pas ici : il attend un tableau JSON + X-Total-Count.
// Testé par tests/documents.test.mjs.

/** Taille de page maximale acceptée par l'API (`MAX_LIMIT` de app/utils/pagination.py). */
export const PAGE_MAX = 1000

/** Toutes les pages d'une liste `{ total, data }`, dans l'ordre ; s'arrête sur une page vide (garde-fou). */
export async function toutesLesPages<T>(
  page: (skip: number, limit: number) => Promise<{ total: number; data: T[] }>,
  limite = PAGE_MAX,
): Promise<T[]> {
  const tous: T[] = []
  let total = Infinity
  for (let skip = 0; skip < total; skip += limite) {
    const reponse = await page(skip, limite)
    tous.push(...reponse.data)
    total = reponse.total
    if (reponse.data.length === 0) break
  }
  return tous
}
