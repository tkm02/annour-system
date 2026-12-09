import type { Metadata } from "next"
import Image from "next/image"
import logoAnnour from "@/public/ANNOUR.png"
import AddSeminaristForm from "@/components/seminaristes/add-seminarist-form"

export const metadata: Metadata = {
  title: "Inscription — Séminaire An-Nour",
  description: "Formulaire public d'inscription au séminaire An-Nour",
}

// Page publique : aucune connexion requise. L'ouverture est contrôlée par le serveur (REGISTRATIONS_OPEN).
export default function InscriptionPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <header className="text-center space-y-3">
          <Image src={logoAnnour} alt="" className="mx-auto h-auto w-full max-w-[160px] dark:rounded-xl dark:bg-white dark:p-3 sm:max-w-[200px]" sizes="200px"
            priority />
          <div className="mx-auto h-1 w-16 rounded-full bg-brand" aria-hidden="true" />
          <h1 className="text-2xl font-semibold text-foreground">Séminaire An-Nour</h1>
          <p className="text-muted-foreground">Formation islamique et managériale — inscription en ligne</p>
        </header>
        <AddSeminaristForm mode="public" />
      </div>
    </main>
  )
}
