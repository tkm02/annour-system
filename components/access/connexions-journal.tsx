"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { History } from "lucide-react"

import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar } from "@/components/common/filter-bar"
import Pager from "@/components/common/pager"
import { EmptyState, errorText } from "@/components/common/states"
import { StatusBadge } from "@/components/common/status-badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { comptesApi, type EvenementConnexion } from "@/lib/api"
import { LIBELLES_EVENEMENTS, libelleEvenement, navigateurCourt, tonEvenement } from "@/lib/comptes"
import { formatDate } from "@/lib/format"

const LIMIT = 50
const TOUS = "tous"

/** Journal des connexions et des opérations de compte (super_admin), du plus récent au plus ancien. */
export default function ConnexionsJournal() {
  const [type, setType] = useState(TOUS)
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<EvenementConnexion[] | null>(null)
  const [total, setTotal] = useState(0)
  const [erreur, setErreur] = useState<string | null>(null)
  const derniere = useRef(0)

  // Aucun état modifié avant la réponse : l'indicateur de chargement est remis par les gestionnaires (filtre, page)
  const charger = useCallback(async () => {
    const requete = ++derniere.current
    try {
      const resultat = await comptesApi.journal(page, LIMIT, { type: type === TOUS ? undefined : type })
      if (requete !== derniere.current) return
      setErreur(null)
      setItems(resultat.data)
      setTotal(resultat.total)
    } catch (err) {
      if (requete === derniere.current) setErreur(errorText(err, "Journal indisponible"))
    }
  }, [page, type])

  useEffect(() => { charger() }, [charger])

  // Valeur inchangée : aucun rechargement, donc l'indicateur de chargement n'est pas remis
  const filtrerType = (v: string) => { if (v === type) return; setItems(null); setType(v); setPage(1) }

  const compte = (e: EvenementConnexion) =>
    e.username ?? (e.user_id ? "compte supprimé" : <span className="font-sans text-muted-foreground">identifiant inconnu</span>)

  // Adresse IP et navigateur : colonnes sur grand écran, seconde ligne en dessous de 1024 px
  const origine = (e: EvenementConnexion) => `IP ${e.ip_address ?? "inconnue"} · ${navigateurCourt(e.user_agent)}`

  const colonnes: Column<EvenementConnexion>[] = [
    { id: "date", header: "Date", cell: (e) => formatDate(e.created_at, true), className: "whitespace-nowrap text-sm" },
    { id: "evenement", header: "Événement", cell: (e) => <StatusBadge tone={tonEvenement(e.type)}>{libelleEvenement(e.type)}</StatusBadge> },
    {
      id: "compte", header: "Compte", className: "font-mono text-sm",
      cell: (e) => <>{compte(e)}<span className="block font-sans text-xs text-muted-foreground lg:hidden">{origine(e)}</span></>,
    },
    { id: "ip", header: "Adresse IP", cell: (e) => e.ip_address ?? "—", hideBelow: "lg", className: "font-mono text-xs" },
    {
      id: "navigateur", header: "Navigateur", hideBelow: "lg", className: "text-sm",
      cell: (e) => <span title={e.user_agent ?? undefined}>{navigateurCourt(e.user_agent)}</span>,
    },
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Journal des connexions</CardTitle>
        <CardDescription>Connexions, échecs, activations, réinitialisations et envois de liens.</CardDescription>
      </CardHeader>
      <CardContent>
        <FilterBar
          filters={
            <Select value={type} onValueChange={filtrerType}>
              <SelectTrigger className="w-full bg-card sm:w-64" aria-label="Filtrer par type d'événement"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TOUS}>Tous les événements</SelectItem>
                {Object.entries(LIBELLES_EVENEMENTS).map(([valeur, libelle]) => (
                  <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
          activeFilters={type !== TOUS ? [{ label: `Type : ${libelleEvenement(type)}`, onRemove: () => filtrerType(TOUS) }] : []}
          onReset={() => filtrerType(TOUS)}
        />
        <DataTable
          caption="Journal des connexions, du plus récent au plus ancien"
          columns={colonnes}
          rows={items ?? []}
          getRowKey={(e) => e.id}
          loading={!items && !erreur}
          error={erreur}
          onRetry={() => { setErreur(null); setItems(null); charger() }}
          renderCard={(e) => (
            <div className="space-y-1.5 rounded-lg border border-border bg-card p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge tone={tonEvenement(e.type)}>{libelleEvenement(e.type)}</StatusBadge>
                <span className="text-xs text-muted-foreground">{formatDate(e.created_at, true)}</span>
              </div>
              <p className="break-all font-mono">{compte(e)}</p>
              <p className="break-words text-xs text-muted-foreground">{origine(e)}</p>
            </div>
          )}
          empty={
            <EmptyState
              icon={History}
              message={type === TOUS ? "Aucun événement enregistré." : "Aucun événement de ce type."}
              action={type !== TOUS ? <Button variant="outline" onClick={() => filtrerType(TOUS)}>Réinitialiser les filtres</Button> : undefined}
            />
          }
        />
        <Pager page={page} limit={LIMIT} total={total} onPageChange={(p) => { setItems(null); setPage(p) }} disabled={!items} />
      </CardContent>
    </Card>
  )
}
