"use client"

import { useState } from "react"
import { FileText, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { recensementCoApi } from "@/lib/api"
import {
  chargerRessourcesFichesCO, fichesCoPDF, grouperParCommission, nomFichierFichesCO, type GroupeCommission,
} from "@/lib/documents/fiches-co"
import { telecharger } from "@/lib/documents/generer"
import { EDITION } from "@/lib/edition"
import { parametresPrets } from "@/lib/parametres-edition"
import { ALL, buildFilterParams, filtresActifsDetail, type FiltresCO } from "@/lib/recensement-co"
import { apiErrorMessage } from "./co-shared"

type Decoupage = "unique" | "par-commission"

/** Délai entre deux téléchargements « un fichier par commission » (le navigateur peut demander une autorisation). */
const PAUSE_TELECHARGEMENT_MS = 700

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Export PDF des fiches CO pour la vérification : une commission, ou toutes (un seul document classé par commission
 * avec récapitulatif, ou un fichier par commission). Les autres filtres actifs de la liste s'appliquent ; la
 * commission choisie ici remplace celle du filtre.
 */
export default function CoExportPdfDialog({ open, onOpenChange, commissions, filtres, edition }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  commissions: string[]
  /** Filtres de la liste (recherche affichée comprise) */
  filtres: FiltresCO
  edition: string | null
}) {
  const [commission, setCommission] = useState(filtres.commission)
  const [decoupage, setDecoupage] = useState<Decoupage>("unique")
  const [etape, setEtape] = useState<string | null>(null)
  const enCours = etape !== null
  const toutes = commission === ALL
  // Filtres autres que la commission, rappelés dans la fenêtre
  const autresFiltres = filtresActifsDetail(filtres).filter((f) => f.champ !== "commission")
  const recherche = filtres.q.trim()

  const generer = async () => {
    setEtape("Chargement des fiches…")
    try {
      // Route d'export dédiée : l'API journalise l'extraction comme les exports CSV et Excel
      const { data: fiches } = await recensementCoApi.exportFiches(buildFilterParams({ ...filtres, commission }))
      if (fiches.length === 0) {
        toast.warning("Aucune fiche ne correspond : aucun PDF généré.")
        return
      }
      const { ressources, illisibles } = await chargerRessourcesFichesCO(fiches, (faits, total) =>
        setEtape(`Chargement des photos : ${faits} / ${total}`))
      setEtape("Mise en page du PDF…")
      await pause(0) // laisse le navigateur afficher l'étape avant le calcul
      await parametresPrets()
      const textes = { edition: `An-Nour ${EDITION.libelle} · ${EDITION.dates}`, genereLe: new Date() }
      const groupes = grouperParCommission(fiches)
      const produire = (liste: GroupeCommission[], nom: string, recapitulatif: boolean) =>
        telecharger(fichesCoPDF(liste, ressources, textes, { recapitulatif }).output("blob"), nom)

      if (!toutes) {
        produire(groupes, nomFichierFichesCO(edition, commission), false)
      } else if (decoupage === "unique") {
        produire(groupes, nomFichierFichesCO(edition), true)
      } else {
        for (const [i, g] of groupes.entries()) {
          setEtape(`Fichier ${i + 1} / ${groupes.length} : ${g.commission}`)
          if (i > 0) await pause(PAUSE_TELECHARGEMENT_MS)
          produire([g], nomFichierFichesCO(edition, g.commission), false)
        }
      }
      const fichiers = toutes && decoupage === "par-commission" ? groupes.length : 1
      toast.success(
        fichiers > 1 ? `${fichiers} PDF téléchargés (${fiches.length} fiches)` : `PDF téléchargé (${fiches.length} fiches)`,
        illisibles.length > 0
          ? { description: `${illisibles.length} photo${illisibles.length > 1 ? "s" : ""} illisible${illisibles.length > 1 ? "s" : ""} : remplacée${illisibles.length > 1 ? "s" : ""} par l'avatar.` }
          : undefined,
      )
      onOpenChange(false)
    } catch (err) {
      toast.error(apiErrorMessage(err, "Export PDF impossible"))
    } finally {
      setEtape(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !enCours && onOpenChange(o)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Exporter les fiches en PDF</DialogTitle>
          <DialogDescription>
            Liste de vérification avec photos, classée par commission (responsables d&apos;abord, puis ordre alphabétique).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="co-pdf-commission">Commission</Label>
            <Select value={commission} onValueChange={setCommission} disabled={enCours}>
              <SelectTrigger id="co-pdf-commission" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Toutes les commissions</SelectItem>
                {commissions.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {toutes && (
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">Fichiers</legend>
              <RadioGroup value={decoupage} onValueChange={(v) => setDecoupage(v as Decoupage)} disabled={enCours}>
                <div className="flex items-start gap-2">
                  <RadioGroupItem value="unique" id="co-pdf-unique" className="mt-0.5" />
                  <Label htmlFor="co-pdf-unique" className="block font-normal leading-snug">
                    Un seul document classé par commission
                    <span className="block text-xs text-muted-foreground">Récapitulatif des effectifs en première page, chaque commission sur une nouvelle page.</span>
                  </Label>
                </div>
                <div className="flex items-start gap-2">
                  <RadioGroupItem value="par-commission" id="co-pdf-separes" className="mt-0.5" />
                  <Label htmlFor="co-pdf-separes" className="block font-normal leading-snug">
                    Un fichier par commission
                    <span className="block text-xs text-muted-foreground">Le navigateur peut demander l&apos;autorisation de télécharger plusieurs fichiers.</span>
                  </Label>
                </div>
              </RadioGroup>
            </fieldset>
          )}

          {(autresFiltres.length > 0 || recherche) && (
            <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
              Filtres appliqués :{" "}
              {[...autresFiltres.map((f) => `${f.label} : ${f.valeur}`), ...(recherche ? [`recherche « ${recherche} »`] : [])].join(" · ")}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Document interne contenant des données personnelles (téléphone, email) : ne pas le diffuser.
          </p>
        </div>

        <DialogFooter className="gap-2 sm:items-center">
          <p className="mr-auto text-sm text-muted-foreground" aria-live="polite">{etape}</p>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={enCours}>Annuler</Button>
          <Button onClick={generer} disabled={enCours} className="gap-2">
            {enCours ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileText className="h-4 w-4" aria-hidden="true" />}
            Générer le PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
