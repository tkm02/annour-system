"use client"

import type React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useSyncExternalStore } from "react"
import { ShieldAlert } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useAuth } from "@/contexts/auth-context"
import { canAccess, homeFor } from "@/lib/navigation"

function Loader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background" role="status" aria-live="polite">
      <div className="text-center">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-muted-foreground">Vérification de l&apos;authentification…</p>
      </div>
    </div>
  )
}

function AccessDenied({ home }: { home: string }) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6" role="alert">
      <div className="max-w-md text-center space-y-4">
        <ShieldAlert className="mx-auto h-12 w-12 text-destructive" aria-hidden="true" />
        <h1 className="text-xl font-bold">Accès refusé</h1>
        <p className="text-muted-foreground">
          Votre rôle ne permet pas d&apos;accéder à cette page. Si vous pensez qu&apos;il s&apos;agit d&apos;une erreur,
          contactez l&apos;administrateur.
        </p>
        <Button asChild>
          <Link href={home}>Retour à mon tableau de bord</Link>
        </Button>
      </div>
    </div>
  )
}

const sansAbonnement = () => () => {}

/** Session obligatoire : sinon, retour à la connexion. */
export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  // false au rendu serveur ET pendant l'hydratation, true ensuite (et dès le départ en navigation client).
  // AuthProvider est hors du <Suspense> du layout racine : il peut avoir lu la session avant que ce sous-arbre
  // ne s'hydrate. Sans ce garde, le client rendrait la page alors que le serveur a rendu le Loader.
  const hydrate = useSyncExternalStore(sansAbonnement, () => true, () => false)
  const { isAuthenticated, isLoading, user } = useAuth()
  const router = useRouter()

  // F-24 : redirection seulement une fois la session locale lue (indépendant de l'ordre des effets)
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.push("/")
  }, [isLoading, isAuthenticated, router])

  // Rendu serveur et rendu d'hydratation identiques : Loader tant que l'hydratation n'est pas finie
  // ou que la session locale n'est pas lue
  if (!hydrate || isLoading || !isAuthenticated || !user) return <Loader />

  return <>{children}</>
}

/**
 * Contenu réservé aux rôles de la matrice lib/navigation.ts pour la page courante. Placé dans la coquille : un refus
 * garde le menu et l'en-tête. L'API reste seule juge des droits (403).
 */
export function ControleRole({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const pathname = usePathname()
  if (!canAccess(user?.role, pathname ?? "")) return <AccessDenied home={homeFor(user?.role)} />
  return <>{children}</>
}
