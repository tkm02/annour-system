import type React from "react"
import Image from "next/image"
import logoAnnour from "@/public/ANNOUR.png"
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card"
import ThemeToggle from "@/components/layout/theme-toggle"

// Le logo contient déjà le nom et l'intitulé complet du séminaire
const LOGO_ALT = "An-Nour — Séminaire Intercommunal de Formation Islamique et Managériale"
const DEVISE = "An Nour, pour une spiritualité étincelante."

/**
 * Mise en page des écrans hors session (connexion, activation, réinitialisation, mot de passe oublié) :
 * panneau de marque à gauche (≥ 1024 px), carte centrée à droite ; logo au-dessus de la carte en dessous de 1024 px.
 */
export default function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen bg-background flex">
      <ThemeToggle className="absolute right-3 top-3 z-10" />
      <div className="hidden lg:flex lg:w-1/2 bg-accent items-center justify-center p-12 border-r border-border">
        <div className="text-center space-y-6 max-w-md">
          <Image src={logoAnnour} alt={LOGO_ALT} className="mx-auto h-auto w-full max-w-sm dark:rounded-2xl dark:bg-white dark:p-6" sizes="384px" priority />
          <div className="mx-auto h-1 w-16 rounded-full bg-brand" aria-hidden="true" />
          <p className="text-lg text-primary font-medium italic">{DEVISE}</p>
        </div>
      </div>

      <main className="w-full min-w-0 lg:w-1/2 flex items-center justify-center px-4 py-8 sm:p-8">
        <div className="w-full max-w-md min-w-0 space-y-6">
          <div className="lg:hidden text-center space-y-3">
            <Image src={logoAnnour} alt={LOGO_ALT} className="mx-auto h-auto w-full max-w-[200px] dark:rounded-xl dark:bg-white dark:p-3 sm:max-w-[240px]"
              sizes="240px" priority />
            <p className="text-sm text-muted-foreground italic">{DEVISE}</p>
          </div>
          {children}
        </div>
      </main>
    </div>
  )
}

/** Carte des écrans de compte : porte le titre unique de la page (h1) et sa description. */
export function AuthCard({ title, description, children }: {
  title: string
  description?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Card className="w-full gap-5 shadow-md">
      <CardHeader className="space-y-1 px-4 text-center sm:px-6">
        <h1 className="text-2xl font-semibold leading-tight text-foreground">{title}</h1>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="px-4 sm:px-6">{children}</CardContent>
    </Card>
  )
}
