// Période de dates (guide des écrans métier, § 4.4) : durée, raccourcis et limite (import du relevé Wave : 31 jours).
// Dates au format AAAA-MM-JJ (valeur d'un <input type="date">), en heure locale. Logique pure, testée par
// tests/periode.test.mjs.

export interface Periode {
  debut: string
  fin: string
}

const JOUR_MS = 86_400_000

function versDate(jour: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(jour)
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(d.getTime()) ? null : d
}

/** Date locale → AAAA-MM-JJ. */
export function versJour(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const jj = String(d.getDate()).padStart(2, "0")
  return `${d.getFullYear()}-${mm}-${jj}`
}

/** Nombre de jours couverts, bornes comprises (11 → 17 : 7 jours) ; 0 si la période est invalide ou inversée. */
export function dureeJours(p: Periode): number {
  const a = versDate(p.debut)
  const b = versDate(p.fin)
  if (!a || !b || b < a) return 0
  return Math.round((b.getTime() - a.getTime()) / JOUR_MS) + 1
}

/** « 11/12/2026 » */
export function jourAffiche(jour: string): string {
  const d = versDate(jour)
  return d ? `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}` : "—"
}

/** Libellé d'une période : « 11/12/2026 → 17/12/2026 » et sa durée « 7 jours ». */
export function libellePeriode(p: Periode): { dates: string; duree: string } {
  const n = dureeJours(p)
  return { dates: `${jourAffiche(p.debut)} → ${jourAffiche(p.fin)}`, duree: n ? `${n} jour${n > 1 ? "s" : ""}` : "" }
}

/** Erreur à afficher (ou null) : dates manquantes, fin avant début, période plus longue que `maxJours`. */
export function erreurPeriode(p: Periode, maxJours?: number): string | null {
  if (!versDate(p.debut) || !versDate(p.fin)) return "Choisissez les deux dates."
  if (dureeJours(p) === 0) return "La date de fin précède la date de début."
  if (maxJours && dureeJours(p) > maxJours) return `${maxJours} jours au plus par import.`
  return null
}

/** Raccourcis : 7 derniers jours (aujourd'hui compris), ce mois-ci (jusqu'à aujourd'hui). */
export function raccourcisPeriode(aujourdhui: Date = new Date()): { id: string; label: string; periode: Periode }[] {
  const fin = versJour(aujourdhui)
  const debut7 = versJour(new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), aujourdhui.getDate() - 6))
  const debutMois = versJour(new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), 1))
  return [
    { id: "7j", label: "7 derniers jours", periode: { debut: debut7, fin } },
    { id: "mois", label: "Ce mois-ci", periode: { debut: debutMois, fin } },
  ]
}
