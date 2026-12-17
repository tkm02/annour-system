"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { ArrowRight, ClipboardList } from "lucide-react"

import { EmptyState, ErrorState, ListSkeleton, errorText } from "@/components/common/states"
import ConsultationModal from "@/components/health/consultation-modal"
import HealthSeminaristModal from "@/components/health/health-seminarist-modal"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { santeApi, type Consultation } from "@/lib/api"
import { formatDate } from "@/lib/format"

/** Les 5 consultations les plus récentes ; le motif n'est lisible qu'en ouvrant la consultation (écran à la vue de tous). */
export default function RecentConsultations() {
  const [items, setItems] = useState<Consultation[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [fiche, setFiche] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setItems((await santeApi.getConsultations({ limit: 5 })).data)
    } catch (err) {
      setError(errorText(err, "Consultations indisponibles"))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Consultations récentes</CardTitle>
        <CardDescription>Les 5 consultations les plus récentes</CardDescription>
        <CardAction>
          <Button asChild variant="ghost" size="sm" className="font-semibold text-primary hover:text-primary">
            <Link href="/sante/consultations">Tout voir <ArrowRight aria-hidden="true" /></Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {error ? <ErrorState message={error} onRetry={load} /> : !items ? <ListSkeleton rows={5} /> : items.length === 0 ? (
          <EmptyState icon={ClipboardList} message="Aucune consultation pour le moment." />
        ) : (
          <ul role="list" className="divide-y divide-border">
            {items.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => setSelected(c.id)}
                  className="w-full min-w-0 rounded-md px-2 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70">
                  <p className="truncate text-sm font-medium text-foreground">{c.patient_nom_prenoms ?? c.matricule}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(c.date_consultation, true)} — {c.medecin_responsable ?? "—"}</p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      <ConsultationModal consultationId={selected} onClose={() => setSelected(null)} onChanged={load}
        onOpenFiche={(matricule) => { setSelected(null); setFiche(matricule) }} />
      <HealthSeminaristModal matricule={fiche} onClose={() => setFiche(null)} />
    </Card>
  )
}
