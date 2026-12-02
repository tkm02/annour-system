import { PageHeader } from "@/components/common/page-header"
import HealthSeminaristesTable from "@/components/health/health-seminaristes-table"
import DashboardLayout from "@/components/layout/dashboard-layout"

export default function SanteSeminaristesPage() {
  return (
    <DashboardLayout>
      <PageHeader title="Séminaristes" description="Gestion médicale des séminaristes : ouvrez une fiche pour consulter ou compléter le dossier." />
      <HealthSeminaristesTable />
    </DashboardLayout>
  )
}
