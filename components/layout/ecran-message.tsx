import type React from "react"
import Image from "next/image"

import logoAnnour from "@/public/ANNOUR.png"

/** Page 404 et erreur d'affichage : logo, titre, explication et actions (`alerte` : annoncé aux lecteurs d'écran). */
export default function EcranMessage({ surtitre, titre, children, actions, alerte }: {
  surtitre?: string
  titre: string
  children: React.ReactNode
  actions: React.ReactNode
  alerte?: boolean
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4 sm:p-6">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-6 text-center shadow-xs sm:p-8" role={alerte ? "alert" : undefined}>
        <Image src={logoAnnour} alt="An-Nour" sizes="140px" priority
          className="mx-auto h-auto w-[140px] dark:rounded-lg dark:bg-white dark:p-2" />
        <div className="mx-auto mb-5 mt-4 h-1 w-12 rounded-full bg-brand" aria-hidden="true" />
        {surtitre && <p className="text-sm font-semibold text-primary">{surtitre}</p>}
        <h1 className="mt-1 text-xl font-semibold text-foreground">{titre}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{children}</p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">{actions}</div>
      </div>
    </main>
  )
}
