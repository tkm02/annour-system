"use client"

import { useCallback, useState } from "react"
import { CalendarCheck, CalendarPlus, Download, Loader2, Lock, RefreshCw, Unlock, UserCheck, UserX } from "lucide-react"
import { toast } from "sonner"

import ConfirmDialog from "@/components/common/confirm-dialog"
import { DataTable, type Column } from "@/components/common/data-table"
import Field from "@/components/common/field"
import { PageHeader } from "@/components/common/page-header"
import { StatusBadge } from "@/components/common/status-badge"
import { EmptyState, ErrorState, LoadingState, errorText } from "@/components/common/states"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAuth } from "@/contexts/auth-context"
import { useRemoteData } from "@/hooks/use-remote-data"
import { presencesApi } from "@/lib/api"
import {
  CRENEAUX, feuilleCsv, libelleCreneau, nomFichierFeuille, tauxSeance, type Creneau, type PersonneSeance, type Seance,
} from "@/lib/evaluations"
import { formatDate } from "@/lib/format"
import { niveauSeminaire, NIVEAUX_SEMINAIRE } from "@/lib/niveaux"
import { canWriteEvaluations } from "@/lib/roles"

const niveauxTexte = (niveaux: string[]) =>
  niveaux.length ? niveaux.map((n) => niveauSeminaire(n)?.libelle ?? n).join(", ") : "Tous les niveaux"

const aujourdhui = () => new Date().toISOString().slice(0, 10)

function NouvelleSeanceDialog({ open, onClose, onCreated }: {
  open: boolean
  onClose: () => void
  onCreated: (s: Seance) => void
}) {
  const [libelle, setLibelle] = useState("")
  const [date, setDate] = useState(aujourdhui)
  const [creneau, setCreneau] = useState<Creneau>("matin")
  const [niveaux, setNiveaux] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const creer = async () => {
    setBusy(true)
    try {
      const s = await presencesApi.creer({ libelle: libelle.trim(), date, creneau, niveaux })
      toast.success("Séance créée : l'appel se fait par scan sur la PWA")
      setLibelle("")
      setNiveaux([])
      onCreated(s)
    } catch (err) {
      toast.error(errorText(err, "Création impossible"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Nouvelle séance</DialogTitle>
          <DialogDescription>Les séminaristes des niveaux cochés sont attendus (aucun coché : tous).</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field id="seance-libelle" label="Intitulé">
            {(p) => <Input {...p} value={libelle} maxLength={120} onChange={(e) => setLibelle(e.target.value)}
              placeholder="Ex. Cours de fiqh" />}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="seance-date" label="Date">
              {(p) => <Input {...p} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
            </Field>
            <div className="space-y-2">
              <p className="text-sm font-medium" id="seance-creneau-libelle">Créneau</p>
              <Select value={creneau} onValueChange={(v) => setCreneau(v as Creneau)}>
                <SelectTrigger aria-labelledby="seance-creneau-libelle"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CRENEAUX.map((c) => <SelectItem key={c.valeur} value={c.valeur}>{c.libelle}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Niveaux concernés</legend>
            <div className="grid grid-cols-2 gap-2">
              {NIVEAUX_SEMINAIRE.map((n) => (
                <label key={n.valeur} className="flex items-center gap-2 rounded-md border border-border p-2 text-sm">
                  <Checkbox checked={niveaux.includes(n.valeur)} onCheckedChange={(c) =>
                    setNiveaux((v) => (c ? [...v, n.valeur] : v.filter((x) => x !== n.valeur)))} />
                  {n.libelle}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Annuler</Button>
          <Button onClick={creer} disabled={busy || libelle.trim().length < 2 || !date}>
            {busy && <Loader2 className="animate-spin" aria-hidden="true" />}Créer la séance
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function FeuilleDialog({ seanceId, peutSaisir, onClose, onChanged }: {
  seanceId: string
  peutSaisir: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const fetcher = useCallback(() => presencesApi.feuille(seanceId), [seanceId])
  const feuille = useRemoteData(fetcher)
  const [busy, setBusy] = useState(false)
  const [cloture, setCloture] = useState(false)
  const [justifier, setJustifier] = useState<PersonneSeance | null>(null)
  const [motif, setMotif] = useState("")
  const f = feuille.data

  const action = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true)
    try {
      await fn()
      toast.success(message)
      feuille.reload()
      onChanged()
    } catch (err) {
      toast.error(errorText(err, "Action impossible"))
    } finally {
      setBusy(false)
    }
  }

  const exporter = () => {
    if (!f) return
    // BOM : accents lus correctement par Excel
    const blob = new Blob(["﻿", feuilleCsv(f)], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = nomFichierFeuille(f)
    a.click()
    URL.revokeObjectURL(url)
  }

  const liste = (personnes: PersonneSeance[], type: "present" | "justifie" | "absent") => personnes.length === 0 ? (
    <p className="py-6 text-center text-sm text-muted-foreground">Personne dans cette liste.</p>
  ) : (
    <ul className="divide-y divide-border rounded-md border border-border">
      {personnes.map((p) => (
        <li key={p.matricule} className="flex flex-wrap items-center justify-between gap-2 p-2.5 text-sm">
          <div className="min-w-0">
            <p className="font-medium">{p.nom} {p.prenom}</p>
            <p className="text-xs text-muted-foreground">
              <span className="font-mono">{p.matricule}</span>
              {type === "present" && p.scanne_le ? ` • ${formatDate(p.scanne_le, true)}` : ""}
              {type === "justifie" && p.motif ? ` • ${p.motif}` : ""}
            </p>
          </div>
          {peutSaisir && type === "absent" && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => { setJustifier(p); setMotif("") }}>
              Justifier
            </Button>
          )}
          {peutSaisir && type === "justifie" && (
            <Button size="sm" variant="ghost" disabled={busy}
              onClick={() => action(() => presencesApi.retirerJustification(seanceId, p.matricule), "Justification retirée")}>
              Retirer
            </Button>
          )}
          {peutSaisir && type === "present" && f?.statut === "ouverte" && (
            <Button size="sm" variant="ghost" disabled={busy}
              onClick={() => action(() => presencesApi.annulerPresence(seanceId, p.matricule), "Présence annulée")}>
              Annuler
            </Button>
          )}
        </li>
      ))}
    </ul>
  )

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{f?.libelle ?? "Feuille de présence"}</DialogTitle>
          <DialogDescription>
            {f ? `${formatDate(f.date)} • ${libelleCreneau(f.creneau)} • ${niveauxTexte(f.niveaux)}` : "Chargement…"}
          </DialogDescription>
        </DialogHeader>

        {!f && feuille.loading ? <LoadingState /> : feuille.error && !f ? (
          <ErrorState message={errorText(feuille.error, "Feuille indisponible")} onRetry={feuille.reload} />
        ) : f ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={f.statut === "ouverte" ? "success" : "neutral"}>
                {f.statut === "ouverte" ? "Ouverte" : `Clôturée${f.cloturee_par ? ` par ${f.cloturee_par}` : ""}`}
              </StatusBadge>
              <span className="text-sm text-muted-foreground">
                {f.presents} présent(s) sur {f.attendus} • {f.justifies} justifié(s) • {f.liste_absents.length} absent(s)
              </span>
            </div>
            <Tabs defaultValue="presents">
              <TabsList className="w-full">
                <TabsTrigger value="presents">Présents ({f.liste_presents.length})</TabsTrigger>
                <TabsTrigger value="absents">Absents ({f.liste_absents.length})</TabsTrigger>
                <TabsTrigger value="justifies">Justifiés ({f.liste_justifies.length})</TabsTrigger>
              </TabsList>
              <TabsContent value="presents">{liste(f.liste_presents, "present")}</TabsContent>
              <TabsContent value="absents">{liste(f.liste_absents, "absent")}</TabsContent>
              <TabsContent value="justifies">{liste(f.liste_justifies, "justifie")}</TabsContent>
            </Tabs>
            {justifier && (
              <div className="space-y-2 rounded-md border border-border bg-muted/40 p-3">
                <Field id="justif-motif" label={`Motif de l'absence de ${justifier.prenom} ${justifier.nom}`}
                  hint="L'absence justifiée ne retire pas de point de conduite.">
                  {(p) => <Input {...p} value={motif} maxLength={300} onChange={(e) => setMotif(e.target.value)} autoFocus />}
                </Field>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setJustifier(null)} disabled={busy}>Annuler</Button>
                  <Button disabled={busy || motif.trim().length < 3} onClick={() => action(async () => {
                    await presencesApi.justifier(seanceId, justifier.matricule, motif.trim())
                    setJustifier(null)
                  }, "Absence justifiée")}>Justifier</Button>
                </div>
              </div>
            )}
          </div>
        ) : null}

        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={exporter} disabled={!f}>
            <Download aria-hidden="true" />Exporter (CSV)
          </Button>
          {peutSaisir && f && (f.statut === "ouverte" ? (
            <Button onClick={() => setCloture(true)} disabled={busy}><Lock aria-hidden="true" />Clôturer</Button>
          ) : (
            <Button variant="outline" disabled={busy}
              onClick={() => action(() => presencesApi.modifier(seanceId, { statut: "ouverte" }), "Séance rouverte")}>
              <Unlock aria-hidden="true" />Rouvrir
            </Button>
          ))}
        </DialogFooter>

        <ConfirmDialog
          open={cloture}
          tone="default"
          title="Clôturer la séance ?"
          description={`${f?.liste_absents.length ?? 0} absence(s) non justifiée(s) compteront dans la conduite (−2 points chacune). Les absences pourront encore être justifiées.`}
          confirmLabel="Clôturer"
          busy={busy}
          onCancel={() => setCloture(false)}
          onConfirm={() => action(async () => {
            await presencesApi.modifier(seanceId, { statut: "cloturee" })
            setCloture(false)
          }, "Séance clôturée")}
        />
      </DialogContent>
    </Dialog>
  )
}

/** Présences (lot 7) : séances de l'édition, feuilles de présence, justifications, clôture et export. */
export default function PresencesPage() {
  const { user } = useAuth()
  const peutSaisir = canWriteEvaluations(user?.role)
  const [version, setVersion] = useState(0)
  const seances = useRemoteData(presencesApi.seances, version)
  const [creation, setCreation] = useState(false)
  const [ouverte, setOuverte] = useState<string | null>(null)
  const actualiser = useCallback(() => setVersion((v) => v + 1), [])

  const columns: Column<Seance>[] = [
    { id: "date", header: "Date", cell: (s) => `${formatDate(s.date)} • ${libelleCreneau(s.creneau)}`,
      sortValue: (s) => s.date },
    { id: "libelle", header: "Séance", cell: (s) => <span className="font-medium">{s.libelle}</span>,
      sortValue: (s) => s.libelle },
    { id: "niveaux", header: "Niveaux", cell: (s) => niveauxTexte(s.niveaux), hideBelow: "md" },
    {
      id: "presents", header: "Présents", sortValue: (s) => tauxSeance(s),
      cell: (s) => (
        <div className="min-w-[120px] space-y-1">
          <p className="text-sm tabular-nums">{s.presents}/{s.attendus ?? "—"} • {s.justifies} just.</p>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <div className="h-full bg-primary" style={{ width: `${tauxSeance(s)}%` }} />
          </div>
        </div>
      ),
    },
    { id: "statut", header: "Statut", sortValue: (s) => s.statut,
      cell: (s) => <StatusBadge tone={s.statut === "ouverte" ? "success" : "neutral"}
        icon={s.statut === "ouverte" ? UserCheck : Lock}>{s.statut === "ouverte" ? "Ouverte" : "Clôturée"}</StatusBadge> },
    { id: "action", header: <span className="sr-only">Action</span>,
      cell: (s) => <Button size="sm" variant="outline" onClick={() => setOuverte(s.id)}>Feuille</Button> },
  ]

  return (
    <DashboardLayout>
      <PageHeader
        title="Présences"
        description="L'appel se fait par scan sur la PWA. À la clôture, chaque absence non justifiée retire 2 points de conduite."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={actualiser} disabled={seances.loading}>
              <RefreshCw className={seances.loading ? "animate-spin" : undefined} aria-hidden="true" />Actualiser
            </Button>
            {peutSaisir && (
              <Button onClick={() => setCreation(true)}><CalendarPlus aria-hidden="true" />Nouvelle séance</Button>
            )}
          </div>
        }
      />

      <DataTable
        caption="Séances de l'édition"
        columns={columns}
        rows={seances.data ?? []}
        getRowKey={(s) => s.id}
        loading={seances.loading && !seances.data}
        error={seances.error ? errorText(seances.error, "Chargement impossible") : null}
        onRetry={actualiser}
        pageSize={25}
        empty={<EmptyState icon={CalendarCheck} title="Aucune séance"
          message={peutSaisir ? "Créez une séance ici ou sur la PWA, puis faites l'appel par scan."
            : "Les séances créées par la commission scientifique apparaîtront ici."} />}
        renderCard={(s) => (
          <button type="button" onClick={() => setOuverte(s.id)}
            className="w-full space-y-2 rounded-lg border border-border bg-card p-3 text-left">
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium">{s.libelle}</p>
              <StatusBadge tone={s.statut === "ouverte" ? "success" : "neutral"} icon={null}>
                {s.statut === "ouverte" ? "Ouverte" : "Clôturée"}
              </StatusBadge>
            </div>
            <p className="text-sm text-muted-foreground">
              {formatDate(s.date)} • {libelleCreneau(s.creneau)} • {niveauxTexte(s.niveaux)}
            </p>
            <p className="flex items-center gap-1.5 text-sm">
              <UserCheck className="h-4 w-4" aria-hidden="true" />{s.presents}/{s.attendus ?? "—"}
              <UserX className="ml-2 h-4 w-4" aria-hidden="true" />{s.justifies} justifié(s)
            </p>
          </button>
        )}
      />

      <NouvelleSeanceDialog open={creation} onClose={() => setCreation(false)}
        onCreated={(s) => { setCreation(false); actualiser(); setOuverte(s.id) }} />
      {ouverte && (
        <FeuilleDialog seanceId={ouverte} peutSaisir={peutSaisir} onClose={() => setOuverte(null)} onChanged={actualiser} />
      )}
    </DashboardLayout>
  )
}
