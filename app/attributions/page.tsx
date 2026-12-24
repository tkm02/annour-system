"use client"

import { useCallback, useMemo, useState } from "react"
import { AlertTriangle, BookOpen, ClipboardList, GraduationCap, ListOrdered, Printer, RefreshCw, Scale, Users } from "lucide-react"

import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar, type ActiveFilter } from "@/components/common/filter-bar"
import { PageHeader } from "@/components/common/page-header"
import { StatCard, StatGrid, StatGridSkeleton } from "@/components/common/stat-card"
import { StatusBadge } from "@/components/common/status-badge"
import { EmptyState, errorText } from "@/components/common/states"
import EvaluationDetailDialog from "@/components/evaluations/evaluation-detail-dialog"
import ListesClassesDialog from "@/components/evaluations/listes-classes-dialog"
import { Note } from "@/components/common/note"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAuth } from "@/contexts/auth-context"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useRemoteData } from "@/hooks/use-remote-data"
import { evaluationsApi } from "@/lib/api"
import {
  BAREME_TEST_ENTREE, FILTRES_STATUT_EVALUATION, NIVEAUX_CORAN, formatNote, libelleManquantes, tableauAncien,
  tonMention, type FiltreStatutEvaluation, type LigneEvaluation,
} from "@/lib/evaluations"
import { correspondNiveauFiltre, niveauSeminaire, NIVEAUX_SEMINAIRE } from "@/lib/niveaux"
import { canWriteEvaluations } from "@/lib/roles"
import { countLabel, matchesSearch } from "@/lib/table"

const NIVEAU_OPTIONS = [
  ...NIVEAUX_SEMINAIRE.map((n) => ({ value: n.valeur, label: n.libelle })),
  { value: "none", label: "Non classé" },
]

const STATUTS: Record<Exclude<FiltreStatutEvaluation, "all">, (l: LigneEvaluation) => boolean> = {
  sans_test: (l) => l.test_entree === null,
  a_reclasser: (l) => l.a_reclasser,
  sans_sortie: (l) => l.test_entree !== null && l.test_sortie === null,
  complet: (l) => l.moyenne !== null,
}

/** Toutes les lignes de l'édition (pages de 500, borne du serveur) : filtres instantanés côté écran. */
async function chargerTout(): Promise<LigneEvaluation[]> {
  const lignes: LigneEvaluation[] = []
  for (let page = 1; ; page += 1) {
    const r = await evaluationsApi.list({ page, limit: 500 })
    lignes.push(...r.data)
    if (lignes.length >= r.total || r.data.length === 0) return lignes
  }
}

/**
 * Évaluations 8.0 (lot 7) : test d'entrée, test de Coran, conduite, test de sortie et moyenne. Le niveau est attribué
 * par le serveur à l'enregistrement du test d'entrée (barème du 2026-12-24, âge, équilibre A/B) ; les tests se font
 * surtout sur la PWA, ce tableau sert au suivi et aux corrections motivées.
 */
export default function EvaluationsPage() {
  const { user } = useAuth()
  const peutSaisir = canWriteEvaluations(user?.role)
  const [version, setVersion] = useState(0)
  const lignes = useRemoteData(chargerTout, version)
  const effectifs = useRemoteData(evaluationsApi.effectifs, version)
  const [searchTerm, setSearchTerm] = useState("")
  const query = useDebouncedValue(searchTerm)
  const [niveau, setNiveau] = useState("all")
  const [statut, setStatut] = useState<FiltreStatutEvaluation>("all")
  const [detail, setDetail] = useState<string | null>(null)
  const [listesOuvertes, setListesOuvertes] = useState(false)

  const actualiser = useCallback(() => setVersion((v) => v + 1), [])
  const list = useMemo(() => lignes.data ?? [], [lignes.data])
  const filtrees = useMemo(() => list.filter((l) =>
    matchesSearch(query, [l.nom, l.prenom, l.matricule])
    && correspondNiveauFiltre(l.niveau, niveau)
    && (statut === "all" || STATUTS[statut](l))), [list, query, niveau, statut])
  const ligneDetail = list.find((l) => l.matricule === detail) ?? null
  // Édition passée consultée (super_admin) : ancien modèle, en lecture (onglet Notes retiré le 2026-12-18)
  const ancien = tableauAncien(list)

  const reset = () => {
    setSearchTerm("")
    setNiveau("all")
    setStatut("all")
  }
  const filtresActifs: ActiveFilter[] = [
    ...(niveau !== "all" ? [{ label: `Niveau : ${NIVEAU_OPTIONS.find((o) => o.value === niveau)?.label ?? niveau}`,
      onRemove: () => setNiveau("all") }] : []),
    ...(statut !== "all" ? [{ label: FILTRES_STATUT_EVALUATION.find((f) => f.valeur === statut)?.libelle ?? statut,
      onRemove: () => setStatut("all") }] : []),
  ]
  const filtersActive = !!query.trim() || filtresActifs.length > 0

  const fullName = (l: LigneEvaluation) => `${l.nom} ${l.prenom}`.trim()
  const niveauBadge = (l: LigneEvaluation) => {
    const n = niveauSeminaire(l.niveau)
    return n ? <StatusBadge tone="info" icon={GraduationCap}>{n.libelle}</StatusBadge>
      : <StatusBadge tone="warning">Non classé</StatusBadge>
  }
  const entree = (l: LigneEvaluation) => l.test_entree !== null
    ? <span className="font-semibold tabular-nums">{formatNote(l.test_entree)}</span>
    : l.a_reclasser ? <StatusBadge tone="warning" icon={AlertTriangle}>À reclasser</StatusBadge>
      : <span className="text-muted-foreground">—</span>
  const moyenne = (l: LigneEvaluation) => l.moyenne !== null ? (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="font-semibold tabular-nums">{formatNote(l.moyenne)}</span>
      <StatusBadge tone={tonMention(l.mention)} icon={null}>{l.mention}</StatusBadge>
    </div>
  ) : l.provisoire !== null ? (
    <span className="text-sm text-muted-foreground" title={`Manque : ${libelleManquantes(l.manquantes)}`}>
      {formatNote(l.provisoire)} (provisoire)
    </span>
  ) : <span className="text-muted-foreground">—</span>

  const columns: Column<LigneEvaluation>[] = [
    { id: "matricule", header: "Matricule", cell: (l) => <span className="font-mono text-sm">{l.matricule}</span>,
      sortValue: (l) => l.matricule, hideBelow: "lg" },
    {
      id: "nom", header: "Nom et prénom", sortValue: fullName,
      cell: (l) => (
        <div className="min-w-0">
          <p className="font-medium text-foreground">{l.nom}</p>
          <p className="text-sm text-muted-foreground">{l.prenom} • {l.age} ans</p>
        </div>
      ),
    },
    { id: "niveau", header: "Niveau", cell: niveauBadge, sortValue: (l) => l.niveau },
    { id: "entree", header: "Entrée", cell: entree, sortValue: (l) => l.test_entree, align: "right" },
    { id: "coran", header: "Coran", cell: (l) => l.coran_niveau ?? <span className="text-muted-foreground">—</span>,
      sortValue: (l) => (l.coran_niveau ? NIVEAUX_CORAN.indexOf(l.coran_niveau as never) : null), hideBelow: "lg" },
    {
      id: "conduite", header: "Conduite", sortValue: (l) => l.conduite?.note ?? null, align: "right",
      cell: (l) => l.conduite ? (
        <span className="tabular-nums" title={`${l.conduite.absences} absence(s) non justifiée(s)`}>
          {formatNote(l.conduite.note)}{l.conduite.absences > 0 && (
            <span className="ml-1 text-xs text-muted-foreground">({l.conduite.absences} abs.)</span>
          )}
        </span>
      ) : <span className="text-muted-foreground">—</span>,
    },
    { id: "sortie", header: "Sortie", cell: (l) => l.test_sortie === null ? <span className="text-muted-foreground">—</span>
      : <span className="tabular-nums">{formatNote(l.test_sortie)}</span>, sortValue: (l) => l.test_sortie, align: "right" },
    { id: "moyenne", header: "Moyenne", cell: moyenne, sortValue: (l) => l.moyenne ?? l.provisoire },
    {
      id: "action", header: <span className="sr-only">Action</span>,
      cell: (l) => (
        <Button size="sm" variant="outline" onClick={() => setDetail(l.matricule)}
          aria-label={`Détail de ${fullName(l)}`}>Détail</Button>
      ),
    },
  ]

  const evaluationAncienne = (i: number) => (l: LigneEvaluation) => l.evaluations_anciennes?.[i] ?? null
  // Ancien modèle : test d'entrée + évaluations 1 à 3, moyenne et mention de l'ancien bulletin
  const colonnesAnciennes: Column<LigneEvaluation>[] = [
    ...columns.filter((c) => ["matricule", "nom", "niveau", "entree"].includes(c.id)),
    ...[0, 1, 2].map((i): Column<LigneEvaluation> => ({
      id: `evaluation-${i + 1}`, header: `Éval. ${i + 1}`, align: "right", sortValue: evaluationAncienne(i),
      cell: (l) => <span className="tabular-nums">{formatNote(evaluationAncienne(i)(l))}</span>,
    })),
    ...columns.filter((c) => c.id === "moyenne"),
  ]

  // Carte (petits écrans) : mêmes notes que les colonnes du tableau
  const casesCarte = (l: LigneEvaluation): [string, React.ReactNode][] => ancien
    ? [["Entrée", entree(l)], ...[0, 1, 2].map((i): [string, React.ReactNode] =>
      [`Éval. ${i + 1}`, formatNote(evaluationAncienne(i)(l))])]
    : [["Entrée", entree(l)], ["Coran", l.coran_niveau ?? "—"], ["Conduite", formatNote(l.conduite?.note)],
      ["Sortie", formatNote(l.test_sortie)]]

  const e = effectifs.data
  const chargement = lignes.loading && !lignes.data

  return (
    <DashboardLayout>
      <PageHeader
        title="Évaluations et attributions"
        actions={
          <>
            <Button variant="outline" onClick={() => setListesOuvertes(true)}>
              <Printer aria-hidden="true" />
              Listes de classes
            </Button>
            <Button variant="outline" onClick={actualiser} disabled={lignes.loading}>
              <RefreshCw className={lignes.loading ? "animate-spin" : undefined} aria-hidden="true" />
              Actualiser
            </Button>
          </>
        }
      />
      <ListesClassesDialog open={listesOuvertes} onOpenChange={setListesOuvertes} />

      <div className="space-y-6">
        {!e && effectifs.loading ? <StatGridSkeleton count={4} /> : e ? (
          <StatGrid label="Indicateurs des évaluations">
            <StatCard label="Séminaristes" value={e.total} icon={Users} tone="brand"
              hint={`${e.classes} classé(s), ${e.non_classes} non classé(s)${e.pepiniere ? ` · Pépinière : ${e.pepiniere}, sans test` : ""}`} />
            <StatCard label="Tests d'entrée" value={e.tests_entree} icon={ClipboardList} tone="success"
              hint={e.a_reclasser ? `${e.a_reclasser} à reclasser (ancien barème)` : undefined}
              action={e.a_reclasser ? { label: "Voir", onClick: () => setStatut("a_reclasser") } : undefined} />
            <StatCard label="Tests de Coran" value={e.tests_coran} icon={BookOpen} tone="info"
              hint={e.coran_a_signaler ? `${e.coran_a_signaler} à signaler (Avancé Pro réussi)` : undefined} />
            <StatCard label="Moyennes complètes" value={e.moyennes} icon={GraduationCap} tone="success"
              hint={`${e.tests_sortie} test(s) de sortie`} />
          </StatGrid>
        ) : null}

        {ancien && (
          <Note title="Édition passée, en lecture seule.">
            Notes de l&apos;ancien modèle : test d&apos;entrée et évaluations 1 à 3 ; moyenne et mention de leur bulletin.
          </Note>
        )}
        {e && !ancien && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="gap-3 py-4">
              <CardHeader className="px-4">
                <CardTitle>
                  <span className="flex items-center gap-2 text-base">
                    <Scale className="h-4 w-4 text-muted-foreground" aria-hidden="true" />Effectifs par niveau
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4">
                <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                  {NIVEAUX_SEMINAIRE.map((n) => (
                    <div key={n.valeur} className="flex items-center justify-between gap-2 border-b border-border pb-1.5">
                      <dt className="text-muted-foreground">{n.libelle}</dt>
                      <dd className="font-semibold tabular-nums text-foreground">{e.par_niveau[n.valeur] ?? 0}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 text-xs text-muted-foreground">A/B : le groupe le moins rempli est attribué en priorité.</p>
              </CardContent>
            </Card>

            <Card className="gap-3 py-4">
              <CardHeader className="px-4">
                <CardTitle>
                  <span className="flex items-center gap-2 text-base">
                    <ListOrdered className="h-4 w-4 text-muted-foreground" aria-hidden="true" />Barème du test d&apos;entrée
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4">
                <dl className="space-y-2 text-sm">
                  {BAREME_TEST_ENTREE.map((b) => (
                    <div key={b.de} className="flex items-center justify-between gap-2 border-b border-border pb-1.5">
                      <dt className="font-mono tabular-nums text-muted-foreground">{formatNote(b.de)} – {formatNote(b.a)}</dt>
                      <dd className="text-right font-medium text-foreground">{b.niveau}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 text-xs text-muted-foreground">
                  Réponse incomplète : 0,5 point. Moyenne = (entrée + conduite + 2 × sortie) ÷ 4. Conduite : 17, −2 par
                  absence non justifiée.
                </p>
              </CardContent>
            </Card>

            <Card className="gap-3 py-4">
              <CardHeader className="px-4">
                <CardTitle>
                  <span className="flex items-center gap-2 text-base">
                    <BookOpen className="h-4 w-4 text-muted-foreground" aria-hidden="true" />Orientation Coran
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4">
                <dl className="space-y-2 text-sm">
                  {NIVEAUX_CORAN.map((n) => (
                    <div key={n} className="flex items-center justify-between gap-2 border-b border-border pb-1.5">
                      <dt className="text-muted-foreground">{n}</dt>
                      <dd className="font-semibold tabular-nums text-foreground">{e.par_coran[n] ?? 0}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          </div>
        )}

        <div>
          <FilterBar
            search={searchTerm}
            onSearchChange={setSearchTerm}
            searchLabel="Rechercher un séminariste"
            searchPlaceholder="Nom, prénom ou matricule…"
            filters={
              <>
                <Select value={niveau} onValueChange={setNiveau}>
                  <SelectTrigger className="w-full bg-card sm:w-[190px]" aria-label="Filtrer par niveau">
                    <SelectValue placeholder="Niveau" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tous les niveaux</SelectItem>
                    {NIVEAU_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                  </SelectContent>
                </Select>
                {!ancien && <Select value={statut} onValueChange={(v) => setStatut(v as FiltreStatutEvaluation)}>
                  <SelectTrigger className="w-full bg-card sm:w-[230px]" aria-label="Filtrer par statut">
                    <SelectValue placeholder="Statut" />
                  </SelectTrigger>
                  <SelectContent>
                    {FILTRES_STATUT_EVALUATION.map((f) => <SelectItem key={f.valeur} value={f.valeur}>{f.libelle}</SelectItem>)}
                  </SelectContent>
                </Select>}
              </>
            }
            activeFilters={filtresActifs}
            onReset={reset}
            count={lignes.data ? countLabel(filtrees.length, list.length, "séminariste", "séminaristes") : undefined}
          />

          <DataTable
            caption="Évaluations des séminaristes"
            columns={ancien ? colonnesAnciennes : columns}
            rows={filtrees}
            getRowKey={(l) => l.matricule}
            loading={chargement}
            error={lignes.error ? errorText(lignes.error, "Chargement impossible") : null}
            onRetry={actualiser}
            pageSize={50}
            empty={filtersActive && list.length > 0 ? (
              <EmptyState icon={GraduationCap} title="Aucun résultat" message="Aucun séminariste ne correspond à ces filtres."
                action={<Button variant="outline" onClick={reset}>Réinitialiser les filtres</Button>} />
            ) : (
              <EmptyState icon={GraduationCap} title="Aucun séminariste"
                message="Les séminaristes inscrits apparaîtront ici dès leur inscription." />
            )}
            renderCard={(l) => (
              <div className="space-y-3 rounded-[18px] bg-card shadow-soft p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">{fullName(l)}</p>
                    <p className="text-sm text-muted-foreground"><span className="font-mono">{l.matricule}</span> • {l.age} ans</p>
                  </div>
                  {niveauBadge(l)}
                </div>
                <dl className="grid grid-cols-2 gap-2 text-center text-sm min-[480px]:grid-cols-4">
                  {casesCarte(l).map(([t, v]) => (
                    <div key={t} className="rounded-md bg-muted/60 p-1.5">
                      <dt className="text-xs text-muted-foreground">{t}</dt><dd className="font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="flex items-center justify-between gap-2">
                  {moyenne(l)}
                  {!ancien && <Button size="sm" variant="outline" onClick={() => setDetail(l.matricule)}>Détail</Button>}
                </div>
              </div>
            )}
          />
        </div>
      </div>

      <EvaluationDetailDialog ligne={ligneDetail} peutSaisir={peutSaisir} onClose={() => setDetail(null)}
        onSaved={actualiser} />
    </DashboardLayout>
  )
}
