"use client"

import { useState } from "react"
import { FileText, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { errorText } from "@/components/common/states"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { anneeEdition, editionConsultee, evaluationsApi, type TypeListeClasses } from "@/lib/api"
import { telecharger } from "@/lib/documents/generer"
import {
  chargerRessourcesListes, classesDisponibles, listesClassesPDF, nomFichierListes, texteEffectif,
} from "@/lib/documents/listes-classes"
import { EDITION } from "@/lib/edition"
import { parametresPrets } from "@/lib/parametres-edition"

const TOUTES = "toutes"

/**
 * Listes de classes à imprimer et afficher devant chaque classe : par niveau du séminaire (Pépinière comprise) ou par
 * classe de Coran, toutes les classes (une par page) ou une seule. Données : GET /scientific/listes-classes (rôles
 * admin, scientifique, super_admin ; l'API refuse les autres).
 */
export default function ListesClassesDialog({ open, onOpenChange }: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [type, setType] = useState<TypeListeClasses>("niveau")
  const [classe, setClasse] = useState(TOUTES)
  const [enCours, setEnCours] = useState(false)

  const changerType = (valeur: string) => {
    setType(valeur as TypeListeClasses)
    setClasse(TOUTES)
  }

  const generer = async () => {
    setEnCours(true)
    try {
      const choisie = classe === TOUTES ? undefined : classe
      const [reponse, ressources] = await Promise.all([evaluationsApi.listesClasses(type, choisie), chargerRessourcesListes()])
      await parametresPrets()
      const nonClasses = reponse.non_classes > 0
        ? `${texteEffectif(reponse.non_classes)} sans ${type === "coran" ? "classe de Coran" : "niveau"} (test pas encore passé) : absent${reponse.non_classes > 1 ? "s" : ""} des listes.`
        : undefined
      if (reponse.classes.length === 0) {
        toast.warning("Aucun séminariste classé : aucun PDF généré.", nonClasses ? { description: nonClasses } : undefined)
        return
      }
      const archive = editionConsultee.get()
      const textes = {
        edition: archive ? `Édition ${anneeEdition(archive)}` : `${EDITION.libelle} · ${EDITION.dates}`,
        genereLe: new Date(),
      }
      const doc = listesClassesPDF(type, reponse.classes, ressources, textes)
      telecharger(doc.output("blob"), nomFichierListes(reponse.edition, type, choisie))
      const total = reponse.classes.reduce((n, c) => n + c.effectif, 0)
      const classes = reponse.classes.length
      toast.success(`PDF téléchargé : ${classes} classe${classes > 1 ? "s" : ""}, ${texteEffectif(total)}`,
        nonClasses ? { description: nonClasses } : undefined)
      onOpenChange(false)
    } catch (err) {
      toast.error(errorText(err, "Génération des listes impossible"))
    } finally {
      setEnCours(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !enCours && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Listes de classes</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Classes</legend>
            <RadioGroup value={type} onValueChange={changerType} disabled={enCours}>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="niveau" id="listes-niveau" />
                <Label htmlFor="listes-niveau" className="font-normal">Par niveau du séminaire</Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="coran" id="listes-coran" />
                <Label htmlFor="listes-coran" className="font-normal">Par classe de Coran</Label>
              </div>
            </RadioGroup>
          </fieldset>

          <div className="space-y-1.5">
            <Label htmlFor="listes-classe">{type === "coran" ? "Classe de Coran" : "Niveau"}</Label>
            <Select value={classe} onValueChange={setClasse} disabled={enCours}>
              <SelectTrigger id="listes-classe" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TOUTES}>{type === "coran" ? "Toutes les classes" : "Tous les niveaux"}</SelectItem>
                {classesDisponibles(type).map((c) => <SelectItem key={c.valeur} value={c.valeur}>{c.libelle}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <p className="text-sm text-muted-foreground">
            A4 portrait, une classe par page, triée par nom : N°, nom, prénoms et matricule. Paiements vérifiés seulement.
          </p>
        </div>

        <DialogFooter className="gap-2">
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
