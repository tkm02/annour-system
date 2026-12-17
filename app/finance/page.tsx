"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowDownRight, ArrowUpRight, Gift, Info, Inbox, Receipt, Scale, ShoppingCart, Smartphone, Store, Wallet } from "lucide-react"

import SimpleBarChart, { recordToBars } from "@/components/common/bar-chart"
import { DataTable, type Column } from "@/components/common/data-table"
import { PageHeader } from "@/components/common/page-header"
import { StatCard, StatGrid, StatGridSkeleton } from "@/components/common/stat-card"
import { StatusBadge } from "@/components/common/status-badge"
import { EmptyState, ErrorState, ListSkeleton, LoadingState, errorText } from "@/components/common/states"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { useAuth } from "@/contexts/auth-context"
import { ApiError, financeApi, waveFinanceApi, type DashboardFinance, type SoldeWave, type SyncStatus } from "@/lib/api"
import { canViewWave } from "@/lib/roles"
import { formatDate, formatMontant } from "@/lib/format"

type Recente = DashboardFinance["transactions_recentes"][number]

const operations = (count: number) => `${count} opération${count > 1 ? "s" : ""}`

/** Type d'opération : icône + libellé (le sens ne repose pas sur la couleur). */
function TypeBadge({ type }: { type: Recente["type"] }) {
  return type === "ENTREE"
    ? <StatusBadge tone="success" icon={ArrowUpRight}>Entrée</StatusBadge>
    : <StatusBadge tone="neutral" icon={ArrowDownRight}>Sortie</StatusBadge>
}

const libelleComplet = (t: Recente) => `${t.libelle}${t.nom_seminariste ? ` — ${t.nom_seminariste}` : ""}`
const montantSigne = (t: Recente) => `${t.type === "SORTIE" ? "− " : ""}${formatMontant(t.montant)}`

const RECENT_COLUMNS: Column<Recente>[] = [
  { id: "date", header: "Date", cell: (t) => <span className="whitespace-nowrap">{formatDate(t.date_transaction)}</span> },
  {
    id: "type", header: "Type",
    cell: (t) => (
      <span className="inline-flex flex-wrap items-center gap-2">
        <TypeBadge type={t.type} />
        <span className="text-xs text-muted-foreground">{t.categorie}</span>
      </span>
    ),
  },
  { id: "libelle", header: "Libellé", cell: libelleComplet },
  { id: "montant", header: "Montant", align: "right", cell: (t) => <span className="whitespace-nowrap">{montantSigne(t)}</span> },
]

/** F-F7 : état de synchronisation en lecture seule (pas de synchronisation complète proposée). */
function SyncCard() {
  const [status, setStatus] = useState<SyncStatus | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    financeApi.getSyncStatus().then(setStatus).catch((err) => setError(errorText(err, "État indisponible")))
  }, [])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Inscriptions reportées en finances</CardTitle>
        <CardDescription>Inscriptions au paiement vérifié ayant leur entrée financière.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <p className="text-sm text-destructive-strong" role="alert">{error}</p>
        ) : !status ? (
          <LoadingState />
        ) : (
          <>
            <Progress value={status.sync_percentage} aria-label={`${status.sync_percentage} % synchronisé`} />
            <p className="text-sm tabular-nums">
              {status.synced_count} / {status.total_registrations} ({status.sync_percentage} %) — {formatMontant(status.total_amount)}
            </p>
            {status.not_synced_count > 0 && (
              <p className="flex gap-2 text-xs text-muted-foreground">
                <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                {status.not_synced_count} inscription(s) payée(s) sans entrée financière : leur montant manque dans le total
                des entrées. Signalez-le au super administrateur.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}

/** Solde réel du compte Wave Business (finances et super_admin ; l'API refuse les autres). */
function SoldeWaveCard() {
  const [solde, setSolde] = useState<SoldeWave | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    waveFinanceApi.solde().then(setSolde).catch((err) => setMessage(
      err instanceof ApiError && err.status === 503 ? "Paiement en ligne Wave désactivé" : errorText(err, "Solde indisponible")))
  }, [])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Smartphone className="h-4 w-4" aria-hidden="true" /> Compte Wave Business
        </CardTitle>
        <CardDescription>Solde réel lu chez Wave{solde?.simulation ? " (simulateur du testbed)" : ""}.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {message ? (
          <p className="text-sm text-muted-foreground" role="status">{message}</p>
        ) : !solde ? (
          <LoadingState />
        ) : (
          <>
            <p className="text-2xl font-bold tabular-nums">{formatMontant(solde.montant)}</p>
            <p className="text-xs text-muted-foreground">Lu le {formatDate(solde.consulte_at, true)}</p>
          </>
        )}
        <Button asChild size="sm" variant="outline" className="h-auto min-h-8 whitespace-normal py-1.5 text-left">
          <Link href="/finance/wave">Comparaisons et paiements en ligne</Link>
        </Button>
      </CardContent>
    </Card>
  )
}

export default function FinanceDashboardPage() {
  const { user } = useAuth()
  const [data, setData] = useState<DashboardFinance | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    setData(null)
    try {
      setData(await financeApi.getDashboard())
    } catch (err) {
      setError(errorText(err, "Tableau de bord indisponible"))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <DashboardLayout>
      <PageHeader title="Finances" description="Vue d'ensemble des entrées, sorties et du solde." />

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !data ? (
        <div className="space-y-6">
          <StatGridSkeleton count={3} />
          <StatGridSkeleton count={4} />
          <div className="rounded-[18px] bg-card shadow-soft p-6"><ListSkeleton rows={4} /></div>
        </div>
      ) : (
        <div className="space-y-6">
          <StatGrid label="Synthèse" className="lg:grid-cols-3 xl:grid-cols-3">
            <StatCard label="Total des entrées" value={formatMontant(data.total_entrees)} icon={ArrowUpRight} tone="success" />
            {/* Le total des sorties est le montant des sorties (même calcul côté API) : le nombre d'opérations en complément */}
            <StatCard label="Total des sorties" value={formatMontant(data.total_sorties)} icon={ArrowDownRight}
              hint={operations(data.sorties.count)} />
            <StatCard
              label="Solde"
              value={<span className={data.solde < 0 ? "text-destructive-strong" : undefined}>{formatMontant(data.solde)}</span>}
              icon={Scale}
              tone={data.solde < 0 ? "danger" : "brand"}
              hint={data.solde < 0 ? "Solde négatif" : undefined}
            />
          </StatGrid>

          <StatGrid label="Entrées par source">
            <StatCard label="Inscriptions" value={formatMontant(data.inscriptions.montant)} icon={Receipt} hint={operations(data.inscriptions.count)} />
            <StatCard label="Dons" value={formatMontant(data.dons.montant)} icon={Gift} hint={operations(data.dons.count)} />
            <StatCard label="Ventes" value={formatMontant(data.ventes.montant)} icon={ShoppingCart} hint={operations(data.ventes.count)} />
            {data.stands && (
              <StatCard label="Stands" value={formatMontant(data.stands.montant)} icon={Store} hint={operations(data.stands.count)} />
            )}
            <StatCard label="Autres entrées" value={formatMontant(data.autres_entrees.montant)} icon={Wallet} hint={operations(data.autres_entrees.count)} />
          </StatGrid>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">Entrées par catégorie</CardTitle></CardHeader>
              <CardContent>
                <SimpleBarChart data={recordToBars(data.repartition_entrees)} seriesName="Montant des entrées" formatValue={formatMontant} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Sorties par catégorie</CardTitle></CardHeader>
              <CardContent>
                <SimpleBarChart data={recordToBars(data.repartition_sorties)} seriesName="Montant des sorties" formatValue={formatMontant} />
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="min-w-0 lg:col-span-2">
              <CardHeader><CardTitle className="text-base">10 dernières opérations</CardTitle></CardHeader>
              <CardContent>
                <DataTable
                  caption="10 dernières opérations"
                  columns={RECENT_COLUMNS}
                  rows={data.transactions_recentes}
                  getRowKey={(t) => t.reference}
                  empty={<EmptyState icon={Inbox} message="Aucune opération." />}
                  renderCard={(t) => (
                    <div className="rounded-[18px] bg-card shadow-soft p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium">{libelleComplet(t)}</p>
                          <p className="text-xs text-muted-foreground">{formatDate(t.date_transaction)} · {t.categorie}</p>
                        </div>
                        <p className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums">{montantSigne(t)}</p>
                      </div>
                      <div className="mt-2"><TypeBadge type={t.type} /></div>
                    </div>
                  )}
                />
              </CardContent>
            </Card>
            <div className="space-y-6">
              {canViewWave(user?.role) && <SoldeWaveCard />}
              <SyncCard />
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}
