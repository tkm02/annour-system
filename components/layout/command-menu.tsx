"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Search } from "lucide-react"

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { useAuth } from "@/contexts/auth-context"
import { groupBySection } from "@/lib/nav-ui"
import { navigationFor } from "@/lib/navigation"
import { NAV_ICONS } from "./sidebar"

/**
 * Palette de navigation (Ctrl+K / ⌘K) : accès rapide aux pages autorisées pour le rôle.
 * Navigation uniquement (décision D12) : aucune recherche de données, aucun appel d'API.
 */
export default function CommandMenu() {
  const [open, setOpen] = useState(false)
  const router = useRouter()
  const { user } = useAuth()
  const sections = groupBySection(navigationFor(user?.role))

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // `key` peut être absent : l'autoremplissage du navigateur émet des keydown sans touche.
      if ((event.metaKey || event.ctrlKey) && event.key?.toLowerCase() === "k") {
        event.preventDefault()
        setOpen((value) => !value)
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [])

  const go = (href: string) => {
    setOpen(false)
    router.push(href)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Aller à une page (Ctrl+K)"
        aria-keyshortcuts="Control+K Meta+K"
        className="flex h-[42px] w-full items-center gap-2.5 rounded-full bg-card pr-2 pl-4 text-[13.5px] text-muted-foreground shadow-soft transition-shadow hover:shadow-[0_0_0_3px_rgb(0_69_118/0.06),var(--elevation-1)]"
      >
        <Search className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
        {/* Navigation seulement (décision D12) : le libellé ne promet pas de recherche dans les données */}
        <span className="min-w-0 flex-1 truncate text-left">Rechercher une page…</span>
        <span className="hidden gap-1 md:flex" aria-hidden="true">
          <kbd className="rounded-md bg-muted px-[7px] py-[3px] font-sans text-[11px] leading-none font-medium text-muted-foreground">Ctrl</kbd>
          <kbd className="rounded-md bg-muted px-[7px] py-[3px] font-sans text-[11px] leading-none font-medium text-muted-foreground">K</kbd>
        </span>
      </button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Aller à une page"
        description="Tapez le nom d'une page puis validez avec Entrée."
      >
        <CommandInput placeholder="Nom de la page…" />
        <CommandList>
          <CommandEmpty>Aucune page ne correspond.</CommandEmpty>
          {sections.map((section) => (
            <CommandGroup key={section.title} heading={section.title}>
              {section.items.map((item) => {
                const Icon = NAV_ICONS[item.icon]
                return (
                  <CommandItem key={item.href} value={`${section.title} ${item.name}`} onSelect={() => go(item.href)}>
                    <Icon aria-hidden="true" />
                    {item.name}
                  </CommandItem>
                )
              })}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
    </>
  )
}
