"use client"

import { PageHeader } from "@/components/common/page-header"
import DashboardLayout from "@/components/layout/dashboard-layout"
import PaymentsManager from "@/components/finance/payments-manager"

export default function PaiementsPage() {
  return (
    <DashboardLayout>
      <PageHeader
        title="Paiements"
        description="Paiements des inscriptions : en ligne avec Wave (confirmés automatiquement) ; validation manuelle pour les cas exceptionnels (espèces, paiement contrôlé sur le relevé)."
      />
      <PaymentsManager />
    </DashboardLayout>
  )
}
