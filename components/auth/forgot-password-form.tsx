"use client"

import type React from "react"
import Link from "next/link"
import { useState } from "react"
import { AlertCircle, ArrowLeft, Loader2, MailCheck, User } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AuthCard } from "@/components/auth/auth-shell"
import { comptesApi } from "@/lib/api"

/** Demande d'un lien de réinitialisation : la réponse est la même que le compte existe ou non. */
export default function ForgotPasswordForm() {
  const [identifier, setIdentifier] = useState("")
  const [envoi, setEnvoi] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const valeur = identifier.trim()
    if (!valeur) {
      setErreur("Saisissez votre nom d'utilisateur ou votre email.")
      return
    }
    setEnvoi(true)
    setErreur(null)
    try {
      const reponse = await comptesApi.motDePasseOublie(valeur)
      setMessage(reponse.message)
    } catch (err: unknown) {
      setErreur(err instanceof Error ? err.message : "Demande impossible. Réessayez plus tard.")
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <AuthCard title="Mot de passe oublié" description="Recevez par email un lien pour choisir un nouveau mot de passe.">
      <div className="space-y-4">
        {message ? (
          <div className="space-y-4 text-center" role="status">
            <MailCheck className="mx-auto h-12 w-12 text-primary" aria-hidden="true" />
            <p className="text-sm">{message}</p>
            <p className="text-sm text-muted-foreground">
              Le lien est valable 1 heure et ne fonctionne qu&apos;une fois. Un compte jamais activé doit utiliser son lien
              d&apos;activation : demandez-en un nouveau à l&apos;administration du séminaire.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {erreur && (
              <div id="identifier-erreur" role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive-soft p-3 text-sm">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-destructive" aria-hidden="true" />
                <p className="text-destructive-strong">{erreur}</p>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="identifier">Nom d&apos;utilisateur ou email</Label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true" />
                <Input id="identifier" value={identifier} maxLength={254} autoComplete="username" autoFocus
                  autoCapitalize="none" spellCheck={false} className="pl-10 h-12" disabled={envoi} required
                  aria-invalid={erreur ? true : undefined} aria-describedby={erreur ? "identifier-erreur" : undefined}
                  onChange={(e) => { setIdentifier(e.target.value); setErreur(null) }} />
              </div>
            </div>
            <Button type="submit" className="w-full h-12" disabled={envoi}>
              {envoi ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Envoi…</> : "Recevoir le lien"}
            </Button>
          </form>
        )}
        <Button asChild variant="ghost" className="w-full h-11 gap-2">
          <Link href="/"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Retour à la connexion</Link>
        </Button>
      </div>
    </AuthCard>
  )
}
