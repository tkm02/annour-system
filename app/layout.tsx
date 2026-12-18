import type React from "react"
import type { Metadata } from "next"
import { Plus_Jakarta_Sans } from "next/font/google"
import { GeistMono } from "geist/font/mono"
import AnalyticsSansJeton from "@/components/layout/analytics"
import DefilementDiscret from "@/components/layout/defilement-discret"
import { AuthProvider } from "@/contexts/auth-context"
import { Toaster as SonnerToaster } from "@/components/ui/sonner"
import ThemeProvider from "@/components/layout/theme-provider"
import { Suspense } from "react"
import "./globals.css"

// Police de l'identité An-Nour (ADR 0002) : chargée et auto-hébergée par Next au build, aucune dépendance ajoutée.
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
})

export const metadata: Metadata = {
  // Titre de chaque page : `layout.tsx` de la route (lib/titre-page.ts). Icônes : app/icon.png et app/apple-icon.png
  title: "An-Nour — Back-office",
  description: "Back-office des comités du séminaire An-Nour",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="fr" className={`${jakarta.variable} ${GeistMono.variable} antialiased`} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <ThemeProvider>
          <AuthProvider>
            <Suspense fallback={null}>
              {children}
              {/* Notifications : sonner seul (F-11, décision D6) ; suit le thème choisi (ADR 0003). Pas de croix : son
                  libellé anglais (« Close toast ») n'est pas réglable ; la notification part seule ou se glisse. */}
              <SonnerToaster richColors position="top-right" />
            </Suspense>
          </AuthProvider>
        </ThemeProvider>
        <DefilementDiscret />
        <AnalyticsSansJeton />
      </body>
    </html>
  )
}
