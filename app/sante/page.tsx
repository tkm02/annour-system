"use client"

import { useCallback, useEffect, useState } from "react"

import { PageHeader } from "@/components/common/page-header"
import { StatGridSkeleton } from "@/components/common/stat-card"
import { ErrorState, ListSkeleton, errorText } from "@/components/common/states"
import HealthDemographics from "@/components/health/health-demographics"
import HealthStats from "@/components/health/health-stats"
import RecentConsultations from "@/components/health/recent-consultations"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { santeApi, type StatistiquesSante } from "@/lib/api"

export default function SantePage() {
  const [stats, setStats] = useState<StatistiquesSante | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setStats(await santeApi.getStatistiques())
    } catch (err) {
      setError(errorText(err, "Statistiques indisponibles"))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <DashboardLayout>
      <PageHeader title="Santé" description="Vue d'ensemble des consultations médicales" />
      {error ? <ErrorState message={error} onRetry={load} /> : !stats ? (
        <div className="space-y-6">
          <StatGridSkeleton count={6} />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-border bg-card p-6"><ListSkeleton rows={4} /></div>
            <div className="rounded-lg border border-border bg-card p-6"><ListSkeleton rows={4} /></div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <HealthStats stats={stats} />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
            <HealthDemographics stats={stats} />
            <RecentConsultations />
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}
