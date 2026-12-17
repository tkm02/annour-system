"use client"

import { Monitor, Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { THEME_OPTIONS, themeChoice } from "@/lib/theme"

const ICONS = { light: Sun, dark: Moon, system: Monitor } as const

/** Sélecteur du thème (Clair / Sombre / Système) : en-tête du back-office et écrans hors session. */
export default function ThemeToggle({ className }: { className?: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className={className} aria-label="Changer le thème de l'interface">
          {/* Icône pilotée par la classe .dark : identique au rendu serveur, sans attendre l'hydratation */}
          <Sun className="h-5 w-5 dark:hidden" aria-hidden="true" />
          <Moon className="hidden h-5 w-5 dark:block" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <ThemeMenuGroup />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Choix du thème à l'intérieur d'un menu (menu du compte sur téléphone, guide § 10). */
export function ThemeMenuGroup() {
  const { theme, setTheme } = useTheme()
  return (
    <>
      <DropdownMenuLabel>Thème</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={themeChoice(theme)} onValueChange={(value) => setTheme(themeChoice(value))}>
        {THEME_OPTIONS.map(({ value, label }) => {
          const Icon = ICONS[value]
          return (
            <DropdownMenuRadioItem key={value} value={value}>
              <Icon aria-hidden="true" />
              {label}
            </DropdownMenuRadioItem>
          )
        })}
      </DropdownMenuRadioGroup>
      <DropdownMenuSeparator />
    </>
  )
}
