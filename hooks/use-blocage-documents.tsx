"use client"

import type React from "react"
import Link from "next/link"

import { useEditionArchive } from "@/components/layout/edition-selector"
import { anneeEdition } from "@/lib/api"
import { champsDocumentsManquants, type TypeDocument } from "@/lib/edition"
import { useEdition } from "@/hooks/use-edition"

/**
 * Raison qui empêche de générer des badges, des diplômes ou des bulletins (null : génération possible) :
 * champ obligatoire vide dans les paramètres de l'édition (aucun texte provisoire n'est imprimé), ou édition archivée
 * consultée (les textes et fonds sont ceux de l'édition courante).
 */
export function useBlocageDocuments(type: TypeDocument): React.ReactNode | null {
  const archive = useEditionArchive()
  const manquantes = champsDocumentsManquants(type, useEdition())
  if (manquantes.length) {
    return (
      <>
        À renseigner par le super administrateur dans les{" "}
        <Link href="/parametres-edition" className="underline">paramètres de l&apos;édition</Link> : {manquantes.join(", ")}.
      </>
    )
  }
  if (archive) {
    return <>L&apos;édition {anneeEdition(archive)} (archive) est consultée : revenez à l&apos;édition courante pour imprimer.</>
  }
  return null
}
