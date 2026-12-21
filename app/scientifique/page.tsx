import DashboardLayout from "@/components/layout/dashboard-layout"
import { PageHeader } from "@/components/common/page-header"
import ScientificStats from "@/components/scientific/scientific-stats"

export default function ScientifiquePage() {
  return (
    <DashboardLayout>
      <PageHeader title="Scientifique" />
      <ScientificStats />
    </DashboardLayout>
  )
}
