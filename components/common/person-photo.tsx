"use client"

import { useState } from "react"

import IdPhotoPlaceholder from "@/components/common/id-photo-placeholder"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { PHOTO_INDISPONIBLE, PHOTO_NON_FOURNIE } from "@/lib/silhouettes"
import { cn } from "@/lib/utils"

/**
 * Photo d'identité (4:5) d'une personne ou, à défaut, silhouette selon son sexe (homme, femme voilée, neutre).
 * La silhouette remplace aussi une photo enregistrée qui ne se charge pas (jamais d'image cassée).
 * Dans les listes (`inList`), la photo est décorative (`alt=""`, le nom est déjà lu) et la silhouette annoncée
 * brièvement ; dans le détail, libellés complets. Pendant le chargement d'une vraie photo, la silhouette est masquée
 * aux lecteurs d'écran. `tone="print"` : couleurs fixes pour les aperçus « papier ».
 */
export default function PersonPhoto({ url, sexe, name, inList, tone, className }: {
  url: string | null | undefined
  sexe: string | null | undefined
  name: string
  inList?: boolean
  tone?: "theme" | "print"
  className?: string
}) {
  const [status, setStatus] = useState<"idle" | "loading" | "loaded" | "error">("idle")
  const enAttente = !!url && status !== "error"
  const label = url && status === "error"
    ? (inList ? PHOTO_INDISPONIBLE : `${PHOTO_INDISPONIBLE} : ${name}`)
    : inList ? PHOTO_NON_FOURNIE : undefined
  return (
    <Avatar className={cn("h-12 w-[38px] rounded-md border", className)}>
      {url && <AvatarImage src={url} alt={inList ? "" : `Photo de ${name}`} className="object-cover" onLoadingStatusChange={setStatus} />}
      <AvatarFallback className={cn("rounded-md p-0", tone === "print" && "bg-transparent")} delayMs={url ? 300 : 0}>
        <IdPhotoPlaceholder sexe={sexe} decorative={enAttente} label={label} tone={tone} />
      </AvatarFallback>
    </Avatar>
  )
}
