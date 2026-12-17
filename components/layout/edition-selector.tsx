"use client"

import { useSyncExternalStore } from "react"
import { Archive } from "lucide-react"

import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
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

/**
 * Édition affichée dans l'en-tête (correctif du 2026-11-29). Tous les rôles voient l'édition courante ; le
 * super_admin peut basculer vers une archive, signalée en couleur d'avertissement sur toutes les tailles d'écran.
 * L'API refuse l'archive à tout autre rôle (403) : ce sélecteur n'est qu'un confort d'affichage.
 */
export default function EditionSelector({ role }: { role?: string | null }) {
  const archive = useEditionArchive()
  const edition = useEdition()

  const courante = `${edition.libelle} · ${edition.annee}`
  // Pilule blanche avec point vert (guide § 4) : « Édition 8.0 », réduite à « 8.0 » sur téléphone
  const pilule = (
    <>
      <span className="size-2 shrink-0 rounded-full bg-brand" aria-hidden="true" />
      <span><span className="hidden md:inline">Édition </span>{edition.version}</span>
    </>
  )
  const classePilule = "flex h-10 w-auto shrink-0 items-center gap-2 rounded-full border-transparent px-3.5 text-[13.5px] font-semibold shadow-soft"

  if (!canManageAccess(role)) {
    return (
      <span className={cn(classePilule, "bg-card text-foreground")} title={`Édition en cours : ${courante}`}>
        {pilule}
      </span>
    )
  }

  return (
    <Select value={archive ?? EDITION_COURANTE} onValueChange={choisirEdition}>
      <SelectTrigger
        aria-label={archive ? `Édition consultée : archive ${anneeEdition(archive)} — changer d'édition` : `Édition active : ${edition.version} — changer d'édition`}
        title={archive ? `Archive ${anneeEdition(archive)} : données de l'édition passée` : `Édition en cours : ${courante}`}
        className={cn(classePilule, archive ? "bg-warning-soft text-warning-strong" : "bg-card text-foreground")}
      >
        {archive ? (
          <>
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Archive {anneeEdition(archive)}</span>
          </>
        ) : pilule}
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
