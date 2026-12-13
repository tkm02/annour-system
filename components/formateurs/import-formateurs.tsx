"use client"

// Import des formateurs par fichier CSV ou Excel (lot 6) : 1) aperçu (rien n'est enregistré), 2) confirmation.
// Les doublons sont ignorés par l'API et signalés ; les erreurs sont listées par ligne du fichier.
import { useState } from "react"
import { CheckCircle2, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react"
import { toast } from "sonner"

import { errorText } from "@/components/common/states"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { formateursApi, type RapportImportFormateurs } from "@/lib/api"
import { telecharger } from "@/lib/documents/generer"

const TAILLE_MAX = 1024 * 1024

export function BoutonModeleFormateurs() {
  const [enCours, setEnCours] = useState(false)
  const charger = async () => {
    setEnCours(true)
    try {
      const { blob, filename } = await formateursApi.modele()
      telecharger(blob, filename ?? "modele-formateurs.xlsx")
    } catch (e) {
      toast.error(errorText(e, "Modèle indisponible"))
    } finally {
      setEnCours(false)
    }
  }
  return (
    <Button variant="outline" onClick={charger} disabled={enCours}>
      {enCours ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
      Modèle de fichier
    </Button>
  )
}

export function ImportFormateurs({ onImporte }: { onImporte: () => void }) {
  const [ouvert, setOuvert] = useState(false)
  const [fichier, setFichier] = useState<File | null>(null)
  const [rapport, setRapport] = useState<RapportImportFormateurs | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)

  const fermer = (valeur: boolean) => {
    setOuvert(valeur)
    if (!valeur) {
      setFichier(null)
      setRapport(null)
      setErreur(null)
    }
  }

  const choisir = (f: File | null) => {
    setRapport(null)
    setErreur(f && f.size > TAILLE_MAX ? "Fichier trop volumineux (1 Mo au maximum)." : null)
    setFichier(f && f.size <= TAILLE_MAX ? f : null)
  }

  const lancer = async (confirmer: boolean) => {
    if (!fichier) return
    setEnCours(true)
    setErreur(null)
    try {
      const resultat = await formateursApi.importer(fichier, confirmer)
      setRapport(resultat)
      if (confirmer) {
        toast.success(`${resultat.crees} formateur${resultat.crees > 1 ? "s" : ""} importé${resultat.crees > 1 ? "s" : ""}`)
        onImporte()
      }
    } catch (e) {
      setErreur(errorText(e, "Import impossible"))
    } finally {
      setEnCours(false)
    }
  }

  const n = rapport?.valides.length ?? 0

  return (
    <>
      <Button onClick={() => setOuvert(true)}>
        <Upload aria-hidden="true" /> Importer un fichier
      </Button>
      <Dialog open={ouvert} onOpenChange={fermer}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Importer des formateurs</DialogTitle>
            <DialogDescription>
              Fichier Excel (.xlsx) ou CSV, 500 lignes et 1 Mo au plus. Colonnes obligatoires : Nom, Prénoms, Téléphone ;
              facultatives : Titre, Module, Email. Un aperçu est affiché avant tout enregistrement.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <label htmlFor="import-formateurs-fichier" className="text-sm font-medium">Fichier</label>
            <Input id="import-formateurs-fichier" type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => choisir(e.target.files?.[0] ?? null)} />
          </div>

          {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}

          {rapport && (
            <div className="space-y-3 text-sm" aria-live="polite">
              {rapport.confirme ? (
                <p className="flex items-center gap-2 font-medium text-success">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {rapport.crees} formateur{rapport.crees > 1 ? "s" : ""} enregistré{rapport.crees > 1 ? "s" : ""}.
                </p>
              ) : (
                <p className="font-medium">
                  Aperçu : {rapport.total} ligne{rapport.total > 1 ? "s" : ""} lue{rapport.total > 1 ? "s" : ""} — {n} à importer,{" "}
                  {rapport.erreurs.length} en erreur, {rapport.doublons.length} doublon{rapport.doublons.length > 1 ? "s" : ""}.
                </p>
              )}
              {!rapport.confirme && n > 0 && (
                <ul className="max-h-40 overflow-y-auto rounded-md border border-border p-2">
                  {rapport.valides.map((v) => (
                    <li key={v.ligne} className="flex gap-2">
                      <span className="w-14 shrink-0 text-muted-foreground">L. {v.ligne}</span>
                      <span>{[v.titre, v.prenoms, v.nom].filter(Boolean).join(" ")}{v.module ? ` — ${v.module}` : ""}</span>
                    </li>
                  ))}
                </ul>
              )}
              {rapport.erreurs.length > 0 && (
                <div>
                  <p className="font-medium text-destructive">Lignes en erreur (non importées)</p>
                  <ul className="max-h-40 overflow-y-auto rounded-md border border-destructive/40 p-2">
                    {rapport.erreurs.map((e) => (
                      <li key={e.ligne} className="flex gap-2">
                        <span className="w-14 shrink-0 text-muted-foreground">L. {e.ligne}</span>
                        <span>{e.messages.join(" · ")}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {rapport.doublons.length > 0 && (
                <div>
                  <p className="font-medium">Doublons ignorés</p>
                  <ul className="max-h-32 overflow-y-auto rounded-md border border-border p-2">
                    {rapport.doublons.map((d) => (
                      <li key={d.ligne} className="flex gap-2">
                        <span className="w-14 shrink-0 text-muted-foreground">L. {d.ligne}</span>
                        <span>{d.nom} — {d.motif}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => fermer(false)}>Fermer</Button>
            {(!rapport || rapport.confirme) ? (
              <Button variant={rapport?.confirme ? "outline" : "default"} onClick={() => lancer(false)} disabled={!fichier || enCours}>
                {enCours ? <Loader2 className="animate-spin" aria-hidden="true" /> : <FileSpreadsheet aria-hidden="true" />}
                Analyser le fichier
              </Button>
            ) : (
              <Button onClick={() => lancer(true)} disabled={enCours || n === 0}>
                {enCours ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Upload aria-hidden="true" />}
                {n === 0 ? "Aucune ligne à importer" : `Importer ${n} formateur${n > 1 ? "s" : ""}`}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
