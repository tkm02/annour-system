import { PageHeader } from "@/components/common/page-header"
import HealthSeminaristesTable from "@/components/health/health-seminaristes-table"
import DashboardLayout from "@/components/layout/dashboard-layout"

/** `?sante=allergie` ou `antecedent_medical` : filtre de départ, depuis les cartes de la vue d'ensemble. */
export default async function SanteSeminaristesPage({ searchParams }: { searchParams: Promise<{ sante?: string | string[] }> }) {
  const { sante } = await searchParams
  return (
    <DashboardLayout>
      <PageHeader title="Séminaristes" description="Gestion médicale des séminaristes : ouvrez une fiche pour consulter ou compléter le dossier." />
      <HealthSeminaristesTable santeInitiale={typeof sante === "string" ? sante : undefined} />
    </DashboardLayout>
  )
}
