"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { FileDown, Loader2, Pill } from "lucide-react"
import { toast } from "sonner"

import { EmptyState, ErrorState, LoadingState, errorText } from "@/components/common/states"
import { StatusBadge } from "@/components/common/status-badge"
import TraitementModal from "@/components/health/traitement-modal"
import { Button } from "@/components/ui/button"
import { santeApi, type FicheMedicale, type TraitementApporte } from "@/lib/api"
import { STATUTS, exportRestitutionPdf, nomComplet, periode, resumePosologie } from "@/lib/traitements"

/**
 * Médicaments apportés (2026-12-21) dans la fiche médicale : liste (en cours d'abord), détail et fiche de restitution
 * remise au départ (D8). La saisie se fait dans la PWA, après le scan du patient.
 */
export default function MedicamentsPatient({ fiche }: { fiche: FicheMedicale }) {
  const matricule = fiche.patient.matricule
  const [traitements, setTraitements] = useState<TraitementApporte[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const derniere = useRef(0)

  const load = useCallback(async () => {
    const requete = ++derniere.current
    setError(null)
    try {
      const res = await santeApi.getPatientTraitements(matricule)
      if (requete === derniere.current) setTraitements(res.data)
    } catch (err) {
      if (requete === derniere.current) setError(errorText(err, "Médicaments indisponibles"))
    }
  }, [matricule])

  useEffect(() => {
    setTraitements(null)
    load()
  }, [load])

  const restitution = async () => {
    setExporting(true)
    try {
      await exportRestitutionPdf(fiche, (await santeApi.getPatientTraitements(matricule)).data)
    } catch (err) {
      toast.error(errorText(err, "Fiche de restitution impossible"))
    } finally {
      setExporting(false)
    }
  }

  const enCours = traitements?.filter((t) => t.statut === "actif").length ?? 0

  return (
    <section aria-labelledby="fiche-medicaments" className="space-y-3 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="fiche-medicaments" className="font-semibold">
          Médicaments ({traitements ? `${enCours} en cours sur ${traitements.length}` : "…"})
        </h3>
        {traitements && traitements.length > 0 && (
          <Button size="sm" variant="outline" className="gap-2" onClick={restitution} disabled={exporting}>
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileDown className="h-4 w-4" aria-hidden="true" />}
            Fiche de restitution (PDF)
          </Button>
        )}
      </div>
      {error ? <ErrorState message={error} onRetry={load} /> : !traitements ? <LoadingState /> : traitements.length === 0 ? (
        <EmptyState icon={Pill} message="Aucun médicament enregistré." />
      ) : (
        <ul role="list" className="divide-y divide-border">
          {traitements.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => setSelected(t.id)}
                className="w-full min-w-0 rounded-md px-2 py-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {nomComplet(t)}
                  <StatusBadge tone={STATUTS[t.statut].ton}>{STATUTS[t.statut].libelle}</StatusBadge>
                  {t.prises_manquees > 0 && <StatusBadge tone="danger">{t.prises_manquees} manquée{t.prises_manquees > 1 ? "s" : ""}</StatusBadge>}
                </p>
                <p className="text-sm text-muted-foreground">{resumePosologie(t)} · {periode(t)}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
      <TraitementModal traitementId={selected} infos={fiche.informations_medicales} onClose={() => setSelected(null)} onChanged={load} />
    </section>
  )
}
