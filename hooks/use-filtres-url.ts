"use client"

import { useCallback, useMemo } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import { ecrireFiltres, filtresActifs, lireFiltres } from "@/lib/filtres-url"

/**
 * Filtres, onglet, tri et page d'une liste gardés dans l'adresse (guide § 5.3) ; jamais le texte recherché (D1).
 * `defauts` et `autorises` doivent être stables (constantes définies hors du composant).
 */
export function useFiltresUrl<T extends Record<string, string>>(
  defauts: T,
  autorises: Partial<Record<keyof T, readonly string[]>> = {},
) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const chaine = params?.toString() ?? ""

  const valeurs = useMemo(() => lireFiltres(params, defauts, autorises), [params, defauts, autorises])

  const modifier = useCallback((modif: Partial<T>) => {
    const suivant = ecrireFiltres(chaine, modif, defauts)
    router.replace(suivant ? `${pathname}?${suivant}` : pathname, { scroll: false })
  }, [chaine, defauts, pathname, router])

  const reinitialiser = useCallback(() => router.replace(pathname, { scroll: false }), [pathname, router])

  return { valeurs, modifier, reinitialiser, actifs: filtresActifs(valeurs, defauts) }
}
