"use client"

import { PageHeader } from "@/components/common/page-header"
import DashboardLayout from "@/components/layout/dashboard-layout"
import AddSeminaristForm from "@/components/seminaristes/add-seminarist-form"

// L'accès (Administration, super admin) est contrôlé par DashboardLayout avec la matrice lib/navigation.ts, puis par
// l'API. La page rend toujours la même structure : un rendu vide avant la lecture de la session provoquait une erreur
// d'hydratation.
export default function AjouterSeminaristePage() {
  return (
    <DashboardLayout>
      <PageHeader
        title="Ajouter un séminariste"
        description="Inscription d'un nouveau séminariste par l'administration, avec le reçu de paiement Wave."
      />
      <div className="max-w-4xl">
        <AddSeminaristForm mode="admin" />
      </div>
    </DashboardLayout>
  )
}
