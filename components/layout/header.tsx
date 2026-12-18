"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { ChevronDown, LogOut, Menu, MonitorSmartphone } from "lucide-react"
import { toast } from "sonner"

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useAuth } from "@/contexts/auth-context"
import { useEdition } from "@/hooks/use-edition"
import NotificationsMenu from "@/components/layout/notifications-menu"
import { authApi } from "@/lib/api"
import { initials } from "@/lib/nav-ui"
import { homeFor } from "@/lib/navigation"
import { roleLabel } from "@/lib/roles"
import { cn } from "@/lib/utils"
import embleme from "@/public/annour-embleme.png"
import CommandMenu from "./command-menu"
import EditionSelector from "./edition-selector"
import ThemeToggle, { ThemeMenuGroup } from "./theme-toggle"

interface HeaderProps {
  /** Menu réduit aux icônes (bureau) : la marque prend la largeur du menu pour rester alignée sur ses entrées */
  collapsed: boolean
  onMenuClick: () => void
}

/** Marque : pastille ronde du logo, « An-Nour » et sa mention ; largeur du menu sur ordinateur (guide § 4.2). */
function Marque({ collapsed }: { collapsed: boolean }) {
  const { user } = useAuth()
  const edition = useEdition()
  return (
    <Link
      href={homeFor(user?.role)}
      aria-label="An-Nour — accueil du back-office"
      className={cn(
        "flex shrink-0 items-center gap-3 rounded-full transition-[width] duration-200 lg:box-border lg:pr-3 lg:pl-5",
        collapsed ? "lg:w-[5.25rem] lg:justify-center lg:px-0" : "lg:w-[16.75rem]",
      )}
    >
      {/* Fond blanc dans les deux thèmes : couleurs du logo pensées pour le blanc */}
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white shadow-soft md:size-[52px]">
        <Image src={embleme} alt="" className="h-auto w-[30px] md:w-10" sizes="40px" priority />
      </span>
      <span className={cn("hidden min-w-0 flex-col leading-tight md:flex", collapsed && "lg:hidden")}>
        <span className="text-base font-extrabold tracking-[-0.01em] text-foreground">An-Nour</span>
        <span className="truncate text-[11.5px] text-muted-foreground">{edition.mentionBackoffice}</span>
      </span>
    </Link>
  )
}

/**
 * Barre du haut pleine largeur (guide § 4), posée sur le fond : marque, recherche (Ctrl K), édition, séparateur,
 * thème, cloche des notifications, compte. Sous 768 px : deux lignes, la recherche passe en pleine largeur et le thème dans le menu du compte.
 */
export default function Header({ collapsed, onMenuClick }: HeaderProps) {
  const { user, logout } = useAuth()
  const edition = useEdition()
  const [confirmAll, setConfirmAll] = useState(false)
  const [closing, setClosing] = useState(false)
  // Sans trait sous la barre : une ombre douce n'apparaît que lorsque le contenu passe dessous
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  // F-A3 : fermer les sessions sur tous les appareils (révocation côté serveur), puis retour à la connexion
  const handleLogoutAll = async () => {
    setClosing(true)
    try {
      await authApi.logoutAll()
      toast.success("Toutes vos sessions ont été fermées")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Fermeture des sessions impossible")
    } finally {
      setClosing(false)
      logout()
    }
  }

  return (
    <header
      className={cn(
        "sticky top-0 z-40 flex flex-wrap items-center gap-x-1.5 gap-y-2.5 bg-shell px-3 pt-2.5 pb-3 transition-shadow duration-200",
        "md:h-[4.5rem] md:flex-nowrap md:gap-3 md:py-0 md:pr-6 lg:pl-0",
        scrolled && "shadow-[0_12px_20px_-18px_rgb(16_24_40/0.45)] dark:shadow-[0_12px_20px_-14px_rgb(0_0_0/0.8)]",
      )}
    >
      <Button variant="ghost" size="icon" className="size-10 rounded-full lg:hidden" onClick={onMenuClick} aria-label="Ouvrir le menu">
        <Menu className="h-5 w-5" aria-hidden="true" />
      </Button>

      <Marque collapsed={collapsed} />

      {/* Recherche alignée sur le bord gauche des cartes (largeur du menu + 4 px : -8 px compensent l'espacement de
          12 px de la barre) ; seconde ligne en pleine largeur sur téléphone */}
      <div className="order-last min-w-0 basis-full md:order-none md:max-w-[460px] md:flex-[1_1_440px] lg:-ml-2">
        <CommandMenu />
      </div>

      <div className="min-w-0 flex-[1_1_0]" aria-hidden="true" />

      <EditionSelector role={user?.role} />

      <span className="mx-1.5 hidden h-6 w-px shrink-0 bg-separator md:block" aria-hidden="true" />

      <ThemeToggle className="hidden size-10 rounded-full bg-card text-muted-foreground shadow-soft hover:bg-accent hover:text-accent-foreground md:inline-flex" />

      <NotificationsMenu />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-[46px] gap-2.5 rounded-full pr-1 pl-1 hover:bg-primary/[0.06] md:pr-2" aria-label="Menu du compte">
            <span
              className="flex size-[38px] items-center justify-center rounded-full bg-[#004576] text-[13px] font-bold text-white"
              aria-hidden="true"
            >
              {initials(user?.username)}
            </span>
            <span className="hidden min-w-0 flex-col items-start leading-tight md:flex">
              <span className="max-w-36 truncate text-[13.5px] font-bold">{user?.username || "Utilisateur"}</span>
              <span className="max-w-36 truncate text-[11.5px] font-normal text-muted-foreground">{user ? roleLabel(user.role) : ""}</span>
            </span>
            <ChevronDown className="hidden h-4 w-4 text-muted-foreground md:block" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[270px]">
          <DropdownMenuLabel className="font-normal">
            <span className="block text-sm font-bold">{user?.username || "Utilisateur"}</span>
            <span className="block text-xs text-muted-foreground">
              {user ? roleLabel(user.role) : ""} · Édition {edition.version}
            </span>
          </DropdownMenuLabel>
          {/* Sous 768 px, le thème quitte la barre et passe ici (guide § 10) */}
          <div className="md:hidden">
            <ThemeMenuGroup />
          </div>
          <DropdownMenuItem onSelect={() => setConfirmAll(true)}>
            <MonitorSmartphone aria-hidden="true" />
            Déconnecter tous mes appareils
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" className="font-semibold" onSelect={logout}>
            <LogOut aria-hidden="true" />
            Se déconnecter
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmAll} onOpenChange={setConfirmAll}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Déconnecter tous vos appareils ?</AlertDialogTitle>
            <AlertDialogDescription>
              Toutes vos sessions ouvertes (ordinateurs, téléphones) seront fermées, y compris celle-ci.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={closing}>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={handleLogoutAll} disabled={closing}>
              Tout déconnecter
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </header>
  )
}
