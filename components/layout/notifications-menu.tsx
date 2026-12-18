"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { Bell, CheckCheck, ClipboardList } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { notificationsApi, type ListeNotifications } from "@/lib/api"
import { INTERVALLE_COMPTEUR_MS, libelleCloche, lienInterne, quand, texteCompteur } from "@/lib/notifications"
import { cn } from "@/lib/utils"

/**
 * Cloche des notifications (guide § 4.3, partie 6). Le compteur est relu toutes les 60 s quand l'onglet est visible,
 * à chaque changement de page et au retour sur l'onglet ; le panneau charge la liste à l'ouverture. Les notifications
 * sont filtrées par rôle par l'API ; un clic marque comme lu puis ouvre la page liée.
 */
export default function NotificationsMenu({ className }: { className?: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const [nonLues, setNonLues] = useState(0)
  const [ouvert, setOuvert] = useState(false)
  const [liste, setListe] = useState<ListeNotifications | null>(null)
  const [erreur, setErreur] = useState(false)
  const actif = useRef(true)

  const relireCompteur = useCallback(() => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return
    notificationsApi.compteur().then((r) => { if (actif.current) setNonLues(r.non_lues) }, () => {})
  }, [])

  useEffect(() => {
    actif.current = true
    const minuterie = window.setInterval(relireCompteur, INTERVALLE_COMPTEUR_MS)
    const auRetour = () => { if (document.visibilityState === "visible") relireCompteur() }
    document.addEventListener("visibilitychange", auRetour)
    return () => {
      actif.current = false
      window.clearInterval(minuterie)
      document.removeEventListener("visibilitychange", auRetour)
    }
  }, [relireCompteur])

  // Changement de page : compteur relu (le panneau se ferme de lui-même au choix d'une notification)
  useEffect(() => {
    relireCompteur()
  }, [pathname, relireCompteur])

  const charger = useCallback(() => {
    setErreur(false)
    notificationsApi.lister().then(
      (r) => { if (actif.current) { setListe(r); setNonLues(r.non_lues) } },
      () => { if (actif.current) setErreur(true) },
    )
  }, [])

  const changerOuverture = (etat: boolean) => {
    setOuvert(etat)
    if (etat) charger()
  }

  const ouvrir = async (id: string, lien: string | null, lue: boolean) => {
    if (!lue) {
      try {
        const r = await notificationsApi.marquerLue(id)
        setNonLues(r.non_lues)
        setListe((l) => l && { ...l, non_lues: r.non_lues,
          notifications: l.notifications.map((n) => (n.id === id ? { ...n, lue: true } : n)) })
      } catch {
        // la page s'ouvre quand même ; la notification restera non lue
      }
    }
    const cible = lienInterne(lien)
    if (cible) router.push(cible)
  }

  const toutLire = async () => {
    try {
      const r = await notificationsApi.toutMarquerLu()
      setNonLues(r.non_lues)
      setListe((l) => l && { ...l, non_lues: r.non_lues, notifications: l.notifications.map((n) => ({ ...n, lue: true })) })
    } catch {
      setErreur(true)
    }
  }

  const compteur = texteCompteur(nonLues)
  const rappels = liste?.a_traiter ?? []
  const notifications = liste?.notifications ?? []

  return (
    <DropdownMenu open={ouvert} onOpenChange={changerOuverture}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={libelleCloche(nonLues)}
          className={cn("relative size-10 rounded-full bg-card text-muted-foreground shadow-soft hover:bg-accent hover:text-accent-foreground", className)}
        >
          <Bell className="size-[18px]" aria-hidden="true" />
          {compteur && (
            <span
              className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#dc2626] px-1 text-[10.5px] leading-none font-bold text-white ring-2 ring-shell"
              aria-hidden="true"
            >
              {compteur}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[340px] max-w-[calc(100vw-1.5rem)] p-0">
        <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2">
          <DropdownMenuLabel className="p-0 text-[15px] font-bold text-heading">Notifications</DropdownMenuLabel>
          {nonLues > 0 && (
            <DropdownMenuItem
              onSelect={(e) => { e.preventDefault(); void toutLire() }}
              className="h-8 gap-1.5 rounded-lg px-2 text-xs font-semibold text-primary"
            >
              <CheckCheck className="size-3.5" aria-hidden="true" /> Tout marquer comme lu
            </DropdownMenuItem>
          )}
        </div>

        <div className="max-h-[min(70vh,480px)] overflow-y-auto px-1.5 pb-1.5" role="presentation">
          {erreur && <p className="px-3 py-4 text-sm text-muted-foreground" role="status">Notifications indisponibles pour le moment.</p>}
          {!erreur && !liste && <p className="px-3 py-4 text-sm text-muted-foreground" role="status">Chargement…</p>}

          {rappels.length > 0 && (
            <>
              <p className="px-2.5 pt-1 pb-1 text-[11px] font-bold tracking-wide text-muted-foreground uppercase">À traiter</p>
              {rappels.map((r) => (
                <DropdownMenuItem key={r.cle} onSelect={() => { const cible = lienInterne(r.lien); if (cible) router.push(cible) }}
                  className="items-start gap-3 rounded-xl px-2.5 py-2.5">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning-strong" aria-hidden="true">
                    <ClipboardList className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-foreground">{r.titre}</span>
                    <span className="block text-xs text-muted-foreground">{r.message}</span>
                  </span>
                </DropdownMenuItem>
              ))}
            </>
          )}

          {liste && notifications.length === 0 && rappels.length === 0 && !erreur && (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">Aucune notification sur les 30 derniers jours.</p>
          )}

          {notifications.length > 0 && rappels.length > 0 && (
            <p className="px-2.5 pt-2 pb-1 text-[11px] font-bold tracking-wide text-muted-foreground uppercase">Récentes</p>
          )}
          {notifications.map((n) => (
            <DropdownMenuItem
              key={n.id}
              onSelect={() => { void ouvrir(n.id, n.lien, n.lue) }}
              className={cn("items-start gap-3 rounded-xl px-2.5 py-2.5", !n.lue && "bg-accent/60")}
            >
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.lue ? "bg-transparent" : "bg-primary")} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={cn("truncate text-[13px] text-foreground", n.lue ? "font-medium" : "font-bold")}>{n.titre}</span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">{quand(n.date)}</span>
                </span>
                <span className="block text-xs text-muted-foreground">{n.message}</span>
                {!n.lue && <span className="sr-only">Non lue</span>}
              </span>
            </DropdownMenuItem>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
