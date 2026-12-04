"use client"

import type React from "react"

import { useEditionArchive } from "@/components/layout/edition-selector"
import { anneeEdition } from "@/lib/api"
import { variablesDocumentsManquantes } from "@/lib/edition"

/**
 * Raison qui empêche de générer des badges ou des diplômes (null : génération possible) :
 * variables d'environnement de l'édition absentes (aucun texte provisoire n'est imprimé), ou édition archivée
 * consultée (les textes et fonds sont ceux de l'édition courante).
 */
export function useBlocageDocuments(type: "badges" | "diplomes"): React.ReactNode | null {
  const archive = useEditionArchive()
  const manquantes = variablesDocumentsManquantes(type)
  if (manquantes.length) {
    return (
      <>
        Variable{manquantes.length > 1 ? "s" : ""} d&apos;environnement à renseigner puis redéployer :{" "}
        {manquantes.map((nom, i) => <span key={nom}>{i ? ", " : ""}<code className="text-xs">{nom}</code></span>)}.
      </>
    )
  }
  if (archive) {
    return <>L&apos;édition {anneeEdition(archive)} (archive) est consultée : revenez à l&apos;édition courante pour imprimer.</>
  }
  return null
}
