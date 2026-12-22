import { PageHeader } from "@/components/common/page-header"
import TraitementsTable from "@/components/health/traitements-table"
import DashboardLayout from "@/components/layout/dashboard-layout"

export default function TraitementsPage() {
  return (
    <DashboardLayout>
      <PageHeader
        title="Médicaments"
      />
      <TraitementsTable />
    </DashboardLayout>
  )
}
