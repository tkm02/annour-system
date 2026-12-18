"use client"

import { useEffect, useId, useRef, useState } from "react"
import { CalendarDays, ChevronDown, Clock } from "lucide-react"

import { Input } from "@/components/ui/input"
import { erreurPeriode, libellePeriode, raccourcisPeriode, type Periode } from "@/lib/periode"
import { cn } from "@/lib/utils"

/**
 * Date « Maintenant » (guide des écrans métier, § 4.4) : un champ en lecture et un lien « Modifier » qui révèle
 * un <input type="datetime-local">. Valeur vide = date de l'enregistrement (le serveur la fixe).
 */
export function DateMaintenant({ id, value, onChange, label = "Date" }: {
  id: string
  /** Valeur d'un <input type="datetime-local"> ; "" = maintenant */
  value: string
  onChange: (value: string) => void
  label?: string
}) {
  const [edition, setEdition] = useState(value !== "")
  const champ = useRef<HTMLInputElement>(null)
  useEffect(() => { if (edition && value === "") champ.current?.focus() }, [edition, value])

  if (!edition) {
    return (
      <div className="flex h-10 items-center gap-2 rounded-xl bg-tint px-3.5 text-sm">
        <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
        <span id={id} className="flex-1 font-medium">Maintenant</span>
        <button
          type="button"
          onClick={() => setEdition(true)}
          aria-label={`Modifier : ${label}`}
          className="rounded-md px-1 text-sm font-semibold text-primary hover:underline focus-visible:shadow-(--focus) focus-visible:outline-none"
        >
          Modifier
        </button>
      </div>
    )
  }
  return (
    <div className="flex items-center gap-2">
      <Input ref={champ} id={id} type="datetime-local" value={value} onChange={(e) => onChange(e.target.value)} />
      <button
        type="button"
        onClick={() => { onChange(""); setEdition(false) }}
        className="shrink-0 rounded-md px-1 text-sm font-semibold text-primary hover:underline focus-visible:shadow-(--focus) focus-visible:outline-none"
      >
        Maintenant
      </button>
    </div>
  )
}

/**
 * Période (guide § 4.4) : un bouton qui affiche « 11/12/2026 → 17/12/2026 · 7 jours » et ouvre un panneau avec
 * les deux dates et des raccourcis. `maxJours` : au-delà, le message s'affiche (le parent désactive son action).
 */
export function PeriodeField({ value, onChange, maxJours, label = "Période", raccourcis, facultatif, surFond, className }: {
  value: Periode
  onChange: (value: Periode) => void
  maxJours?: number
  label?: string
  /** Filtre de liste : aucune date = « Toute la période » (raccourci pour effacer) */
  facultatif?: boolean
  /** Posé sur le fond de page : champ blanc */
  surFond?: boolean
  /** Raccourcis supplémentaires (ex. « Toute l'édition ») */
  raccourcis?: { id: string; label: string; periode: Periode }[]
  className?: string
}) {
  const [ouvert, setOuvert] = useState(false)
  const conteneur = useRef<HTMLDivElement>(null)
  const bouton = useRef<HTMLButtonElement>(null)
  const panneauId = useId()
  const debutId = useId()
  const finId = useId()
  const videe = !value.debut && !value.fin
  const erreur = facultatif && (videe || (!!value.debut !== !!value.fin)) ? null : erreurPeriode(value, maxJours)
  const libelle = libellePeriode(value)
  const dates = facultatif && videe ? "Toute la période" : facultatif && !value.fin ? `Depuis le ${libelle.dates.split(" → ")[0]}`
    : facultatif && !value.debut ? `Jusqu'au ${libelle.dates.split(" → ")[1]}` : libelle.dates
  const duree = facultatif && (!value.debut || !value.fin) ? "" : libelle.duree
  const choix = [
    ...raccourcisPeriode(),
    ...(raccourcis ?? []),
    ...(facultatif ? [{ id: "tout", label: "Toute la période", periode: { debut: "", fin: "" } }] : []),
  ]
  const actif = facultatif && !videe

  useEffect(() => {
    if (!ouvert) return
    const clic = (e: MouseEvent) => { if (!conteneur.current?.contains(e.target as Node)) setOuvert(false) }
    const touche = (e: KeyboardEvent) => { if (e.key === "Escape") { setOuvert(false); bouton.current?.focus() } }
    document.addEventListener("mousedown", clic)
    document.addEventListener("keydown", touche)
    return () => { document.removeEventListener("mousedown", clic); document.removeEventListener("keydown", touche) }
  }, [ouvert])

  return (
    <div ref={conteneur} className={cn("relative", className)}>
      <button
        ref={bouton}
        type="button"
        aria-expanded={ouvert}
        aria-controls={panneauId}
        aria-label={`${label} : ${dates}${duree ? `, ${duree}` : ""}`}
        onClick={() => setOuvert((o) => !o)}
        className={cn(
          "flex h-10 w-full items-center gap-2 rounded-xl bg-tint px-3.5 text-left text-sm hover:bg-tint-2 focus-visible:bg-card focus-visible:shadow-(--focus) focus-visible:outline-none",
          surFond && "bg-card shadow-soft",
          actif && "bg-accent text-accent-foreground hover:bg-accent-hover",
          erreur && "bg-destructive-soft/50 shadow-[inset_0_0_0_1.5px_var(--destructive)]"
        )}
      >
        <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate font-medium tabular-nums">{dates}</span>
        {duree && <span className="shrink-0 text-xs text-muted-foreground">{duree}</span>}
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
      {erreur && <p role="alert" className="mt-1.5 text-xs font-medium text-destructive-strong">{erreur}</p>}
      {ouvert && (
        <div
          id={panneauId}
          role="group"
          aria-label={label}
          className="absolute left-0 z-40 mt-2 w-[min(320px,calc(100vw-48px))] space-y-3 rounded-2xl bg-popover p-4 text-popover-foreground shadow-float"
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor={debutId} className="text-xs font-semibold">Du</label>
              <Input id={debutId} type="date" value={value.debut} max={value.fin || undefined} autoFocus
                onChange={(e) => onChange({ ...value, debut: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor={finId} className="text-xs font-semibold">Au</label>
              <Input id={finId} type="date" value={value.fin} min={value.debut || undefined}
                onChange={(e) => onChange({ ...value, fin: e.target.value })} />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {choix.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => { onChange(r.periode); setOuvert(false); bouton.current?.focus() }}
                className="h-8 rounded-lg bg-tint px-2.5 text-xs font-semibold text-foreground hover:bg-accent hover:text-accent-foreground focus-visible:shadow-(--focus) focus-visible:outline-none"
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
