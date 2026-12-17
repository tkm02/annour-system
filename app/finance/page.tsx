"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowDownRight, ArrowUpRight, ChevronRight, FileText, Gift, Info, Inbox, Plus, Receipt, Scale, ShoppingCart, Smartphone,
  Store, Wallet, type LucideIcon,
} from "lucide-react"

import { Money } from "@/components/common/money"
import { Note } from "@/components/common/note"
import { PageHeader } from "@/components/common/page-header"
import { RatioBar, StatGridSkeleton, SummaryCard } from "@/components/common/stat-card"
import { StatusBadge } from "@/components/common/status-badge"
import { EmptyState, ErrorState, ListSkeleton, LoadingState, errorText } from "@/components/common/states"
import { Tag } from "@/components/common/table-cells"
import { OperationDialog, type TypeOperation } from "@/components/finance/operation-dialog"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { useAuth } from "@/contexts/auth-context"
import { financeApi, type DashboardFinance, type SyncStatus } from "@/lib/api"
import { comparaison, ecartSoldeNegatif, entreesParSource, sortiesParCategorie, type LigneSource } from "@/lib/finance-synthese"
import { canViewWave, canWriteFinance } from "@/lib/roles"
import { formatDate, formatMontant, formatPourcentage, pluriel } from "@/lib/format"
import { cn } from "@/lib/utils"

type Recente = DashboardFinance["transactions_recentes"][number]

const ICONES_SOURCES: Record<string, LucideIcon> = {
  inscriptions: Receipt, stands: Store, dons: Gift, ventes: ShoppingCart, autres_entrees: Wallet,
}

/** Une ligne « source » : icône, nom, barre, « N opérations · P % », montant (guide § 13.2). À 0 : atténuée. */
function LigneMontant({ ligne, icon: Icon, tone, countConnu = true }: { ligne: LigneSource; icon?: LucideIcon; tone: "in" | "out"; countConnu?: boolean }) {
  return (
    <li className={cn("flex items-center gap-3 py-2.5", ligne.montant === 0 && "opacity-55")}>
      {Icon && (
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", tone === "in" ? "bg-accent text-accent-foreground" : "bg-tint text-muted-foreground")} aria-hidden="true">
          <Icon className="size-4" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className="truncate text-sm font-semibold">{ligne.libelle}</span>
          <Money value={ligne.montant} className="text-sm font-bold" />
        </div>
        <RatioBar ratio={ligne.barre} tone={tone} />
        <p className="mt-1 text-xs text-muted-foreground">
          {countConnu ? `${pluriel(ligne.count, "opération", "opérations")} · ` : ""}{formatPourcentage(ligne.part)} du total
        </p>
      </div>
    </li>
  )
}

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

export default function FinanceDashboardPage() {
  const { user } = useAuth()
  const canWrite = canWriteFinance(user?.role)
  const [data, setData] = useState<DashboardFinance | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creation, setCreation] = useState<TypeOperation | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setData(await financeApi.getDashboard())
    } catch (err) {
      setError(errorText(err, "Tableau de bord indisponible"))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const sources = data ? entreesParSource(data) : []
  const sorties = data ? sortiesParCategorie(data) : []
  const barres = data ? comparaison(data.total_entrees, data.total_sorties) : { entrees: 0, sorties: 0 }
  const ecart = data ? ecartSoldeNegatif(data.solde) : null
  const nbEntrees = sources.reduce((n, l) => n + l.count, 0)
  const recentes = data?.transactions_recentes.slice(0, 5) ?? []

  return (
    <DashboardLayout>
      <PageHeader
        title="Finances"
        description="Vue d'ensemble des entrées, des sorties et du solde de l'édition."
        actions={
          <>
            {canViewWave(user?.role) && (
              <Button asChild variant="ghost"><Link href="/finance/wave"><Smartphone aria-hidden="true" />Compte Wave</Link></Button>
            )}
            <Button asChild variant="outline"><Link href="/finance/rapports"><FileText aria-hidden="true" />Rapports</Link></Button>
            {canWrite && (
              <>
                <Button variant="white" onClick={() => setCreation("sortie")}><ArrowDownRight aria-hidden="true" />Nouvelle sortie</Button>
                <Button onClick={() => setCreation("entree")}><Plus aria-hidden="true" />Nouvelle entrée</Button>
              </>
            )}
          </>
        }
      />

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !data ? (
        <div className="space-y-[18px]">
          <StatGridSkeleton count={4} />
          <div className="rounded-[18px] bg-card p-6 shadow-soft"><ListSkeleton rows={5} /></div>
        </div>
      ) : (
        <div className="space-y-[18px]">
          {/* Une carte : entrées, sorties, solde et comparaison (guide § 7.2) */}
          <SummaryCard label="Synthèse de l'édition">
            <div>
              <p className="flex items-center gap-2 text-[13px] font-semibold text-muted-foreground">
                <ArrowUpRight className="size-4 text-success-strong" aria-hidden="true" />Total des entrées
              </p>
              <Money value={data.total_entrees} className="mt-1 block text-[26px] font-extrabold text-success-strong" />
              <p className="mt-0.5 text-xs text-muted-foreground">{pluriel(nbEntrees, "opération", "opérations")}</p>
            </div>
            <div>
              <p className="flex items-center gap-2 text-[13px] font-semibold text-muted-foreground">
                <ArrowDownRight className="size-4" aria-hidden="true" />Total des sorties
              </p>
              <Money value={data.total_sorties} className="mt-1 block text-[26px] font-extrabold text-heading" />
              <p className="mt-0.5 text-xs text-muted-foreground">{pluriel(data.sorties.count, "opération", "opérations")}</p>
            </div>
            <div>
              <p className="flex items-center gap-2 text-[13px] font-semibold text-muted-foreground">
                <Scale className="size-4" aria-hidden="true" />Solde
              </p>
              <Money value={data.solde} className={cn("mt-1 block text-[26px] font-extrabold", data.solde < 0 ? "text-destructive-strong" : "text-heading")} />
              {data.solde < 0 && <StatusBadge tone="danger" className="mt-1">Solde négatif</StatusBadge>}
            </div>
            <div className="space-y-3 bg-tint">
              <p className="text-[13px] font-semibold text-muted-foreground">Entrées et sorties</p>
              <div>
                <div className="mb-1 flex justify-between text-xs"><span>Entrées</span><Money value={data.total_entrees} unit={false} /></div>
                <RatioBar ratio={barres.entrees} thick />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs"><span>Sorties</span><Money value={data.total_sorties} unit={false} /></div>
                <RatioBar ratio={barres.sorties} tone="out" thick />
              </div>
            </div>
          </SummaryCard>

          <div className="grid grid-cols-1 gap-[18px] lg:grid-cols-[3fr_2fr]">
            <Card>
              <CardHeader><CardTitle className="text-base">Entrées par source</CardTitle></CardHeader>
              <CardContent>
                <ul aria-label="Entrées par source">
                  {sources.map((l) => <LigneMontant key={l.cle} ligne={l} icon={ICONES_SOURCES[l.cle]} tone="in" />)}
                </ul>
              </CardContent>
            </Card>
            <div className="space-y-[18px]">
              <Card>
                <CardHeader><CardTitle className="text-base">Sorties par catégorie</CardTitle></CardHeader>
                <CardContent>
                  {sorties.length === 0 ? (
                    <EmptyState icon={Inbox} title="Aucune sortie" message="Les dépenses enregistrées apparaîtront ici." />
                  ) : (
                    <ul aria-label="Sorties par catégorie">
                      {sorties.map((l) => <LigneMontant key={l.cle} ligne={l} tone="out" countConnu={l.countConnu} />)}
                    </ul>
                  )}
                </CardContent>
              </Card>
              {ecart !== null && (
                <Note tone="warn" title="Solde négatif.">
                  Les sorties dépassent les entrées de {formatMontant(ecart)}.
                </Note>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-[18px] lg:grid-cols-[3fr_2fr]">
            <Card className="min-w-0">
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle className="text-base">Dernières opérations</CardTitle>
                <div className="flex gap-3 text-sm font-semibold">
                  <Link href="/finance/entrees" className="inline-flex items-center text-primary hover:underline">Entrées<ChevronRight className="size-4" aria-hidden="true" /></Link>
                  <Link href="/finance/sorties" className="inline-flex items-center text-primary hover:underline">Sorties<ChevronRight className="size-4" aria-hidden="true" /></Link>
                </div>
              </CardHeader>
              <CardContent>
                {recentes.length === 0 ? (
                  <EmptyState icon={Inbox} title="Aucune opération" message="Les entrées et sorties de l'édition apparaîtront ici." />
                ) : (
                  <ul aria-label="5 dernières opérations">
                    {recentes.map((t: Recente) => (
                      <li key={t.reference} className="flex items-center gap-3 border-b border-shell py-2.5 last:border-0">
                        <span className="w-20 shrink-0 text-xs text-muted-foreground tabular-nums">{formatDate(t.date_transaction)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{t.libelle}{t.nom_seminariste ? ` — ${t.nom_seminariste}` : ""}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <Tag className="h-5">{t.categorie}</Tag>{t.mode_paiement}
                          </span>
                        </span>
                        <span className="sr-only">{t.type === "SORTIE" ? "Sortie" : "Entrée"}</span>
                        <Money value={t.type === "SORTIE" ? -t.montant : t.montant} signed tone="auto" className="shrink-0 text-sm font-bold" />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            <SyncCard />
          </div>
        </div>
      )}
      {creation && <OperationDialog type={creation} open onClose={() => setCreation(null)} onSaved={load} />}
    </DashboardLayout>
  )
}
