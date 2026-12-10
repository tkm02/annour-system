"use client"

import type React from "react"
import { ThemeProvider as NextThemesProvider } from "next-themes"
import { THEME_DEFAULT, THEME_OPTIONS, THEME_STORAGE_KEY } from "@/lib/theme"

/**
 * Thème clair / sombre (ADR 0003) : classe `.dark` posée sur <html> avant l'affichage (pas de flash),
 * thème du système par défaut et suivi en direct ; choix de l'utilisateur gardé dans le navigateur.
 */
export default function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme={THEME_DEFAULT}
      enableSystem
      disableTransitionOnChange
      storageKey={THEME_STORAGE_KEY}
      themes={THEME_OPTIONS.filter((o) => o.value !== "system").map((o) => o.value)}
    >
      {children}
    </NextThemesProvider>
  )
}
