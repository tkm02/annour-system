"use client"

import type React from "react"
import { useCallback, useState } from "react"
import { History, Loader2 } from "lucide-react"
import { toast } from "sonner"

import Field from "@/components/common/field"
import { StatusBadge } from "@/components/common/status-badge"
import { errorText } from "@/components/common/states"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useRemoteData } from "@/hooks/use-remote-data"
import { evaluationsApi } from "@/lib/api"
import {
  formatNote, libelleChampHistorique, libelleManquantes, lireNote, tonMention, type LigneEvaluation,
} from "@/lib/evaluations"
import { formatDate } from "@/lib/format"
import { niveauSeminaire } from "@/lib/niveaux"

type Saisie = "test_entree" | "test_sortie" | "conduite"

const MOTIF_MIN = 3

/** Détail d'un séminariste (lot 7) : notes, conduite, historique ; corrections motivées pour la commission. */
export default function EvaluationDetailDialog({ ligne, peutSaisir, onClose, onSaved }: {
  ligne: LigneEvaluation | null
  peutSaisir: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [saisie, setSaisie] = useState<Saisie | null>(null)
  const [valeur, setValeur] = useState("")
  const [sens, setSens] = useState<-1 | 1>(-1)
  const [motif, setMotif] = useState("")
  const [busy, setBusy] = useState(false)
  const matricule = ligne?.matricule ?? null
  const fetcher = useCallback(() => evaluationsApi.historique(matricule as string), [matricule])
  const historique = useRemoteData(matricule && peutSaisir ? fetcher : null)

  const ouvrir = (s: Saisie) => {
    setSaisie(s)
    setValeur("")
    setMotif("")
    setSens(-1)
  }

  if (!ligne) return null

  const existante = saisie === "test_entree" ? ligne.test_entree : saisie === "test_sortie" ? ligne.test_sortie : null
  const motifRequis = saisie === "conduite" || existante !== null
  const note = saisie === "conduite"
    ? lireNote(valeur)
    : saisie ? lireNote(valeur, { demiPoint: saisie === "test_entree" }) : null
  const valide = note !== null && (saisie !== "conduite" || note > 0) && (!motifRequis || motif.trim().length >= MOTIF_MIN)

  const enregistrer = async () => {
    if (!saisie || note === null) return
    setBusy(true)
    try {
      const m = motif.trim() || undefined
      if (saisie === "test_entree") {
        const r = await evaluationsApi.saisirTestEntree(ligne.matricule, note, m)
        toast.success(`Test d'entrée enregistré : ${note}/20 → ${niveauSeminaire(r.niveau)?.libelle ?? r.niveau}`)
      } else if (saisie === "test_sortie") {
        await evaluationsApi.saisirTestSortie(ligne.matricule, note, m)
        toast.success(`Test de sortie enregistré : ${formatNote(note)}/20`)
      } else {
        await evaluationsApi.ajusterConduite(ligne.matricule, sens * note, motif.trim())
        toast.success("Ajustement de conduite enregistré")
      }
      setSaisie(null)
      historique.reload()
      onSaved()
    } catch (err) {
      toast.error(errorText(err, "Enregistrement impossible"))
    } finally {
      setBusy(false)
    }
  }

  const c = ligne.conduite
  if (!c) return null   // édition passée (ancien modèle) : pas de détail ni de saisie
  const ligneInfo = (libelle: string, contenu: React.ReactNode) => (
    <div className="flex items-start justify-between gap-3 border-b border-border py-2 text-sm">
      <dt className="text-muted-foreground">{libelle}</dt>
      <dd className="text-right font-medium text-foreground">{contenu}</dd>
    </div>
  )

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{ligne.nom} {ligne.prenom}</DialogTitle>
          <DialogDescription>
            <span className="font-mono">{ligne.matricule}</span> • {ligne.age} ans •{" "}
            {niveauSeminaire(ligne.niveau)?.libelle ?? "Non classé"}
          </DialogDescription>
        </DialogHeader>

        <dl>
          {ligneInfo("Test d'entrée (coef. 1)", ligne.test_entree === null
            ? (ligne.a_reclasser
              ? <StatusBadge tone="warning">Ancienne note {formatNote(ligne.ancienne_note_entree)}/20 : à reclasser</StatusBadge>
              : "Non passé")
            : <>{formatNote(ligne.test_entree)}/20{ligne.age_declare ? " (âge déclaré)" : ""}</>)}
          {ligneInfo("Test de Coran (orientation)", ligne.coran_niveau
            ? <>{ligne.coran_niveau}{ligne.coran_a_signaler ? " • à signaler" : ""}</> : "Non passé")}
          {ligneInfo("Conduite (coef. 1)", <>{formatNote(c.note)}/20 • {c.absences} absence(s), {c.justifiees} justifiée(s)
            sur {c.seances} séance(s)</>)}
          {ligneInfo("Test de sortie (coef. 2)", ligne.test_sortie === null ? "Non passé" : `${formatNote(ligne.test_sortie)}/20`)}
          {ligneInfo("Moyenne", ligne.moyenne !== null
            ? <>{formatNote(ligne.moyenne)}/20 <StatusBadge tone={tonMention(ligne.mention)}>{ligne.mention}</StatusBadge></>
            : ligne.provisoire !== null
              ? `Provisoire ${formatNote(ligne.provisoire)}/20 (manque : ${libelleManquantes(ligne.manquantes)})`
              : "—")}
        </dl>

        {c.ajustements.length > 0 && (
          <section aria-labelledby="ajustements-titre" className="space-y-2">
            <h3 id="ajustements-titre" className="text-sm font-semibold">Ajustements de conduite</h3>
            <ul className="space-y-1 text-sm">
              {c.ajustements.map((a) => (
                <li key={a.id} className="flex gap-2">
                  <span className="w-12 shrink-0 font-semibold tabular-nums">{a.points > 0 ? "+" : ""}{formatNote(a.points)}</span>
                  <span className="min-w-0 flex-1">{a.motif}</span>
                  <span className="shrink-0 text-muted-foreground">{a.par}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {peutSaisir && (
          <section aria-label="Saisies" className="space-y-3 rounded-lg border border-border bg-muted/40 p-3">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant={saisie === "test_entree" ? "default" : "outline"} onClick={() => ouvrir("test_entree")}>
                {ligne.test_entree === null ? "Saisir le test d'entrée" : "Corriger le test d'entrée"}
              </Button>
              <Button size="sm" variant={saisie === "test_sortie" ? "default" : "outline"} onClick={() => ouvrir("test_sortie")}
                disabled={ligne.test_entree === null}>
                {ligne.test_sortie === null ? "Saisir le test de sortie" : "Corriger le test de sortie"}
              </Button>
              <Button size="sm" variant={saisie === "conduite" ? "default" : "outline"} onClick={() => ouvrir("conduite")}>
                Ajuster la conduite
              </Button>
            </div>
            {saisie && (
              <div className="space-y-3">
                {saisie === "conduite" && (
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Sens de l'ajustement">
                    {([[-1, "Retirer"], [1, "Ajouter"]] as const).map(([v, l]) => (
                      <Button key={v} type="button" size="sm" role="radio" aria-checked={sens === v}
                        variant={sens === v ? "default" : "outline"} onClick={() => setSens(v)}>{l} des points</Button>
                    ))}
                  </div>
                )}
                <Field id="saisie-note" label={saisie === "conduite" ? "Points" : "Note sur 20"}
                  hint={saisie === "test_entree" ? "Par demi-point (ex. 12,5) : le serveur attribue le niveau (barème, âge, équilibre A/B)."
                    : saisie === "test_sortie" ? "Deux décimales au plus (ex. 13,5)." : "Ex. 1 ou 0,5"}>
                  {(p) => <Input {...p} inputMode="decimal" value={valeur} onChange={(e) => setValeur(e.target.value)}
                    className="w-32 text-center font-semibold tabular-nums" />}
                </Field>
                {motifRequis && (
                  <Field id="saisie-motif" label={saisie === "conduite" ? "Motif" : "Motif de la correction"}
                    hint="Obligatoire, conservé dans l'historique.">
                    {(p) => <Textarea {...p} value={motif} maxLength={300} rows={2} onChange={(e) => setMotif(e.target.value)} />}
                  </Field>
                )}
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setSaisie(null)} disabled={busy}>Annuler</Button>
                  <Button onClick={enregistrer} disabled={!valide || busy}>
                    {busy && <Loader2 className="animate-spin" aria-hidden="true" />}Enregistrer
                  </Button>
                </div>
              </div>
            )}
          </section>
        )}

        {peutSaisir && (
          <section aria-labelledby="historique-titre" className="space-y-2">
            <h3 id="historique-titre" className="flex items-center gap-2 text-sm font-semibold">
              <History className="h-4 w-4" aria-hidden="true" />Historique
            </h3>
            {historique.loading && !historique.data ? (
              <p className="text-sm text-muted-foreground">Chargement…</p>
            ) : historique.error ? (
              <p className="text-sm text-destructive">{errorText(historique.error, "Historique indisponible")}</p>
            ) : (historique.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune saisie enregistrée.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {(historique.data ?? []).map((h, i) => (
                  <li key={`${h.created_at}-${i}`} className="rounded-md border border-border p-2">
                    <p>
                      <span className="font-medium">{libelleChampHistorique(h.champ)}</span> :{" "}
                      {h.ancienne ?? "—"} → {h.nouvelle ?? "—"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {h.par} • {formatDate(h.created_at)}{h.motif ? ` • ${h.motif}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </DialogContent>
    </Dialog>
  )
}
