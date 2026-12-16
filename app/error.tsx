"use client"

import Link from "next/link"
import { RefreshCw } from "lucide-react"

import EcranMessage from "@/components/layout/ecran-message"
import { Button } from "@/components/ui/button"

/** Erreur inattendue d'affichage : message générique (aucun détail technique exposé) et nouvel essai. */
export default function ErreurPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <EcranMessage alerte titre="Une erreur est survenue"
      actions={<>
        <Button variant="outline" asChild><Link href="/">Retour à l&apos;accueil</Link></Button>
        <Button onClick={reset}><RefreshCw aria-hidden="true" />Réessayer</Button>
      </>}>
      La page n&apos;a pas pu s&apos;afficher. Réessayez ; si le problème persiste, contactez l&apos;administrateur.
    </EcranMessage>
  )
}
