"use client"

import type React from "react"
import Image from "next/image"
import { AlertTriangle, CheckCircle2, HelpCircle, Lock, Phone } from "lucide-react"

import PersonPhoto from "@/components/common/person-photo"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import type { FicheMedicale } from "@/lib/api"
import { etatSante } from "@/lib/seminariste-sante"
import { numerosTelephone } from "@/lib/telephone"
import { cn } from "@/lib/utils"
import logoAnnour from "@/public/ANNOUR.png"

export const NON_RENSEIGNE = "Non renseigné"

/** Ce qu'il faut savoir avant de soigner : allergies et antécédents. */
export type InfosVitales = Pick<FicheMedicale["informations_medicales"], "allergies" | "antecedents_medicaux">

const TONS = {
  alerte: { classe: "border-destructive/40 bg-destructive-soft text-destructive-strong", icone: AlertTriangle },
  inconnu: { classe: "border-warning/40 bg-warning-soft text-warning-strong", icone: HelpCircle },
  neant: { classe: "border-border bg-muted text-foreground", icone: CheckCircle2 },
}

function InfoVitale({ titre, valeur, aucun }: { titre: string; valeur: string | null; aucun: string }) {
  const etat = etatSante(valeur)
  const { classe, icone: Icone } = TONS[etat]
  return (
    <div className={cn("min-w-0 rounded-md border px-3 py-2 text-sm", classe)}>
      <dt className="flex items-center gap-2 text-xs font-medium">
        <Icone className="h-4 w-4 shrink-0" aria-hidden="true" />{titre}
      </dt>
      {/* Un texte long défile dans son bloc : il n'est jamais coupé, et le reste de la fiche reste accessible */}
      <dd className={cn("mt-0.5 max-h-20 overflow-y-auto whitespace-pre-line break-words pl-6", etat === "alerte" && "font-semibold")}
        tabIndex={(valeur?.length ?? 0) > 120 ? 0 : undefined}>
        {etat === "alerte" ? valeur : etat === "neant" ? aucun : NON_RENSEIGNE}
      </dd>
    </div>
  )
}

/** Bandeau vital : rouge si une information est à lire, orange si elle n'a jamais été renseignée, neutre sinon. */
export function BandeauVital({ infos }: { infos: InfosVitales }) {
  return (
    <dl className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2" aria-label="À savoir avant de soigner">
      <InfoVitale titre="Allergies" valeur={infos.allergies} aucun="Aucune allergie signalée" />
      <InfoVitale titre="Antécédents médicaux" valeur={infos.antecedents_medicaux} aucun="Aucun antécédent signalé" />
    </dl>
  )
}

/** Parent à prévenir (ou téléphone d'un membre du CO, d'un formateur) : chaque numéro reconnu a son bouton « Appeler » ; sinon le texte enregistré est montré tel quel. */
export function ParentAPrevenir({ contact, titre = "Parent à prévenir" }: { contact: string | null | undefined; titre?: string }) {
  const numeros = numerosTelephone(contact)
  return (
    <section aria-labelledby="fiche-parent">
      <h3 id="fiche-parent" className="font-semibold">{titre}</h3>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="break-words text-sm">{contact || NON_RENSEIGNE}</p>
        {numeros.map((n) => (
          <Button key={n.lien} asChild variant="outline" className="h-11 gap-2">
            <a href={n.lien} aria-label={`Appeler le ${n.affiche}`}>
              <Phone className="h-4 w-4" aria-hidden="true" />Appeler{numeros.length > 1 ? ` le ${n.affiche}` : ""}
            </a>
          </Button>
        ))}
      </div>
    </section>
  )
}

/**
 * Fenêtre d'un dossier de santé : identité et informations vitales fixes en haut, actions fixes en bas, seul le contenu
 * défile. Plein écran sur téléphone ; sur un écran très bas (téléphone couché), tout défile ensemble.
 */
export default function DossierSante({ open, onRequestClose, titre, description, photo, entete, pied, large, children }: {
  open: boolean
  /** Échap, croix ou clic à l'extérieur : au parent de demander confirmation si une saisie est en cours */
  onRequestClose: () => void
  titre: string
  description: React.ReactNode
  photo?: { url: string | null; sexe: string | null }
  entete?: React.ReactNode
  pied?: React.ReactNode
  large?: boolean
  children: React.ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onRequestClose()}>
      <DialogContent
        className={cn(
          "flex h-[100dvh] max-h-none max-w-full flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-auto sm:max-h-[90dvh] sm:rounded-lg sm:p-0 [@media(max-height:30rem)]:overflow-y-auto",
          large ? "sm:max-w-3xl" : "sm:max-w-2xl",
        )}
      >
        <header className="shrink-0 space-y-3 border-b-2 border-brand px-4 py-3 sm:px-6">
          <p className="flex items-center gap-2 pr-10 text-xs text-muted-foreground">
            <Image src={logoAnnour} alt="An-Nour" sizes="60px"
              className="h-7 w-auto object-contain dark:rounded dark:bg-white dark:p-0.5" />
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Confidentiel — accès tracé
          </p>
          <div className="flex items-center gap-3">
            {photo && <PersonPhoto url={photo.url} sexe={photo.sexe} name={titre} className="h-20 w-16 shrink-0 border-border" />}
            <div className="min-w-0">
              <DialogTitle className="break-words">{titre}</DialogTitle>
              <DialogDescription className="mt-0.5 break-words">{description}</DialogDescription>
            </div>
          </div>
          {entete}
        </header>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-4 sm:px-6 [@media(max-height:30rem)]:flex-none [@media(max-height:30rem)]:overflow-visible">
          {children}
        </div>
        {pied && (
          <footer className="flex shrink-0 flex-wrap justify-end gap-2 max-sm:[&>button]:flex-1 border-t border-border px-4 py-3 sm:px-6">{pied}</footer>
        )}
      </DialogContent>
    </Dialog>
  )
}
