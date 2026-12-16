"use client"

import { useSyncExternalStore } from "react"
import { Archive } from "lucide-react"

import { DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { EDITION_COURANTE, EDITIONS_ARCHIVES, anneeEdition, editionConsultee } from "@/lib/api"
import { useEdition } from "@/hooks/use-edition"
import { canManageAccess } from "@/lib/roles"
import { cn } from "@/lib/utils"

const sansAbonnement = () => () => {}

/** Archive consultée par le super_admin (sessionStorage, lu côté navigateur seulement ; null au rendu serveur).
 *  Un changement d'édition recharge la page : aucun abonnement n'est nécessaire. */
export function useEditionArchive(): string | null {
  return useSyncExternalStore(sansAbonnement, () => editionConsultee.get(), () => null)
}

function choisirEdition(valeur: string) {
  const code = valeur === EDITION_COURANTE ? null : valeur
  if (code === editionConsultee.get()) return
  editionConsultee.set(code)
  // Toutes les données affichées appartiennent à l'édition précédente : rechargement complet de la page
  window.location.reload()
}

/** Sous 1280 px, l'en-tête n'a pas la place d'afficher l'édition : elle est dans le menu utilisateur. */
export function EditionMenu({ role }: { role?: string | null }) {
  const archive = useEditionArchive()
  const edition = useEdition()
  const courante = `${edition.libelle} · ${edition.annee}`
  return (
    <div className="xl:hidden">
      <DropdownMenuLabel className="text-xs text-muted-foreground">Édition</DropdownMenuLabel>
      {canManageAccess(role) ? (
        <DropdownMenuRadioGroup value={archive ?? EDITION_COURANTE} onValueChange={choisirEdition}>
          <DropdownMenuRadioItem value={EDITION_COURANTE}>{courante} (en cours)</DropdownMenuRadioItem>
          {EDITIONS_ARCHIVES.map((code) => (
            <DropdownMenuRadioItem key={code} value={code}>Archive {anneeEdition(code)}</DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      ) : (
        <p className="px-2 pb-1.5 text-sm">{courante}</p>
      )}
      <DropdownMenuSeparator />
    </div>
  )
}

/**
 * Édition affichée dans l'en-tête (correctif du 2026-11-29). Tous les rôles voient l'édition courante ; le
 * super_admin peut basculer vers une archive, signalée en couleur d'avertissement sur toutes les tailles d'écran.
 * L'API refuse l'archive à tout autre rôle (403) : ce sélecteur n'est qu'un confort d'affichage.
 */
export default function EditionSelector({ role }: { role?: string | null }) {
  const archive = useEditionArchive()
  const edition = useEdition()

  const courante = `${edition.libelle} · ${edition.annee}`

  if (!canManageAccess(role)) {
    return (
      <span
        className="hidden items-center rounded-full border border-border bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-strong xl:inline-flex"
        title="Édition en cours"
      >
        {courante}
      </span>
    )
  }

  return (
    <Select value={archive ?? EDITION_COURANTE} onValueChange={choisirEdition}>
      <SelectTrigger
        aria-label="Édition consultée"
        title={archive ? `Archive ${anneeEdition(archive)} : données de l'édition passée` : "Édition en cours"}
        className={cn(
          "h-8 w-auto gap-1.5 rounded-full px-2.5 text-xs font-medium",
          archive
            ? "border-warning/30 bg-warning-soft text-warning-strong"
            : "hidden border-border bg-brand-soft text-brand-strong xl:flex",
        )}
      >
        {archive && <Archive className="h-3.5 w-3.5" aria-hidden="true" />}
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        <SelectItem value={EDITION_COURANTE}>{courante} (en cours)</SelectItem>
        {EDITIONS_ARCHIVES.map((code) => (
          <SelectItem key={code} value={code}>Archive {anneeEdition(code)}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
