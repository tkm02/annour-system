"use client"

import { useRouter } from "next/navigation"
import { Activity, AlertTriangle, CalendarCheck, ClipboardList, HeartPulse, Pill, Users } from "lucide-react"

import { StatCard, StatGrid } from "@/components/common/stat-card"
import type { StatistiquesSante } from "@/lib/api"

/** F-S1 : chiffres réels de GET /sante/statistiques (la carte « Consultations actives » a été retirée). */
export default function HealthStats({ stats }: { stats: StatistiquesSante }) {
  const router = useRouter()
  const types = stats.consultations_par_type
  const voirListe = (champ: string, nombre: number) => nombre > 0
    ? { label: "Voir la liste", onClick: () => router.push(`/sante/seminaristes?sante=${champ}`) } : undefined
  return (
    <StatGrid label="Indicateurs de santé">
      <StatCard
        label="Séminaristes"
        value={stats.total_seminaristes}
        hint={`${stats.seminaristes_par_sexe.M} hommes · ${stats.seminaristes_par_sexe.F} femmes`}
        icon={Users}
      />
      <StatCard label="Consultations" value={stats.total_consultations} 
        hint={types ? `${types.seminariste} séminaristes · ${types.co} CO · ${types.formateur} formateurs` : "depuis le début"} icon={ClipboardList} tone="info" />
      <StatCard label="Aujourd'hui" value={stats.consultations_aujourdhui} hint="consultations du jour" icon={CalendarCheck} tone="brand" />
      <StatCard label="Patients consultés" value={stats.patients_consultes} hint="au moins une consultation" icon={Activity} tone="success" />
      <StatCard label="Allergies signalées" value={stats.patients_avec_allergies} hint="séminaristes concernés" icon={AlertTriangle} tone="warning"
        action={voirListe("allergie", stats.patients_avec_allergies)} />
      <StatCard label="Antécédents médicaux" value={stats.patients_avec_antecedents} hint="séminaristes concernés" icon={HeartPulse} tone="warning"
        action={voirListe("antecedent_medical", stats.patients_avec_antecedents)} />
      {stats.medicaments_en_cours !== undefined && (
        <StatCard label="Médicaments en cours" value={stats.medicaments_en_cours}
          hint={`${stats.patients_sous_traitement ?? 0} patients · ${stats.prises_manquees ?? 0} prises manquées (hier et aujourd'hui)`}
          icon={Pill} tone={stats.prises_manquees ? "warning" : "info"}
          action={{ label: "Voir la liste", onClick: () => router.push("/sante/traitements") }} />
      )}
    </StatGrid>
  )
}
