import { PageHeader } from "@/components/common/page-header"
import ConsultationsTable from "@/components/health/consultations-table"
import DashboardLayout from "@/components/layout/dashboard-layout"

export default function ConsultationsPage() {
  return (
    <DashboardLayout>
      <PageHeader
        title="Consultations"
      />
      <ConsultationsTable />
    </DashboardLayout>
  )
}
