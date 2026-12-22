"use client"

import { Sprout, User, UserRound, Users } from "lucide-react"

import { StatCard, StatGrid } from "@/components/common/stat-card"
import type { EvolutionIndicateurs } from "@/lib/api"
import { formatPercent, type DashboardStats as Stats } from "@/lib/dashboard-stats"
import { ligneEvolution } from "@/lib/evolution"
import { formatNombre, pluriel } from "@/lib/format"

/** 4 indicateurs clés, chacun ouvrant la liste filtrée ; le détail (Pépinière, parts) figure dans le complément.
 *  Évolution par rapport à l'édition précédente au même écart de son ouverture (API, partie 6), si disponible. */
export default function DashboardStats({ stats, evolution }: { stats: Stats; evolution?: EvolutionIndicateurs | null }) {
  const n = (value: number) => formatNombre(value)
  return (
    <StatGrid label="Indicateurs clés">
      <StatCard label="Inscrits" value={n(stats.total)} icon={Users} href="/seminaristes"
        hint={stats.nonVerifiees > 0
          ? `Pépinière comprise · dont ${pluriel(stats.nonVerifiees, "non vérifiée", "non vérifiées")}`
          : "Pépinière comprise"}
        evolution={ligneEvolution(evolution, "total")} />
      <StatCard
        label="Garçons"
        value={n(stats.garcons)}
        href="/seminaristes?genre=M"
        evolution={ligneEvolution(evolution, "garcons")}
        icon={User}
        hint={`${formatPercent(stats.partGarcons)} · ${n(stats.pepiniereGarcons)} en Pépinière`}
      />
      <StatCard
        label="Filles"
        value={n(stats.filles)}
        href="/seminaristes?genre=F"
        evolution={ligneEvolution(evolution, "filles")}
        icon={UserRound}
        hint={`${formatPercent(stats.partFilles)} · ${n(stats.pepiniereFilles)} en Pépinière`}
      />
      <StatCard
        label="Pépinière"
        value={n(stats.pepiniere)}
        href="/seminaristes?dortoir=P%C3%A9pini%C3%A8re"
        evolution={ligneEvolution(evolution, "pepiniere")}
        icon={Sprout}
        tone="brand"
        hint={`${pluriel(stats.pepiniereGarcons, "garçon", "garçons")} · ${pluriel(stats.pepiniereFilles, "fille", "filles")}`}
      />
    </StatGrid>
  )
}
