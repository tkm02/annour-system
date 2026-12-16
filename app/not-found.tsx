import Link from "next/link"

import EcranMessage from "@/components/layout/ecran-message"
import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <EcranMessage surtitre="Erreur 404" titre="Page introuvable"
      actions={<Button asChild><Link href="/">Retour à l&apos;accueil</Link></Button>}>
      L&apos;adresse demandée n&apos;existe pas ou a été déplacée.
    </EcranMessage>
  )
}
