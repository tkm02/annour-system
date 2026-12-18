"use client"

// Compte Wave Business (2026-12-14, refonte du 2026-12-17 : guide des écrans métier § 13.4) : rapprochement du
// solde réel avec la comptabilité, attendu / encaissé, import du relevé, contrôles et sessions de paiement.
// Finances et super_admin (l'API refuse les autres : 403) ; remboursement : super_admin seul.
import type React from "react"
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Download, History, Loader2, Receipt, RefreshCw, Search, Store, Undo2, Wallet } from "lucide-react"

import { PeriodeField } from "@/components/common/date-fields"
import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar, FilterSelect } from "@/components/common/filter-bar"
import { Money } from "@/components/common/money"
import { Note } from "@/components/common/note"
import { PageHeader } from "@/components/common/page-header"
import Pager from "@/components/common/pager"
import { RatioBar } from "@/components/common/stat-card"
import { StatusBadge } from "@/components/common/status-badge"
import { EmptyState, ErrorState, errorText } from "@/components/common/states"
import { RefCode, RowMenu } from "@/components/common/table-cells"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/contexts/auth-context"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useFiltresUrl } from "@/hooks/use-filtres-url"
import {
  waveFinanceApi, type AttenduWave, type ComparaisonWave, type SessionWaveFinance, type SoldeWave,
} from "@/lib/api"
import { lirePage } from "@/lib/filtres-url"
import { formatDate, formatMontant, formatNombre } from "@/lib/format"
import {
  MAX_JOURS_IMPORT, MOTIF_REMBOURSEMENT_MAX, STATUTS_SESSION_FILTRES, casEcartWave, estRemboursable, estVerifiable,
  libellePayes, lignesComptaWave, operationWave, periodeParDefaut, statutSessionWave, tauxEncaissement,
  validerMotifRemboursement, validerPeriodeImport, type LigneComptaWave,
} from "@/lib/paiement-wave"
import { erreurPeriode, type Periode } from "@/lib/periode"
import { canRefundWave } from "@/lib/roles"
import { countLabel } from "@/lib/table"

const LIMIT = 20
// Statut, objet et page des sessions dans l'adresse ; la référence recherchée jamais (décision D1)
const DEFAUTS = { statut: "tous", objet: "tous", page: "1" }
const AUTORISES = { statut: ["tous", ...STATUTS_SESSION_FILTRES], objet: ["tous", "inscription", "stand"] }

type ARembourser = Pick<SessionWaveFinance, "id" | "objet" | "reference" | "montant">

/** Valeur d'une ligne de définitions (relevé, contrôles, attendu). */
function Valeur({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={className ?? "font-semibold tabular-nums text-foreground"}>{children}</dd>
    </div>
  )
}

// ===================== Rapprochement =====================

/** Solde Wave − solde comptable = écart, présenté comme une opération (guide § 13.4, bloc 2). */
function Rapprochement({ solde, erreurSolde, lecture, onActualiser, comparaison }: {
  solde: SoldeWave | null
  erreurSolde: string | null
  lecture: boolean
  onActualiser: () => void
  comparaison: ComparaisonWave | null
}) {
  // Le solde Wave de l'opération est celui qui a servi au calcul de l'écart (API /comparaison)
  const soldeWave = comparaison?.solde_wave ?? (solde ? { montant: solde.montant, consulte_at: solde.consulte_at } : null)
  const ecart = comparaison?.ecart_solde ?? null
  return (
    <section aria-labelledby="rapprochement-titre" className="rounded-[18px] bg-card shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-5">
        <h2 id="rapprochement-titre" className="text-base font-bold text-heading">Rapprochement du solde</h2>
        <Button type="button" size="sm" variant="tonal" onClick={onActualiser} disabled={lecture}>
          <RefreshCw className={lecture ? "animate-spin" : undefined} aria-hidden="true" /> Actualiser
        </Button>
      </div>
      <dl className="grid grid-cols-1 gap-px md:grid-cols-3 [&>div]:px-6 [&>div]:py-5" aria-live="polite">
        <div>
          <dt className="text-[13px] font-semibold text-muted-foreground">Solde du compte Wave Business</dt>
          <dd className="mt-1">
            {erreurSolde && !soldeWave ? (
              <span className="text-sm text-destructive-strong" role="alert">{erreurSolde}</span>
            ) : !soldeWave ? (
              <Skeleton className="h-8 w-40" />
            ) : (
              <>
                <Money value={soldeWave.montant} className="text-[26px] font-extrabold tracking-[-0.02em] text-heading" />
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Lu le {formatDate(soldeWave.consulte_at, true)}
                  {solde?.source === "cache" ? " (lecture récente réutilisée)" : ""}
                </span>
              </>
            )}
          </dd>
        </div>
        <div className="md:bg-tint/60">
          <dt className="text-[13px] font-semibold text-muted-foreground">− Solde comptable (Finances)</dt>
          <dd className="mt-1">
            {!comparaison ? <Skeleton className="h-8 w-40" /> : (
              <>
                <Money value={comparaison.solde_comptable} className="text-[26px] font-extrabold tracking-[-0.02em] text-heading" />
                <span className="mt-0.5 block text-xs text-muted-foreground">Entrées − sorties de l&apos;édition</span>
              </>
            )}
          </dd>
        </div>
        <div className={ecart === null ? "md:bg-tint" : ecart === 0 ? "bg-success-soft" : "bg-warning-soft"}>
          <dt className={ecart === null ? "text-[13px] font-semibold text-muted-foreground"
            : ecart === 0 ? "text-[13px] font-semibold text-success-strong" : "text-[13px] font-semibold text-warning-strong"}>
            = Écart à expliquer
          </dt>
          <dd className="mt-1">
            {!comparaison ? <Skeleton className="h-8 w-40" /> : ecart === null ? (
              <span className="text-sm text-muted-foreground">Solde Wave pas encore lu</span>
            ) : ecart === 0 ? (
              <span className="text-[26px] font-extrabold tracking-[-0.02em] text-success-strong">Aucun écart</span>
            ) : (
              <Money value={ecart} signed className="text-[26px] font-extrabold tracking-[-0.02em] text-warning-strong" />
            )}
          </dd>
        </div>
      </dl>
      <div className="px-6 pb-5">
        <Note title="Lecture de l'écart.">
          Positif : plus d&apos;argent chez Wave qu&apos;en comptabilité (ex. dépôt non saisi). Négatif : l&apos;inverse
          (ex. sortie Wave ou frais non saisis). Les montants Finances sont bruts, frais Wave compris.
        </Note>
      </div>
    </section>
  )
}

// ===================== Attendu / encaissé =====================

function AttenduCard({ titre, icone: Icone, donnees }: { titre: string; icone: typeof Receipt; donnees: AttenduWave }) {
  const payes = donnees.payees ?? donnees.payes ?? 0
  // Pourcentage en montant (guide § 13.4) ; le nombre de paiements est écrit à part
  const taux = tauxEncaissement(donnees.encaisse, donnees.attendu)
  return (
    <section aria-label={`${titre} : attendu et encaissé`} className="space-y-4 rounded-[18px] bg-card px-6 py-5 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground" aria-hidden="true">
            <Icone className="size-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-heading">{titre}</h3>
            <p className="text-xs text-muted-foreground">{libellePayes(payes, donnees.nombre)}</p>
          </div>
        </div>
        <p className="shrink-0 text-[28px] leading-none font-extrabold tracking-[-0.02em] tabular-nums text-heading">
          {taux}<small className="ml-0.5 text-base font-bold">%</small>
        </p>
      </div>
      <RatioBar ratio={taux / 100} thick label={`${taux} % du montant attendu encaissé`} />
      <dl className="grid grid-cols-3 gap-3 text-sm">
        <Valeur label="Attendu"><Money value={donnees.attendu} /></Valeur>
        <Valeur label="Encaissé" className="font-semibold tabular-nums text-success-strong"><Money value={donnees.encaisse} /></Valeur>
        <Valeur label="Reste à encaisser"><Money value={donnees.reste} /></Valeur>
      </dl>
    </section>
  )
}

// ===================== Relevé : import, synthèse, contrôles =====================

function ImportReleve({ periode, onPeriode, enCours, erreur, onImporter }: {
  periode: Periode
  onPeriode: (p: Periode) => void
  enCours: boolean
  erreur: string | null
  onImporter: () => void
}) {
  const invalide = erreurPeriode(periode, MAX_JOURS_IMPORT) !== null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Importer le relevé</CardTitle>
        <CardDescription>{MAX_JOURS_IMPORT} jours au plus par import. Réimporter une période est sans risque.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => { e.preventDefault(); onImporter() }} noValidate className="space-y-3">
          <PeriodeField label="Période du relevé" maxJours={MAX_JOURS_IMPORT} value={periode} onChange={onPeriode} className="w-full" />
          <Button type="submit" className="w-full" disabled={enCours || invalide} aria-busy={enCours || undefined}>
            {enCours ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
            Importer le relevé
          </Button>
          {erreur && <p className="text-sm text-destructive-strong" role="alert">{erreur}</p>}
        </form>
      </CardContent>
    </Card>
  )
}

function ReleveImporte({ releve, enCours, onImporterDefaut }: {
  releve: ComparaisonWave["releve"]
  enCours: boolean
  onImporterDefaut: () => void
}) {
  if (releve.operations === 0) {
    return (
      <Card>
        <CardHeader><CardTitle className="text-base">Relevé importé</CardTitle></CardHeader>
        <CardContent>
          <EmptyState icon={Download} title="Aucun relevé importé"
            message="Sans relevé, les contrôles et le rapprochement des sessions sont impossibles."
            action={<Button variant="tonal" size="sm" onClick={onImporterDefaut} disabled={enCours}>Importer les 7 derniers jours</Button>} />
        </CardContent>
      </Card>
    )
  }
  const types = Object.entries(releve.par_type)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Relevé importé</CardTitle>
        <CardDescription>
          Du {formatDate(releve.premier_jour)} au {formatDate(releve.dernier_jour)} · {formatNombre(releve.operations)}{" "}
          {releve.operations > 1 ? "opérations" : "opération"} sur {releve.jours_importes} {releve.jours_importes > 1 ? "jours" : "jour"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <Valeur label="Entrées brutes"><Money value={releve.entrees_brutes} /></Valeur>
          <Valeur label="Frais"><Money value={releve.frais} /></Valeur>
          <Valeur label="Entrées nettes"><Money value={releve.entrees_nettes} /></Valeur>
          <Valeur label="Sorties"><Money value={releve.sorties} /></Valeur>
          <Valeur label="Variation"><Money value={releve.variation} signed tone="auto" /></Valeur>
          <Valeur label="Dernier solde du relevé">
            {releve.dernier_solde_releve === null ? "—" : <Money value={releve.dernier_solde_releve} />}
          </Valeur>
        </dl>
        {types.length > 0 && (
          <ul className="mt-4 space-y-1.5 rounded-xl bg-tint px-3.5 py-3 text-[13px]" aria-label="Opérations par type">
            {types.map(([type, ligne]) => (
              <li key={type} className="flex justify-between gap-3">
                <span>{operationWave(type)} <span className="text-muted-foreground">· {formatNombre(ligne.nombre)}</span></span>
                <Money value={ligne.montant} signed className="font-semibold" />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function Controles({ donnees }: { donnees: ComparaisonWave }) {
  const { releve, controle_recus: recus } = donnees
  const sansReleve = releve.operations === 0
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Contrôles</CardTitle>
        {sansReleve && <CardDescription>Disponibles après l&apos;import du relevé.</CardDescription>}
      </CardHeader>
      <CardContent>
        <dl className="space-y-3 text-sm">
          <Valeur label="Relevé Wave − Finances (mode Wave)">
            {sansReleve ? "—" : <Money value={donnees.ecart_releve_compta} signed />}
          </Valeur>
          <Valeur label="Frais Wave de la période">{sansReleve ? "—" : <Money value={releve.frais} />}</Valeur>
          <Valeur label="Anciens paiements par reçu retrouvés au relevé">
            {recus.total === 0 ? "Aucun paiement par reçu" : !recus.fiable ? "—" : `${formatNombre(recus.trouves)} / ${formatNombre(recus.total)}`}
          </Valeur>
        </dl>
        {recus.fiable && recus.introuvables.length > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">
            Introuvables : <span className="font-mono">{recus.introuvables.join(", ")}</span>
          </p>
        )}
      </CardContent>
    </Card>
  )
}

// ===================== Comptabilité Finances en mode Wave =====================

function ComptaWave({ compta }: { compta: ComparaisonWave["comptabilite_wave"] }) {
  const lignes = lignesComptaWave(compta)
  const avecNombre = lignes.some((l) => l.operations !== null)
  const colonnes: Column<LigneComptaWave>[] = [
    { id: "categorie", header: "Catégorie", cell: (l) => <span className="font-semibold text-foreground">{l.categorie}</span> },
    ...(avecNombre ? [{ id: "operations", header: "Opérations", align: "right" as const, cell: (l: LigneComptaWave) => l.operations === null ? "—" : formatNombre(l.operations) }] : []),
    { id: "entrees", header: "Entrées", align: "right", cell: (l) => l.entrees ? <Money value={l.entrees} /> : <span className="text-muted-foreground">—</span> },
    { id: "sorties", header: "Sorties", align: "right", cell: (l) => l.sorties ? <Money value={-l.sorties} signed /> : <span className="text-muted-foreground">—</span> },
  ]
  return (
    <DataTable
      caption="Comptabilité Finances en mode Wave, par catégorie"
      toolbar={
        <div className="flex flex-wrap items-baseline justify-between gap-3 px-1 pt-1">
          <div>
            <h2 className="text-base font-bold text-heading">Comptabilité Finances en mode Wave</h2>
            <p className="text-xs text-muted-foreground">Entrées et sorties enregistrées avec le mode de paiement « Wave ».</p>
          </div>
          <p className="text-sm text-muted-foreground">
            Total : <Money value={compta.entrees - compta.sorties} signed tone="auto" className="text-base font-bold" />
          </p>
        </div>
      }
      columns={colonnes}
      rows={lignes}
      getRowKey={(l) => l.categorie}
      renderCard={(l) => (
        <div className="flex items-start justify-between gap-3 rounded-xl bg-tint px-3.5 py-3 text-sm">
          <div className="min-w-0">
            <p className="font-semibold text-foreground">{l.categorie}</p>
            {l.operations !== null && <p className="text-xs text-muted-foreground">{formatNombre(l.operations)} {l.operations > 1 ? "opérations" : "opération"}</p>}
          </div>
          <div className="shrink-0 text-right">
            {l.entrees > 0 && <Money value={l.entrees} className="block font-semibold" />}
            {l.sorties > 0 && <Money value={-l.sorties} signed className="block font-semibold" />}
          </div>
        </div>
      )}
      empty={<EmptyState icon={Wallet} title="Aucune opération" message="Aucune entrée ni sortie en mode Wave pour cette édition." />}
    />
  )
}

// ===================== Écarts sessions ↔ relevé, stands à rembourser =====================

function EcartsSessions({ donnees }: { donnees: ComparaisonWave }) {
  const { rapprochement } = donnees
  const sansReleve = donnees.releve.operations === 0
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Sessions de paiement ↔ relevé</CardTitle>
        <CardDescription>
          {formatNombre(rapprochement.rapproches)} rapprochée(s) sur {formatNombre(rapprochement.sessions)} session(s)
          {" · "}{formatNombre(rapprochement.ecarts.length)} écart(s)
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rapprochement.ecarts.length === 0 ? (
          // Contrôle non fait : jamais présenté comme un contrôle réussi
          sansReleve
            ? <Note>Rapprochement impossible : importez d&apos;abord le relevé Wave.</Note>
            : <Note tone="ok">Aucun écart entre les sessions et le relevé.</Note>
        ) : (
          <ul className="space-y-2">
            {rapprochement.ecarts.map((e, index) => (
              <li key={`${e.session_id}-${index}`} className="space-y-1 rounded-xl bg-tint px-3.5 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone="warning">{casEcartWave(e.cas).label}</StatusBadge>
                  {e.reference && <span className="text-xs">{e.objet} <span className="font-mono">{e.reference}</span></span>}
                  <span className="text-xs text-muted-foreground">{formatDate(e.date, true)}</span>
                </div>
                <p className="tabular-nums">
                  En base : {e.montant_base === null ? "—" : formatMontant(e.montant_base)} · chez Wave :{" "}
                  {e.montant_wave === null ? "—" : formatMontant(e.montant_wave)}
                  {e.transaction_id && <> · <span className="font-mono text-xs">{e.transaction_id}</span></>}
                </p>
                <p className="text-xs text-muted-foreground">{casEcartWave(e.cas).action}</p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function StandsARembourser({ stands, peutRembourser, onRembourser }: {
  stands: NonNullable<ComparaisonWave["stands_a_rembourser"]>
  peutRembourser: boolean
  onRembourser: (paiement: ARembourser) => void
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Undo2 className="size-4 text-warning-strong" aria-hidden="true" /> Stands refusés à rembourser ({stands.length})
        </CardTitle>
        <CardDescription>Payés à l&apos;envoi puis refusés par l&apos;organisation : remboursement par le super administrateur.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {stands.map((s) => (
            <li key={s.reference} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-tint px-3.5 py-2.5 text-sm">
              <span className="flex flex-wrap items-center gap-2">
                <b className="font-semibold">{s.entreprise}</b>
                <RefCode value={s.reference} />
                <Money value={s.montant_paye ?? s.montant ?? 0} />
              </span>
              {peutRembourser && s.paiement_id ? (
                <Button size="sm" variant="tonal" aria-label={`Rembourser le paiement du stand ${s.reference}`}
                  onClick={() => onRembourser({ id: s.paiement_id as string, objet: "stand", reference: s.reference, montant: s.montant_paye ?? s.montant ?? 0 })}>
                  <Undo2 aria-hidden="true" /> Rembourser
                </Button>
              ) : (
                <span className="text-xs text-muted-foreground">
                  {s.paiement_id ? "Remboursement : super administrateur" : "Session Wave introuvable : vérifier"}
                </span>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

// ===================== Historique des soldes =====================

const jourCourt = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })
}

/** Panneau latéral : courbe (une série, sans légende) puis la liste des lectures, qui sert de vue en tableau. */
function HistoriqueSoldes({ ouvert, onOuvert, historique }: {
  ouvert: boolean
  onOuvert: (ouvert: boolean) => void
  historique: SoldeWave["historique"]
}) {
  const points = historique.map((h) => ({ date: h.consulte_at, montant: h.montant }))
  return (
    <Sheet open={ouvert} onOpenChange={onOuvert}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Historique des soldes</SheetTitle>
          <SheetDescription>{formatNombre(historique.length)} lecture(s) du solde Wave, conservées à chaque consultation.</SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-6">
          {points.length > 1 && (
            <div className="h-48 rounded-xl bg-tint p-2" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="date" tickFormatter={jourCourt} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false} axisLine={false} minTickGap={24} />
                  <YAxis width={56} tickFormatter={(v: number) => formatNombre(v)} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false} axisLine={false} />
                  <Tooltip
                    cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
                    content={({ active, payload }) => {
                      const p = active && payload?.[0]?.payload as { date: string; montant: number } | undefined
                      if (!p) return null
                      return (
                        <div className="rounded-lg bg-popover px-3 py-2 text-xs shadow-md">
                          <p className="text-muted-foreground">{formatDate(p.date, true)}</p>
                          <p className="font-semibold text-foreground">{formatMontant(p.montant)}</p>
                        </div>
                      )
                    }}
                  />
                  <Line type="monotone" dataKey="montant" stroke="var(--chart-1)" strokeWidth={2} dot={false}
                    activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          <ul className="divide-y text-sm" aria-label="Lectures du solde, de la plus récente à la plus ancienne">
            {[...historique].reverse().map((h, index) => (
              <li key={`${h.consulte_at}-${index}`} className="flex justify-between gap-3 py-2">
                <span className="text-muted-foreground">{formatDate(h.consulte_at, true)}</span>
                <Money value={h.montant} className="font-semibold" />
              </li>
            ))}
          </ul>
        </div>
      </SheetContent>
    </Sheet>
  )
}

// ===================== Sessions =====================

function RemboursementDialog({ session, onClose, onFait }: {
  session: ARembourser | null
  onClose: () => void
  onFait: () => void
}) {
  const [motif, setMotif] = useState("")
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)

  const rembourser = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!session) return
    const probleme = validerMotifRemboursement(motif)
    setErreur(probleme)
    if (probleme) return
    setEnCours(true)
    try {
      await waveFinanceApi.rembourser(session.id, motif.trim())
      toast.success("Paiement remboursé")
      onFait()
      onClose()
    } catch (err) {
      setErreur(errorText(err, "Remboursement impossible"))
    } finally {
      setEnCours(false)
    }
  }

  return (
    <Dialog open={!!session} onOpenChange={(open) => !open && !enCours && onClose()}>
      <DialogContent>
        <form onSubmit={rembourser} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Rembourser ce paiement Wave ?</DialogTitle>
            <DialogDescription>
              {session && `${session.objet === "stand" ? "Stand" : "Inscription"} ${session.reference}, ${formatMontant(session.montant)}. `}
              Wave reverse le montant au payeur. Pour un paiement confirmé, l&apos;inscription ou le stand repasse en
              « remboursé » et une sortie « Remboursement » est enregistrée. Action irréversible.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="motif-remboursement">Motif *</Label>
            <Textarea id="motif-remboursement" value={motif} maxLength={MOTIF_REMBOURSEMENT_MAX} rows={3}
              placeholder="Ex. Double paiement constaté le 14/12" onChange={(e) => setMotif(e.target.value)}
              aria-invalid={erreur ? true : undefined} aria-describedby={erreur ? "motif-remboursement-erreur" : undefined} />
            {erreur && <p id="motif-remboursement-erreur" className="text-sm text-destructive-strong" role="alert">{erreur}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={enCours}>Annuler</Button>
            <Button type="submit" variant="destructive" disabled={enCours}>
              {enCours && <Loader2 className="animate-spin" aria-hidden="true" />} Rembourser
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const objetLibelle = (objet: string) => (objet === "stand" ? "Stand" : "Inscription")

function Sessions({ peutRembourser, onChange, version }: { peutRembourser: boolean; onChange: () => void; version: number }) {
  const { valeurs: f, modifier, reinitialiser } = useFiltresUrl(DEFAUTS, AUTORISES)
  const page = lirePage(f.page)
  // Filtres appliqués tout de suite (guide § 5) : référence exacte 300 ms après la dernière frappe
  const [recherche, setRecherche] = useState("")
  const reference = useDebouncedValue(recherche.trim(), 300)
  const [lignes, setLignes] = useState<SessionWaveFinance[]>([])
  const [total, setTotal] = useState(0)
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)
  const [verification, setVerification] = useState<string | null>(null)
  const [aRembourser, setARembourser] = useState<SessionWaveFinance | null>(null)

  const charger = useCallback(async () => {
    setChargement(true)
    setErreur(null)
    try {
      const reponse = await waveFinanceApi.sessions({
        statut: f.statut === "tous" ? undefined : f.statut,
        objet: f.objet === "tous" ? undefined : f.objet,
        reference: reference || undefined,
        page,
        limit: LIMIT,
      })
      setLignes(reponse.data)
      setTotal(reponse.total)
    } catch (err) {
      setErreur(errorText(err, "Sessions de paiement indisponibles"))
    } finally {
      setChargement(false)
    }
  }, [f.statut, f.objet, reference, page])

  useEffect(() => {
    charger()
  }, [charger, version])

  const verifier = async (session: SessionWaveFinance) => {
    setVerification(session.id)
    try {
      const resultat = await waveFinanceApi.verifier(session.id)
      toast.success(`Session ${statutSessionWave(resultat.statut).label.toLowerCase()} chez Wave`)
      onChange()
    } catch (err) {
      toast.error(errorText(err, "Vérification impossible"))
    } finally {
      setVerification(null)
    }
  }

  const menu = (s: SessionWaveFinance) => (
    <RowMenu
      label={`Actions sur la session de ${s.reference}`}
      actions={[
        { label: verification === s.id ? "Vérification…" : "Vérifier chez Wave", icon: Search, onSelect: () => verifier(s),
          hidden: !estVerifiable(s.statut), disabled: verification === s.id },
        { label: "Rembourser", icon: Undo2, onSelect: () => setARembourser(s), destructive: true,
          hidden: !peutRembourser || !estRemboursable(s.statut) },
      ]}
    />
  )

  const statutCellule = (s: SessionWaveFinance) => {
    const info = statutSessionWave(s.statut)
    return (
      <>
        <StatusBadge tone={info.tone}>{info.label}</StatusBadge>
        {s.erreur && <p className="mt-1 text-xs text-muted-foreground">{s.erreur}</p>}
      </>
    )
  }

  const filtre = f.statut !== "tous" || f.objet !== "tous" || !!reference
  const effacer = () => { setRecherche(""); reinitialiser() }
  const colonnes: Column<SessionWaveFinance>[] = [
    { id: "date", header: "Créée le", cell: (s) => <span className="whitespace-nowrap">{formatDate(s.created_at, true)}</span> },
    { id: "objet", header: "Objet", cell: (s) => <span className="flex items-center gap-2">{objetLibelle(s.objet)} <RefCode value={s.reference} /></span> },
    { id: "montant", header: "Montant", align: "right", cell: (s) => <Money value={s.montant} className="font-semibold" /> },
    { id: "statut", header: "Statut", cell: statutCellule },
    { id: "transaction", header: "Transaction", hideBelow: "lg", cell: (s) => <span className="font-mono text-xs">{s.transaction_id ?? "—"}</span> },
    { id: "paye", header: "Payée le", hideBelow: "lg", cell: (s) => <span className="whitespace-nowrap">{formatDate(s.paye_at, true)}</span> },
    { id: "actions", header: <span className="sr-only">Actions</span>, align: "right", cell: menu },
  ]

  return (
    <section aria-labelledby="sessions-titre" className="space-y-3">
      <h2 id="sessions-titre" className="text-lg font-bold text-heading">Sessions de paiement</h2>
      <DataTable
        caption="Sessions de paiement Wave"
        toolbar={
          <FilterBar
            surface="carte"
            search={recherche}
            onSearchChange={(v) => { setRecherche(v); if (page !== 1) modifier({ page: "1" }) }}
            searchLabel="Référence exacte (matricule ou référence de stand)"
            searchPlaceholder="Matricule ou référence de stand"
            filters={
              <>
                <FilterSelect label="Statut" value={f.statut} defaultValue="tous" onChange={(statut) => modifier({ statut })}
                  options={[{ value: "tous", label: "Tous" }, ...STATUTS_SESSION_FILTRES.map((s) => ({ value: s, label: statutSessionWave(s).label }))]} />
                <FilterSelect label="Objet" value={f.objet} defaultValue="tous" onChange={(objet) => modifier({ objet })}
                  options={[{ value: "tous", label: "Tous" }, { value: "inscription", label: "Inscriptions" }, { value: "stand", label: "Stands" }]} />
              </>
            }
            activeFilters={[
              ...(f.statut === "tous" ? [] : [{ label: `Statut : ${statutSessionWave(f.statut).label}`, onRemove: () => modifier({ statut: "tous" }) }]),
              ...(f.objet === "tous" ? [] : [{ label: `Objet : ${f.objet === "stand" ? "Stands" : "Inscriptions"}`, onRemove: () => modifier({ objet: "tous" }) }]),
            ]}
            onReset={effacer}
            count={!chargement && !erreur ? countLabel(total, total, "session", "sessions") : undefined}
          />
        }
        columns={colonnes}
        rows={lignes}
        getRowKey={(s) => s.id}
        loading={chargement}
        error={erreur}
        onRetry={charger}
        footer={total > 0 ? <Pager page={page} limit={LIMIT} total={total} onPageChange={(n) => modifier({ page: String(n) })} disabled={chargement} noun={["session", "sessions"]} /> : null}
        empty={
          <EmptyState icon={Wallet} title={filtre ? "Aucun résultat" : "Aucune session"}
            message={filtre ? "Aucune session de paiement pour ces filtres." : "Les paiements Wave en ligne apparaîtront ici."}
            action={filtre ? <Button variant="tonal" size="sm" onClick={effacer}>Tout effacer</Button> : undefined} />
        }
        renderCard={(s) => (
          <div className="space-y-2 rounded-[18px] bg-card p-3.5 shadow-soft">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-semibold">{objetLibelle(s.objet)} <RefCode value={s.reference} /></p>
                <p className="text-xs text-muted-foreground">{formatDate(s.created_at, true)}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Money value={s.montant} className="text-sm font-semibold" />
                {menu(s)}
              </div>
            </div>
            <div>{statutCellule(s)}</div>
          </div>
        )}
      />
      {/* key : motif et erreur remis à zéro pour chaque paiement */}
      <RemboursementDialog key={aRembourser?.id ?? "aucun"} session={aRembourser} onClose={() => setARembourser(null)} onFait={onChange} />
    </section>
  )
}

// ===================== Page =====================

const versPeriode = (p: { du: string; au: string }): Periode => ({ debut: p.du, fin: p.au })

export default function WaveAccount() {
  const { user } = useAuth()
  const [solde, setSolde] = useState<SoldeWave | null>(null)
  const [erreurSolde, setErreurSolde] = useState<string | null>(null)
  const [lectureSolde, setLectureSolde] = useState(true)
  // Première lecture du solde tentée : la comparaison attend, pour calculer l'écart sur la lecture la plus récente
  const [soldeTente, setSoldeTente] = useState(false)
  const [comparaison, setComparaison] = useState<ComparaisonWave | null>(null)
  const [erreurComparaison, setErreurComparaison] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const [standARembourser, setStandARembourser] = useState<ARembourser | null>(null)
  const [historique, setHistorique] = useState(false)
  const [periode, setPeriode] = useState<Periode>(() => versPeriode(periodeParDefaut()))
  const [importEnCours, setImportEnCours] = useState(false)
  const [erreurImport, setErreurImport] = useState<string | null>(null)
  const peutRembourser = canRefundWave(user?.role)

  const lireSolde = useCallback(async (forcer = false) => {
    setLectureSolde(true)
    setErreurSolde(null)
    try {
      setSolde(await waveFinanceApi.solde(forcer))
    } catch (err) {
      setErreurSolde(errorText(err, "Solde Wave indisponible"))
    } finally {
      setLectureSolde(false)
      setSoldeTente(true)
    }
  }, [])

  const comparer = useCallback(async () => {
    setErreurComparaison(null)
    try {
      setComparaison(await waveFinanceApi.comparaison())
    } catch (err) {
      setErreurComparaison(errorText(err, "Comparaisons indisponibles"))
    }
  }, [])

  useEffect(() => {
    lireSolde()
  }, [lireSolde])

  useEffect(() => {
    if (soldeTente) comparer()
  }, [comparer, soldeTente, version])

  const rafraichir = () => setVersion((v) => v + 1)

  const importer = async (p: Periode) => {
    const probleme = validerPeriodeImport(p.debut, p.fin)
    setErreurImport(probleme)
    if (probleme) return
    setImportEnCours(true)
    try {
      const resultat = await waveFinanceApi.importerReleve(p.debut, p.fin)
      toast.success(`Relevé importé : ${resultat.nouvelles} nouvelle(s) opération(s), ${resultat.mises_a_jour} mise(s) à jour`)
      rafraichir()
    } catch (err) {
      setErreurImport(errorText(err, "Import du relevé impossible"))
    } finally {
      setImportEnCours(false)
    }
  }

  const lectures = solde?.historique.length ?? 0
  const stands = comparaison?.stands_a_rembourser ?? []

  return (
    <>
      <PageHeader
        title="Compte Wave"
        description="Solde du compte Wave Business, rapprochement avec la comptabilité et paiements en ligne."
        actions={
          <Button variant="outline" onClick={() => setHistorique(true)} disabled={lectures === 0}>
            <History aria-hidden="true" /> Historique des soldes{lectures > 0 ? ` (${formatNombre(lectures)})` : ""}
          </Button>
        }
      />
      <div className="space-y-6">
        {solde?.simulation && (
          // Guide § 13.4 : bouton « Paramètres Wave » non repris, aucun écran ne règle Wave (configuration de l'API)
          <Note tone="warn" title="Mode simulateur (testbed).">Les soldes et relevés affichés ne sont pas réels.</Note>
        )}

        <Rapprochement solde={solde} erreurSolde={erreurSolde} lecture={lectureSolde} comparaison={comparaison}
          onActualiser={async () => { await lireSolde(true); rafraichir() }} />

        {erreurComparaison ? (
          <ErrorState message={erreurComparaison} onRetry={comparer} />
        ) : !comparaison ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2" aria-busy="true">
            <Skeleton className="h-44 rounded-[18px]" />
            <Skeleton className="h-44 rounded-[18px]" />
          </div>
        ) : (
          <>
            {stands.length > 0 && <StandsARembourser stands={stands} peutRembourser={peutRembourser} onRembourser={setStandARembourser} />}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <AttenduCard titre="Inscriptions" icone={Receipt} donnees={comparaison.attendu.inscriptions} />
              <AttenduCard titre="Stands" icone={Store} donnees={comparaison.attendu.stands} />
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <ImportReleve periode={periode} onPeriode={(p) => { setPeriode(p); setErreurImport(null) }}
                enCours={importEnCours} erreur={erreurImport} onImporter={() => importer(periode)} />
              <ReleveImporte releve={comparaison.releve} enCours={importEnCours}
                onImporterDefaut={() => importer(versPeriode(periodeParDefaut()))} />
              <Controles donnees={comparaison} />
            </div>
            <ComptaWave compta={comparaison.comptabilite_wave} />
            <EcartsSessions donnees={comparaison} />
          </>
        )}

        <Sessions peutRembourser={peutRembourser} onChange={rafraichir} version={version} />
      </div>
      <HistoriqueSoldes ouvert={historique} onOuvert={setHistorique} historique={solde?.historique ?? []} />
      <RemboursementDialog key={standARembourser?.id ?? "aucun-stand"} session={standARembourser}
        onClose={() => setStandARembourser(null)} onFait={rafraichir} />
    </>
  )
}
