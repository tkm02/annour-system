"use client"

import DashboardLayout from "@/components/layout/dashboard-layout"
import WaveAccount from "@/components/finance/wave-account"

// En-tête dans WaveAccount : le bouton « Historique des soldes » dépend du solde lu (guide § 13.4)
export default function CompteWavePage() {
  return (
    <DashboardLayout>
      <WaveAccount />
    </DashboardLayout>
  )
}
