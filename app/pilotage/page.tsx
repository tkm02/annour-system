"use client"

import { RefreshCw } from "lucide-react"

import DashboardLayout from "@/components/layout/dashboard-layout"
import IndicateursSeminaireVue from "@/components/pilotage/indicateurs-seminaire"
import { PageHeader } from "@/components/common/page-header"
import { StatGridSkeleton } from "@/components/common/stat-card"
import { ErrorState, ListSkeleton, errorText } from "@/components/common/states"
import { Button } from "@/components/ui/button"
import { tableauDeBordApi } from "@/lib/api"
import { useRemoteData } from "@/hooks/use-remote-data"

/** Indicateurs de l'édition courante pour le comité managérial (Manager Général et adjoint) : lecture seule. */
export default function PilotagePage() {
  const { data, error, loading, reload } = useRemoteData(tableauDeBordApi.indicateurs)
  const firstLoad = loading && !data

  return (
    <DashboardLayout>
      <PageHeader
        title="Indicateurs du séminaire"
        actions={
          <Button variant="outline" onClick={reload} disabled={loading}>
            <RefreshCw className={loading ? "animate-spin" : undefined} aria-hidden="true" />
            Actualiser
          </Button>
        }
      />
      {error ? (
        <ErrorState
          message={errorText(error, "Impossible de charger les indicateurs. Vérifiez votre connexion puis réessayez.")}
          onRetry={reload}
        />
      ) : firstLoad || !data ? (
        <div className="space-y-6">
          <StatGridSkeleton />
          <div className="rounded-[18px] bg-card p-6 shadow-soft"><ListSkeleton rows={4} /></div>
        </div>
      ) : (
        <IndicateursSeminaireVue data={data} />
      )}
    </DashboardLayout>
  )
}
