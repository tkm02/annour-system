import DashboardLayout from "@/components/layout/dashboard-layout"
import { PageHeader } from "@/components/common/page-header"
import ScientificStats from "@/components/scientific/scientific-stats"

export default function ScientifiquePage() {
  return (
    <DashboardLayout>
      <PageHeader title="Scientifique"
        description="Synthèse des évaluations 8.0. Les notes se saisissent dans Évaluations (test d'entrée, conduite, test de sortie)." />
      <ScientificStats />
    </DashboardLayout>
  )
}
