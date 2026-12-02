"use client";
import { useAuth } from "@/contexts/auth-context"
import { isAdministration } from "@/lib/roles"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { PageHeader } from "@/components/common/page-header"
import DashboardLayout from "@/components/layout/dashboard-layout"
import AddSeminaristForm from "@/components/seminaristes/add-seminarist-form"

export default function AjouterSeminaristePage() {
  const router = useRouter()
  const { user } = useAuth()

  useEffect(() => {
    // Rediriger si l'utilisateur n'est pas de l'administration
    if (user && !isAdministration(user.role)) {
      router.push("/seminaristes")
    }
  }, [user, router])

  // Si pas admin, ne rien afficher
  if (!user || !isAdministration(user.role)) {
    return null
  }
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
