"use client"

import type React from "react"

import { useEditionArchive } from "@/components/layout/edition-selector"
import { anneeEdition } from "@/lib/api"
import { champsDocumentsManquants } from "@/lib/edition"

/**
 * Raison qui empêche de générer des badges ou des diplômes (null : génération possible) :
 * champ obligatoire vide dans lib/edition.ts (aucun texte provisoire n'est imprimé), ou édition archivée
 * consultée (les textes et fonds sont ceux de l'édition courante).
 */
export function useBlocageDocuments(type: "badges" | "diplomes"): React.ReactNode | null {
  const archive = useEditionArchive()
  const manquantes = champsDocumentsManquants(type)
  if (manquantes.length) {
    return (
      <>
        Donnée{manquantes.length > 1 ? "s" : ""} de l&apos;édition à renseigner dans{" "}
        <code className="text-xs">lib/edition.ts</code> puis redéployer : {manquantes.join(", ")}.
      </>
    )
  }
  if (archive) {
    return <>L&apos;édition {anneeEdition(archive)} (archive) est consultée : revenez à l&apos;édition courante pour imprimer.</>
  }
  return null
}
