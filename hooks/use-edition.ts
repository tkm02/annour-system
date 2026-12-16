"use client"

import { useSyncExternalStore } from "react"

import { abonnerEdition, instantaneEdition, type Edition } from "@/lib/edition"

/** Données de l'édition, à jour des « Paramètres de l'édition » : nouveau rendu à chaque changement. */
export const useEdition = (): Edition => useSyncExternalStore(abonnerEdition, instantaneEdition, instantaneEdition)
