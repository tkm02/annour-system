"use client"

import { useCallback, useEffect, useState } from "react"

import { errorText } from "@/components/common/states"

export interface Liste<T> {
  donnees: T[]
  chargement: boolean
  erreur: string | null
  /** Relance le chargement (bouton « Actualiser », « Réessayer ») */
  recharger: () => void
}

/**
 * Liste chargée au montage. `charger` doit être stable (fonction définie hors du composant) ; une réponse arrivée
 * après le démontage ou après un nouveau chargement est ignorée.
 */
export function useListe<T>(charger: () => Promise<T[]>, messageErreur: string): Liste<T> {
  const [etat, setEtat] = useState<Omit<Liste<T>, "recharger">>({ donnees: [], chargement: true, erreur: null })
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    let actif = true
    charger()
      .then((donnees) => { if (actif) setEtat({ donnees, chargement: false, erreur: null }) })
      .catch((e) => { if (actif) setEtat({ donnees: [], chargement: false, erreur: errorText(e, messageErreur) }) })
    return () => { actif = false }
  }, [charger, messageErreur, essai])

  const recharger = useCallback(() => {
    setEtat((e) => ({ ...e, chargement: true, erreur: null }))
    setEssai((n) => n + 1)
  }, [])

  return { ...etat, recharger }
}
