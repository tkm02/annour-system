"use client"

import { PageHeader } from "@/components/common/page-header"
import DashboardLayout from "@/components/layout/dashboard-layout"
import WaveAccount from "@/components/finance/wave-account"

export default function CompteWavePage() {
  return (
    <DashboardLayout>
      <PageHeader
        title="Compte Wave"
        description="Solde du compte Wave Business, comparaisons avec la comptabilité et paiements en ligne."
      />
      <WaveAccount />
    </DashboardLayout>
  )
}
