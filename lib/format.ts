// Formats d'affichage communs (montants FCFA, dates) et téléchargement d'un Blob.

const nombreEntier = (value: number | null | undefined) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(typeof value === "number" && Number.isFinite(value) ? value : 0)

// fr-FR sépare les milliers par une espace fine (U+202F), absente de certaines polices (Plus Jakarta Sans dans
// certains navigateurs) : le séparateur disparaît alors (« 65000 »). L'espace insécable U+00A0 s'affiche partout.
const insecable = (texte: string) => texte.replace(/\s/g, "\u00a0")
const entier = (value: number | null | undefined) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 0)

/** Nombre entier à l'écran : 65000 → « 65 000 » (espace insécable) ; 0 si la valeur est absente. */
export function formatNombre(value: number | null | undefined): string {
  return insecable(nombreEntier(value))
}

/** Montant signé : « +25 000 », « −14 000 » (vrai signe moins U+2212), « 0 ». */
export function formatSigne(value: number | null | undefined): string {
  const n = entier(value)
  return (n > 0 ? "+" : n < 0 ? "\u2212" : "") + formatNombre(Math.abs(n))
}

/** Montant à l'écran : « 6 000 FCFA », espaces insécables (jamais coupé en deux lignes), vrai signe moins. */
export function formatMontant(value: number | null | undefined): string {
  const n = entier(value)
  return `${n < 0 ? "\u2212" : ""}${formatNombre(Math.abs(n))}\u00a0FCFA`
}

/** Montant signé avec l'unité : « +25 000 FCFA », « −14 000 FCFA ». */
export function formatMontantSigne(value: number | null | undefined): string {
  return `${formatSigne(value)}\u00a0FCFA`
}

/** Ratio → pourcentage entier : 0.625 → « 63 % ». Le texte voisin dit toujours sur quoi il porte (guide § 3). */
export function formatPourcentage(ratio: number | null | undefined): string {
  const r = typeof ratio === "number" && Number.isFinite(ratio) ? ratio : 0
  return insecable(new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 0 }).format(r))
}

/** Pluriel français : 0 ou 1 → singulier. pluriel(3, "opération", "opérations") → « 3 opérations ». */
export function pluriel(n: number, un: string, plusieurs: string): string {
  return `${formatNombre(n)}\u00a0${Math.abs(n) > 1 ? plusieurs : un}`
}

/** Montant dans un PDF : espaces ordinaires (les polices embarquées n'ont pas toutes les espaces insécables). */
export function formatMontantPdf(value: number | null | undefined): string {
  return `${nombreEntier(value)} FCFA`.replace(/\s/g, " ")
}

export function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("fr-FR", withTime
    ? { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }
    : { day: "2-digit", month: "2-digit", year: "numeric" })
}

/** AAAA-MM-JJ local → ISO début de journée (UTC) pour les filtres de période. */
export function dayStartIso(day: string): string {
  return `${day}T00:00:00`
}

export function dayEndIso(day: string): string {
  return `${day}T23:59:59`
}

/** Valeur d'un <input type="datetime-local"> pour maintenant (heure locale). */
export function nowLocalInput(): string {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

/** <input type="datetime-local"> (heure locale) → ISO 8601 avec fuseau. */
export function localInputToIso(value: string): string {
  return new Date(value).toISOString()
}

/** ISO → valeur d'un <input type="datetime-local"> en heure locale. */
export function isoToLocalInput(value: string): string {
  const d = new Date(value)
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
