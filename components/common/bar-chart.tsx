"use client"

import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

/**
 * Barres d'une seule série (une teinte : bleu de marque, contraste ≥ 3:1 sur fond clair ;
 * le vert de marque #AACD06 échoue à 1,8:1). Pas de légende : le titre nomme la série.
 * Valeurs toujours écrites ; la vue verticale ajoute un tableau pour les lecteurs d'écran.
 */
export interface BarDatum {
  label: string
  value: number
}

interface SimpleBarChartProps {
  data: BarDatum[]
  /** Nom de la série (tooltip et tableau) */
  seriesName: string
  formatValue?: (value: number) => string
  orientation?: "horizontal" | "vertical"
  height?: number
}

const MARK = "var(--chart-1)"
const INK_MUTED = "var(--muted-foreground)"

function ChartTooltip({ active, payload, seriesName, formatValue }: {
  active?: boolean
  payload?: Array<{ payload: BarDatum }>
  seriesName: string
  formatValue: (value: number) => string
}) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-sm shadow-md">
      <p className="font-medium text-foreground">{d.label}</p>
      <p className="text-muted-foreground">
        {seriesName} : <span className="text-foreground">{formatValue(d.value)}</span>
      </p>
    </div>
  )
}

export default function SimpleBarChart({
  data,
  seriesName,
  formatValue = (v) => String(v),
  orientation = "horizontal",
  height,
}: SimpleBarChartProps) {
  if (data.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Aucune donnée pour le moment.</p>
  }
  // Barres horizontales : libellé et valeur au-dessus de chaque barre, pour garder toute la largeur à la barre
  if (orientation === "horizontal") {
    const max = Math.max(...data.map((d) => d.value), 0)
    return (
      <ul role="list" aria-label={seriesName} className="space-y-3">
        {data.map((d) => (
          <li key={d.label}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 break-words text-muted-foreground">{d.label}</span>
              <span className="shrink-0 whitespace-nowrap font-medium tabular-nums">{formatValue(d.value)}</span>
            </div>
            <div className="mt-1 h-3" aria-hidden="true">
              <div className="h-full min-w-0.5 rounded-r" style={{ width: max > 0 ? `${(d.value / max) * 100}%` : 0, background: MARK }} />
            </div>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div>
      <div aria-hidden="true" style={{ height: height ?? 240 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="25%">
            <CartesianGrid stroke="var(--border)" strokeDasharray="0" vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "var(--border)" }} tick={{ fill: INK_MUTED, fontSize: 12 }} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} tick={{ fill: INK_MUTED, fontSize: 12 }} />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.5 }}
              content={<ChartTooltip seriesName={seriesName} formatValue={formatValue} />}
            />
            <Bar dataKey="value" fill={MARK} radius={[4, 4, 0, 0]} maxBarSize={28}>
              <LabelList
                dataKey="value"
                position="top"
                formatter={(v: unknown) => formatValue(Number(v))}
                style={{ fill: "var(--foreground)", fontSize: 12 }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{seriesName}</caption>
        <thead>
          <tr><th scope="col">Catégorie</th><th scope="col">{seriesName}</th></tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}><th scope="row">{d.label}</th><td>{formatValue(d.value)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Objet {catégorie: montant} → barres triées par valeur décroissante. */
export function recordToBars(record: Record<string, number> | null | undefined): BarDatum[] {
  return Object.entries(record ?? {})
    .map(([label, value]) => ({ label, value: Number(value) || 0 }))
    .sort((a, b) => b.value - a.value)
}
