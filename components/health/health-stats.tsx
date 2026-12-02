"use client"

import { Activity, AlertTriangle, CalendarCheck, ClipboardList, HeartPulse, Users } from "lucide-react"

import { StatCard, StatGrid } from "@/components/common/stat-card"
import type { StatistiquesSante } from "@/lib/api"

/** F-S1 : chiffres réels de GET /sante/statistiques (la carte « Consultations actives » a été retirée). */
export default function HealthStats({ stats }: { stats: StatistiquesSante }) {
  return (
    <StatGrid label="Indicateurs de santé">
      <StatCard
        label="Séminaristes"
        value={stats.total_seminaristes}
        hint={`${stats.seminaristes_par_sexe.M} hommes · ${stats.seminaristes_par_sexe.F} femmes`}
        icon={Users}
      />
      <StatCard label="Consultations" value={stats.total_consultations} hint="depuis le début" icon={ClipboardList} tone="info" />
      <StatCard label="Aujourd'hui" value={stats.consultations_aujourdhui} hint="consultations du jour" icon={CalendarCheck} tone="brand" />
      <StatCard label="Patients consultés" value={stats.patients_consultes} hint="au moins une consultation" icon={Activity} tone="success" />
      <StatCard label="Allergies signalées" value={stats.patients_avec_allergies} hint="séminaristes concernés" icon={AlertTriangle} tone="warning" />
      <StatCard label="Antécédents médicaux" value={stats.patients_avec_antecedents} hint="séminaristes concernés" icon={HeartPulse} tone="warning" />
    </StatGrid>
  )
}
