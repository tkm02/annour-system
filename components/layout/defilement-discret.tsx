"use client"

import { useEffect } from "react"

import { installerDefilementDiscret } from "@/lib/defilement"

/** Barres de défilement visibles seulement pendant le défilement, sur tout le back-office (app/globals.css). */
export default function DefilementDiscret() {
  useEffect(() => installerDefilementDiscret(document), [])
  return null
}
