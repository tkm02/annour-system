"use client"

// Registre des impressions de badges (2026-12-23) : état de chaque badge et derniers lots, rechargés après chaque
// enregistrement ou annulation (et sur demande : un autre poste a pu imprimer entre-temps). Même schéma que useListe.
import { useCallback, useEffect, useMemo, useState } from "react"

import { errorText } from "@/components/common/states"
import { impressionsApi } from "@/lib/api"
import type { EtatImpression, LotImpression, NouveauLot } from "@/lib/impressions"

export interface RegistreImpressions {
  etats: ReadonlyMap<string, EtatImpression>
  lots: LotImpression[]
  chargement: boolean
  erreur: string | null
  recharger: () => void
  /** Enregistre le lot puis recharge le registre ; l'erreur de l'API (409 « deja_imprimes »…) est relancée. */
  enregistrer: (lot: NouveauLot) => Promise<LotImpression>
  annuler: (id: string, motif: string) => Promise<LotImpression>
}

const LOTS_AFFICHES = 50

interface Etat {
  etats: EtatImpression[]
  lots: LotImpression[]
  chargement: boolean
  erreur: string | null
}

export function useImpressions(): RegistreImpressions {
  const [etat, setEtat] = useState<Etat>({ etats: [], lots: [], chargement: true, erreur: null })
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    let actif = true
    Promise.all([impressionsApi.etats(), impressionsApi.lots({ limit: LOTS_AFFICHES })])
      .then(([e, l]) => { if (actif) setEtat({ etats: e.etats, lots: l.lots, chargement: false, erreur: null }) })
      .catch((err) => {
        if (actif) setEtat((s) => ({ ...s, chargement: false, erreur: errorText(err, "Impossible de charger le registre des impressions.") }))
      })
    return () => { actif = false }
  }, [essai])

  const recharger = useCallback(() => {
    setEtat((s) => ({ ...s, chargement: true, erreur: null }))
    setEssai((n) => n + 1)
  }, [])

  const enregistrer = useCallback(async (lot: NouveauLot) => {
    try {
      return await impressionsApi.enregistrer(lot)
    } finally {
      recharger()
    }
  }, [recharger])

  const annuler = useCallback(async (id: string, motif: string) => {
    try {
      return await impressionsApi.annuler(id, motif)
    } finally {
      recharger()
    }
  }, [recharger])

  const parCle = useMemo(() => new Map(etat.etats.map((e) => [e.cle, e])), [etat.etats])
  return { etats: parCle, lots: etat.lots, chargement: etat.chargement, erreur: etat.erreur, recharger, enregistrer, annuler }
}
