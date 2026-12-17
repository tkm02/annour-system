"use client"

import type React from "react"

import { useEffect, useState } from "react"
import { chargerParametresEdition } from "@/lib/parametres-edition"
import { cn } from "@/lib/utils"
import Sidebar from "./sidebar"
import FilAriane from "./fil-ariane"
import Header from "./header"
import ProtectedRoute, { ControleRole } from "@/components/auth/protected-route"

interface DashboardLayoutProps {
  children: React.ReactNode
}

// Préférence d'interface uniquement (aucune donnée personnelle) : barre latérale réduite ou dépliée.
const COLLAPSED_KEY = "annour.sidebar.collapsed"

function readCollapsedPreference(): boolean | null {
  try {
    const value = window.localStorage.getItem(COLLAPSED_KEY)
    return value === null ? null : value === "1"
  } catch {
    return null
  }
}

/** Paramètres de l'édition (documents, en-tête) : rendu sous ProtectedRoute, donc avec une session ouverte. */
function ChargementParametres() {
  useEffect(() => { void chargerParametresEdition() }, [])
  return null
}

export default function DashboardLayout({ children }: DashboardLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  // Sans préférence enregistrée : réduite de 1024 à 1279 px, dépliée au-delà. La coque n'est rendue
  // qu'après montage (ProtectedRoute), donc cette lecture côté client ne crée pas d'écart d'hydratation.
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false
    return readCollapsedPreference() ?? window.matchMedia("(min-width: 1024px) and (max-width: 1279px)").matches
  })

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      const next = !value
      try {
        window.localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0")
      } catch {
        // stockage indisponible (navigation privée) : la préférence n'est simplement pas mémorisée
      }
      return next
    })
  }

  return (
    <ProtectedRoute>
      <ChargementParametres />
      {/* Coque épurée (guide de refonte, itération 2) : barre du haut pleine largeur, menu et contenu sur le fond
          --shell, chaque bloc est une carte. Le défilement reste celui de la page (barre et menu fixes). */}
      <div className="min-h-screen bg-shell">
        <a
          href="#contenu"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
        >
          Aller au contenu
        </a>

        <Header collapsed={collapsed} onMenuClick={() => setMobileOpen(true)} />

        <Sidebar
          collapsed={collapsed}
          onToggleCollapsed={toggleCollapsed}
          mobileOpen={mobileOpen}
          setMobileOpen={setMobileOpen}
        />

        <div className={cn("transition-[padding] duration-200", collapsed ? "lg:pl-[5.25rem]" : "lg:pl-[16.75rem]")}>
          <main id="contenu" tabIndex={-1} className="px-3 pt-1 pb-8 outline-none md:px-6 lg:pr-6 lg:pl-1">
            <FilAriane />
            <ControleRole>{children}</ControleRole>
          </main>
        </div>
      </div>
    </ProtectedRoute>
  )
}
