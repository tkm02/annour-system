"use client"

import { PageHeader } from "@/components/common/page-header"
import DashboardLayout from "@/components/layout/dashboard-layout"
import PaymentsManager from "@/components/finance/payments-manager"

export default function PaiementsPage() {
  return (
    <DashboardLayout>
      <PageHeader
        title="Paiements"
        description="Validation manuelle des reçus illisibles ou contrôlés sur le relevé Wave."
      />
      <PaymentsManager />
    </DashboardLayout>
  )
}
