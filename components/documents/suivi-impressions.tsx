"use client"

// Registre des impressions de badges (2026-12-23, docs/features/impressions-badges.md) : statut d'un badge, choix
// devant des badges déjà imprimés (exclure ou réimprimer avec motif), historique des lots (re-télécharger, annuler).
import { useState } from "react"
import { Ban, Download, History } from "lucide-react"

import ConfirmDialog from "@/components/common/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatDate, formatNombre } from "@/lib/format"
import {
  LIBELLES_STATUT, MOTIF_AUTRE, MOTIF_LONGUEUR_MAX, MOTIFS_REIMPRESSION, motifFinal, type LotImpression,
  type StatutImpression,
} from "@/lib/impressions"

const TONS: Record<StatutImpression, string> = {
  non_imprime: "text-muted-foreground",
  imprime: "text-success-strong",
  modifie: "text-warning-strong",
}

/** Cellule « Impression » : statut, puis date et auteur de la dernière impression. */
export function StatutImpressionTexte({ statut, detail }: { statut: StatutImpression; detail?: string }) {
  return (
    <span className="flex flex-col text-xs">
      <span className={`font-medium ${TONS[statut]}`}>{LIBELLES_STATUT[statut]}</span>
      {detail && <span className="text-muted-foreground">{detail}</span>}
    </span>
  )
}

/** Motif proposé ou libre (« Autre ») ; `null` tant qu'il est incomplet. */
function ChampMotif({ id, onChange }: { id: string; onChange: (motif: string | null) => void }) {
  const [choix, setChoix] = useState<string>(MOTIFS_REIMPRESSION[0])
  const [libre, setLibre] = useState("")
  const changer = (c: string, l: string) => { setChoix(c); setLibre(l); onChange(motifFinal(c, l)) }
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Motif</Label>
      <Select value={choix} onValueChange={(c) => changer(c, libre)}>
        <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          {[...MOTIFS_REIMPRESSION, MOTIF_AUTRE].map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
        </SelectContent>
      </Select>
      {choix === MOTIF_AUTRE && (
        <Input aria-label="Motif (texte libre)" value={libre} maxLength={MOTIF_LONGUEUR_MAX} placeholder="3 caractères au moins"
          onChange={(e) => changer(choix, e.target.value)} />
      )}
    </div>
  )
}

export type ChoixDejaImprimes = { reimprimer: false } | { reimprimer: true; motif: string }

/** Sélection contenant des badges déjà imprimés : les exclure (par défaut) ou les réimprimer avec un motif. */
export function DialogueDejaImprimes({ ouvert, deja, nouveaux, occupe, onConfirmer, onAnnuler }: {
  ouvert: boolean
  deja: number
  nouveaux: number
  occupe: boolean
  onConfirmer: (choix: ChoixDejaImprimes) => void
  onAnnuler: () => void
}) {
  const [mode, setMode] = useState<"exclure" | "reimprimer">(nouveaux > 0 ? "exclure" : "reimprimer")
  const [motif, setMotif] = useState<string | null>(MOTIFS_REIMPRESSION[0])
  const s = deja > 1 ? "s" : ""
  const invalide = mode === "exclure" ? nouveaux === 0 : !motif
  return (
    <ConfirmDialog
      open={ouvert}
      tone="default"
      title={`${formatNombre(deja)} badge${s} déjà imprimé${s}`}
      description={nouveaux > 0
        ? `La sélection contient aussi ${formatNombre(nouveaux)} badge${nouveaux > 1 ? "s" : ""} jamais imprimé${nouveaux > 1 ? "s" : ""}.`
        : "Aucun badge de la sélection n'est nouveau."}
      confirmLabel={mode === "exclure" ? `Imprimer ${formatNombre(nouveaux)} badge${nouveaux > 1 ? "s" : ""}` : "Réimprimer"}
      cancelLabel="Annuler"
      busy={occupe}
      confirmDisabled={invalide}
      onCancel={onAnnuler}
      onConfirm={() => onConfirmer(mode === "exclure" ? { reimprimer: false } : { reimprimer: true, motif: motif ?? "" })}
    >
      <RadioGroup value={mode} onValueChange={(v) => setMode(v as typeof mode)} className="gap-3">
        <div className="flex items-start gap-2">
          <RadioGroupItem value="exclure" id="deja-exclure" disabled={nouveaux === 0} className="mt-0.5" />
          <Label htmlFor="deja-exclure" className="font-normal">Exclure les badges déjà imprimés</Label>
        </div>
        <div className="flex items-start gap-2">
          <RadioGroupItem value="reimprimer" id="deja-reimprimer" className="mt-0.5" />
          <Label htmlFor="deja-reimprimer" className="font-normal">Les réimprimer (motif enregistré)</Label>
        </div>
      </RadioGroup>
      {mode === "reimprimer" && <ChampMotif id="motif-reimpression" onChange={setMotif} />}
    </ConfirmDialog>
  )
}

/** Derniers lots du profil : re-télécharger le même PDF (sans nouvel enregistrement) ou annuler un lot raté. */
export function HistoriqueLots({ lots, occupe, onRetelecharger, onAnnuler }: {
  lots: LotImpression[]
  occupe: boolean
  onRetelecharger: (lot: LotImpression) => void
  onAnnuler: (lot: LotImpression, motif: string) => Promise<boolean>
}) {
  const [aAnnuler, setAAnnuler] = useState<LotImpression | null>(null)
  const [motif, setMotif] = useState("")
  const [envoi, setEnvoi] = useState(false)
  const motifValide = motifFinal(MOTIF_AUTRE, motif)
  if (lots.length === 0) return null

  async function confirmer() {
    if (!aAnnuler || !motifValide) return
    setEnvoi(true)
    try {
      if (await onAnnuler(aAnnuler, motifValide)) setAAnnuler(null)
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><History className="size-4" aria-hidden="true" /> Derniers lots</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border">
          {lots.map((lot) => (
            <li key={lot.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span className="min-w-0">
                <span className={`block font-medium ${lot.annule ? "text-muted-foreground line-through" : ""}`}>
                  {formatNombre(lot.nombre)} badge{lot.nombre > 1 ? "s" : ""}
                  {lot.mode === "marquage" ? " · marqués sans PDF" : ""}
                  {lot.reimpression ? ` · réimpression (${lot.motif})` : ""}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {formatDate(lot.created_at, true)} · {lot.par}
                  {lot.annule ? ` · annulé par ${lot.annule_par ?? "—"} (${lot.motif_annulation ?? "—"})` : ""}
                </span>
              </span>
              {!lot.annule && (
                <span className="flex gap-1">
                  <Button type="button" variant="ghost" size="sm" disabled={occupe} onClick={() => onRetelecharger(lot)}
                    aria-label={`Re-télécharger le lot du ${formatDate(lot.created_at, true)}`}>
                    <Download aria-hidden="true" /> PDF
                  </Button>
                  <Button type="button" variant="ghost" size="sm" disabled={occupe} onClick={() => { setMotif(""); setAAnnuler(lot) }}
                    aria-label={`Annuler le lot du ${formatDate(lot.created_at, true)}`}>
                    <Ban aria-hidden="true" /> Annuler
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
      <ConfirmDialog
        open={aAnnuler !== null}
        title="Annuler ce lot ?"
        description={`Les ${formatNombre(aAnnuler?.nombre ?? 0)} badges du lot redeviendront « non imprimés ». Le lot reste dans l'historique.`}
        confirmLabel="Annuler le lot"
        cancelLabel="Retour"
        busy={envoi}
        confirmDisabled={!motifValide}
        onCancel={() => setAAnnuler(null)}
        onConfirm={confirmer}
      >
        <div className="space-y-2">
          <Label htmlFor="motif-annulation">Motif</Label>
          <Input id="motif-annulation" value={motif} maxLength={MOTIF_LONGUEUR_MAX} placeholder="Bourrage, encre vide…"
            onChange={(e) => setMotif(e.target.value)} />
        </div>
      </ConfirmDialog>
    </Card>
  )
}
