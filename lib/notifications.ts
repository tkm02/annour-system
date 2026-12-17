// Cloche des notifications (guide de refonte § 4.3, partie 6) : textes du compteur et des dates. Testé par
// tests/notifications.test.mjs. Les notifications et leur filtrage par rôle viennent de l'API (GET /notifications).

/** Compteur : masqué à 0, le nombre de 1 à 9, puis « 9+ ». */
export const texteCompteur = (n: number) => (n <= 0 ? "" : n > 9 ? "9+" : String(n))

/** aria-label du bouton : le nombre de non lues en toutes lettres. */
export const libelleCloche = (n: number) =>
  n <= 0 ? "Notifications" : `Notifications — ${n} non lue${n > 1 ? "s" : ""}`

/** Intervalle d'interrogation du compteur (décision du 2026-12-17), onglet visible seulement. */
export const INTERVALLE_COMPTEUR_MS = 60_000

const heure = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" })
const jourMois = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" })

/** « à l'instant », « il y a 5 min », « il y a 3 h », « hier à 14:05 », « 12 déc. ». */
export function quand(date: string, maintenant: Date = new Date()): string {
  const d = new Date(date)
  const secondes = Math.max(0, (maintenant.getTime() - d.getTime()) / 1000)
  if (secondes < 60) return "à l'instant"
  if (secondes < 3600) return `il y a ${Math.floor(secondes / 60)} min`
  const memeJour = d.toDateString() === maintenant.toDateString()
  if (memeJour) return `il y a ${Math.floor(secondes / 3600)} h`
  const hier = new Date(maintenant)
  hier.setDate(hier.getDate() - 1)
  if (d.toDateString() === hier.toDateString()) return `hier à ${heure.format(d)}`
  return jourMois.format(d)
}

/** Lien interne seulement (jamais une adresse externe venue de l'API). */
export const lienInterne = (lien: string | null | undefined) =>
  lien && lien.startsWith("/") && !lien.startsWith("//") ? lien : null
