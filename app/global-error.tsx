"use client"

import EcranMessage from "@/components/layout/ecran-message"
import { Button } from "@/components/ui/button"
import "./globals.css"

/** Erreur du layout racine : remplace toute la page (donc `html` et `body`), en français et avec le logo. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="fr">
      <body className="antialiased">
        <title>Une erreur est survenue — An-Nour</title>
        <EcranMessage alerte titre="Une erreur est survenue" actions={<Button onClick={reset}>Réessayer</Button>}>
          L&apos;application n&apos;a pas pu s&apos;afficher. Réessayez ; si le problème persiste, contactez l&apos;administrateur.
        </EcranMessage>
      </body>
    </html>
  )
}
