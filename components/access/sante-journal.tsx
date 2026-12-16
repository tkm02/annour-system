"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ShieldCheck } from "lucide-react"

import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar, type ActiveFilter } from "@/components/common/filter-bar"
import Pager from "@/components/common/pager"
import { EmptyState, errorText } from "@/components/common/states"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { comptesApi, type AccesSante } from "@/lib/api"
import { LIBELLES_ACTIONS_SANTE, libelleActeurSante, libelleActionSante, libelleCibleSante } from "@/lib/journal-sante"
import { formatDate } from "@/lib/format"
import { ROLE_LABELS, type UserRole } from "@/lib/roles"

const LIMIT = 50
const TOUS = "tous"
const ROLES_FILTRE: string[] = ["admin", "sante", "super_admin", "public"]

const libelleRole = (role: string) => (role === "public" ? "Public" : ROLE_LABELS[role as UserRole] ?? role)

/** Journal des accès aux données de santé (super_admin, TAF lot 4) : qui a lu ou modifié quoi, sans contenu médical. */
export default function SanteJournal() {
  const [action, setAction] = useState(TOUS)
  const [role, setRole] = useState(TOUS)
  const [cible, setCible] = useState("")
  const [cibleAppliquee, setCibleAppliquee] = useState("")
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<AccesSante[] | null>(null)
  const [total, setTotal] = useState(0)
  const [erreur, setErreur] = useState<string | null>(null)
  const derniere = useRef(0)

  const charger = useCallback(async () => {
    const requete = ++derniere.current
    try {
      const resultat = await comptesApi.journalSante(page, LIMIT, {
        action: action === TOUS ? undefined : action,
        role: role === TOUS ? undefined : role,
        cible: cibleAppliquee.trim() || undefined,
      })
      if (requete !== derniere.current) return
      setErreur(null)
      setItems(resultat.data)
      setTotal(resultat.total)
    } catch (err) {
      if (requete === derniere.current) setErreur(errorText(err, "Journal indisponible"))
    }
  }, [page, action, role, cibleAppliquee])

  useEffect(() => { charger() }, [charger])

  const filtrer = (appliquer: () => void) => { setItems(null); appliquer(); setPage(1) }
  const filtre = action !== TOUS || role !== TOUS || cibleAppliquee !== ""
  // Matricule appliqué par Entrée ou en quittant le champ, seulement s'il a changé (sinon aucun rechargement)
  const appliquerCible = () => { if (cible !== cibleAppliquee) filtrer(() => setCibleAppliquee(cible)) }
  const reinitialiser = () => {
    if (filtre) filtrer(() => { setAction(TOUS); setRole(TOUS); setCibleAppliquee("") })
    setCible("")
  }

  const actifs: ActiveFilter[] = [
    ...(action !== TOUS ? [{ label: `Action : ${libelleActionSante(action)}`, onRemove: () => filtrer(() => setAction(TOUS)) }] : []),
    ...(role !== TOUS ? [{ label: `Rôle : ${libelleRole(role)}`, onRemove: () => filtrer(() => setRole(TOUS)) }] : []),
    ...(cibleAppliquee !== ""
      ? [{ label: `Matricule : ${cibleAppliquee}`, onRemove: () => { setCible(""); filtrer(() => setCibleAppliquee("")) } }]
      : []),
  ]

  const colonnes: Column<AccesSante>[] = [
    { id: "date", header: "Date", cell: (e) => formatDate(e.created_at, true), className: "whitespace-nowrap text-sm" },
    {
      id: "action", header: "Action", className: "text-sm",
      cell: (e) => (
        <>
          {libelleActionSante(e.action)}
          {e.champs.length > 0 && <span className="block text-xs text-muted-foreground lg:hidden">Champs : {e.champs.join(", ")}</span>}
        </>
      ),
    },
    {
      id: "fiche", header: "Fiche", className: "font-mono text-sm",
      cell: (e) => <span title={e.cible}>{libelleCibleSante(e.cible)}</span>,
    },
    {
      id: "compte", header: "Compte", className: "text-sm",
      cell: (e) => (
        <>
          <span className="font-mono">{libelleActeurSante(e)}</span>
          <span className="block text-xs text-muted-foreground">
            {libelleRole(e.role)}<span className="lg:hidden"> · IP {e.ip_address ?? "inconnue"}</span>
          </span>
        </>
      ),
    },
    { id: "champs", header: "Champs", cell: (e) => (e.champs.length ? e.champs.join(", ") : "—"), hideBelow: "lg", className: "text-xs" },
    { id: "ip", header: "Adresse IP", cell: (e) => e.ip_address ?? "—", hideBelow: "lg", className: "font-mono text-xs" },
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Journal des accès aux données de santé</CardTitle>
        <CardDescription>
          Lectures et modifications des allergies, antécédents et consultations. Le journal ne contient que les noms
          des champs, jamais leur contenu ; il est conservé 2 ans.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <FilterBar
          filters={
            <>
              <Select value={action} onValueChange={(v) => filtrer(() => setAction(v))}>
                <SelectTrigger className="w-full bg-card sm:w-56" aria-label="Filtrer par action"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={TOUS}>Toutes les actions</SelectItem>
                  {Object.entries(LIBELLES_ACTIONS_SANTE).map(([valeur, libelle]) => (
                    <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={role} onValueChange={(v) => filtrer(() => setRole(v))}>
                <SelectTrigger className="w-full bg-card sm:w-48" aria-label="Filtrer par rôle"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={TOUS}>Tous les rôles</SelectItem>
                  {ROLES_FILTRE.map((r) => <SelectItem key={r} value={r}>{libelleRole(r)}</SelectItem>)}
                </SelectContent>
              </Select>
              <form className="w-full sm:w-64" onSubmit={(e) => { e.preventDefault(); appliquerCible() }}>
                <Input
                  value={cible}
                  onChange={(e) => setCible(e.target.value)}
                  onBlur={appliquerCible}
                  placeholder="Matricule (Entrée pour filtrer)"
                  aria-label="Filtrer par matricule"
                  className="bg-card"
                  maxLength={100}
                />
              </form>
            </>
          }
          activeFilters={actifs}
          onReset={reinitialiser}
        />
        <DataTable
          caption="Journal des accès aux données de santé, du plus récent au plus ancien"
          columns={colonnes}
          rows={items ?? []}
          getRowKey={(e) => e.id}
          loading={!items && !erreur}
          error={erreur}
          onRetry={() => { setErreur(null); setItems(null); charger() }}
          empty={
            <EmptyState
              icon={ShieldCheck}
              message={filtre ? "Aucun accès ne correspond à ces filtres." : "Aucun accès enregistré."}
              action={filtre ? <Button variant="outline" onClick={reinitialiser}>Réinitialiser les filtres</Button> : undefined}
            />
          }
        />
        <Pager page={page} limit={LIMIT} total={total} onPageChange={(p) => { setItems(null); setPage(p) }} disabled={!items} />
      </CardContent>
    </Card>
  )
}
