"use client"

import type React from "react"
import Link from "next/link"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { User, Lock, Eye, EyeOff, Loader2, AlertCircle, Info } from "lucide-react"
import { AuthCard } from "@/components/auth/auth-shell"
import { useAuth } from "@/contexts/auth-context"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { homeFor } from "@/lib/navigation"
import { erreursConnexion, premierChampEnErreur, type ErreursChamps } from "@/lib/validation-comptes"

const ID_CHAMP = { identifiant: "email", motDePasse: "password" } as const

export default function LoginForm() {
  const [showPassword, setShowPassword] = useState(false)
  // Nom d'utilisateur OU email (l'API accepte les deux, sans tenir compte des majuscules)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // F-47 : champ vide signalé sous le champ (noValidate) ; l'encadré global reste pour les refus de l'API
  const [erreurs, setErreurs] = useState<ErreursChamps<"identifiant" | "motDePasse">>({})

  const { login, user, isAuthenticated } = useAuth()
  const router = useRouter()

  // Session déjà ouverte (retour à l'accueil, page 404…) ou connexion réussie : tableau de bord du rôle (F-F8)
  useEffect(() => {
    if (isAuthenticated && user) router.replace(homeFor(user.role))
  }, [isAuthenticated, user, router])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const trouvees = erreursConnexion({ identifiant: email, motDePasse: password })
    setErreurs(trouvees)
    const premier = premierChampEnErreur(trouvees, ["identifiant", "motDePasse"] as const)
    if (premier) {
      document.getElementById(ID_CHAMP[premier])?.focus()
      return
    }
    setIsLoading(true)

    try {
      const success = await login(email.trim(), password)

      if (success) {
        toast.success("Connexion réussie")
      } else {
        // Message affiché une seule fois, dans l'encadré role="alert" (plus de toast en double)
        setError("Identifiant ou mot de passe incorrect")
      }
    } catch (err: unknown) {
      // Erreur de l'API (ApiError : status et message) ou erreur réseau
      const error = (err ?? {}) as { status?: number; message?: string }
      let errorMessage = "Erreur lors de la connexion"

      // 429 (trop de tentatives) et 500 : le message d'ApiError contient déjà le délai ou la référence
      // 401 : même message pour un identifiant inconnu, un mot de passe faux ou un compte pas encore activé (API)
      if (error?.status === 422 || error?.status === 401) {
        errorMessage = "Identifiant ou mot de passe incorrect. Compte pas encore activé ? Utilisez le lien reçu par email."
      } else if (error?.status === 403) {
        errorMessage = error.message || "Accès refusé"
      } else if (error.message) {
        errorMessage = error.message
      }

      setError(errorMessage)
    } finally {
      setIsLoading(false)
    }
  }

  // Chaque champ décrit par son erreur propre, puis par l'encadré global s'il est affiché
  const decrit = (champ: "identifiant" | "motDePasse") =>
    [erreurs[champ] ? `${ID_CHAMP[champ]}-erreur` : null, error ? "connexion-erreur" : null].filter(Boolean).join(" ")
      || undefined

  return (
    <AuthCard title="Connexion" description="Connectez-vous à votre compte pour accéder au système">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Message d'erreur (annoncé par les lecteurs d'écran, relié aux deux champs) */}
        {error && (
          <div id="connexion-erreur" role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm">
            <AlertCircle className="h-5 w-5 mt-0.5 shrink-0 text-destructive" aria-hidden="true" />
            <p className="text-destructive-strong">{error}</p>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="email">Nom d&apos;utilisateur ou email</Label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true" />
            <Input
              id="email"
              type="text"
              placeholder="ex. utilisateur ou nom@exemple.com"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setError(null)
                setErreurs((avant) => ({ ...avant, identifiant: undefined }))
              }}
              className="pl-10 h-12"
              required
              disabled={isLoading}
              autoComplete="username"
              aria-invalid={error || erreurs.identifiant ? true : undefined}
              aria-describedby={decrit("identifiant")}
            />
          </div>
          {erreurs.identifiant && (
            <p id="email-erreur" className="text-xs font-medium text-destructive-strong">{erreurs.identifiant}</p>
          )}
        </div>

        {/* Mot de passe */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <Label htmlFor="password">Mot de passe</Label>
            <Link href="/mot-de-passe-oublie"
              className="inline-flex min-h-11 items-center rounded-sm text-sm text-primary underline-offset-4 hover:underline outline-none focus-visible:ring-[3px] focus-visible:ring-ring/70 sm:min-h-6">
              Mot de passe oublié ?
            </Link>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true" />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setError(null)
                setErreurs((avant) => ({ ...avant, motDePasse: undefined }))
              }}
              className="pl-10 pr-12 h-12"
              required
              disabled={isLoading}
              autoComplete="current-password"
              aria-invalid={error || erreurs.motDePasse ? true : undefined}
              aria-describedby={decrit("motDePasse")}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-0 top-0 flex h-12 w-12 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/70 disabled:opacity-50"
              disabled={isLoading}
              aria-label="Afficher le mot de passe"
              aria-pressed={showPassword}
              aria-controls="password"
            >
              {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
          {erreurs.motDePasse && (
            <p id="password-erreur" className="text-xs font-medium text-destructive-strong">{erreurs.motDePasse}</p>
          )}
        </div>

        {/* Bouton de connexion */}
        <Button type="submit" className="w-full h-12" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Connexion en cours…
            </>
          ) : (
            "Se connecter"
          )}
        </Button>
      </form>

      {/* Section informations */}
      <div className="mt-6 rounded-lg bg-muted p-4">
        <p className="mb-2 flex items-center gap-2 text-sm font-medium text-foreground">
          <Info className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          Information
        </p>
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>Connectez-vous avec votre <strong>nom d&apos;utilisateur</strong> ou votre <strong>email</strong>.</p>
          <p>
            Nouveau compte : ouvrez le lien d&apos;activation reçu par email pour choisir votre mot de passe. Lien
            expiré ? Demandez-en un nouveau à l&apos;administration du séminaire.
          </p>
        </div>
      </div>
    </AuthCard>
  )
}
