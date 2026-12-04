"use client"

// Écran commun d'impression des badges et des diplômes (lot 6) : liste filtrable, sélection, regroupement,
// aperçu du PDF réel (premier élément sélectionné), génération avec progression, fiches incomplètes signalées.
import type React from "react"
import { useEffect, useMemo, useState } from "react"
import { AlertTriangle, Download, Eye, FileText, Loader2, RefreshCw, Users } from "lucide-react"
import { toast } from "sonner"

import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar } from "@/components/common/filter-bar"
import { EmptyState, errorText } from "@/components/common/states"
import { ListPanel, SelectionActions } from "@/components/documents/document-panels"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { nomFichier, trierParGroupe } from "@/lib/documents/donnees"
import type { Etape } from "@/lib/documents/generer"
import { telecharger } from "@/lib/documents/generer"
import { addToSelection, applySelection, isAllSelected } from "@/lib/selection"
import { countLabel, matchesSearch } from "@/lib/table"

/** Données minimales d'un badge ou d'un diplôme. */
export interface DonneesDocument {
  cle: string
  nom: string
  prenoms?: string
  groupe?: string
  manques: string[]
}

/** Ligne affichée : données du document, identifiant visible et valeurs des critères de filtre. */
export interface LigneDocument<D extends DonneesDocument> {
  donnees: D
  identifiant: string
  criteres: Record<string, string>
}

/** Critère de filtre et de regroupement (ex. niveau, dortoir, commission). */
export interface Critere {
  id: string
  libelle: string
  /** Option « tous », ex. « Tous les niveaux » */
  tous: string
}

export type Generateur<D> = (
  selection: D[], options: { intercalaires: boolean; etape: (e: Etape) => void },
) => Promise<{ blob: Blob | null; avertissements: string[] }>

const TOUS = "__tous__"
const AUCUN = "__aucun__"

const LIBELLES_MANQUES: Record<string, string> = {
  photo: "photo", niveau: "niveau", dortoir: "dortoir", commission: "commission",
}

export function ImpressionDocuments<D extends DonneesDocument>({
  type, titre, description, nomProfil, lignes, chargement, erreur, onRecharger, criteres, generer, blocage, notes, options,
}: {
  type: "badges" | "diplomes"
  titre: string
  description: string
  /** Fragment du nom de fichier, ex. « seminaristes » */
  nomProfil: string
  lignes: LigneDocument<D>[]
  chargement: boolean
  erreur: string | null
  onRecharger: () => void
  criteres: Critere[]
  generer: Generateur<D>
  /** Raison qui empêche toute génération (variables manquantes, archive consultée…) */
  blocage?: React.ReactNode
  notes: string[]
  /** Réglages supplémentaires (ex. signature des diplômes) */
  options?: React.ReactNode
}) {
  const [recherche, setRecherche] = useState("")
  const requete = useDebouncedValue(recherche)
  const [filtres, setFiltres] = useState<Record<string, string>>({})
  const [selection, setSelection] = useState<string[]>([])
  const [regroupement, setRegroupement] = useState(AUCUN)
  const [etape, setEtape] = useState<Etape | null>(null)
  const [apercu, setApercu] = useState<string | null>(null)
  const occupe = etape !== null
  const unite = type === "badges" ? "badge" : "diplôme"

  useEffect(() => () => { if (apercu) URL.revokeObjectURL(apercu) }, [apercu])

  const valeurs = useMemo(() => Object.fromEntries(criteres.map((c) => [
    c.id,
    [...new Set(lignes.map((l) => l.criteres[c.id]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")),
  ])), [criteres, lignes])

  const filtrees = useMemo(() => lignes.filter((l) =>
    criteres.every((c) => !filtres[c.id] || filtres[c.id] === TOUS || l.criteres[c.id] === filtres[c.id]) &&
    matchesSearch(requete, [l.donnees.nom, l.donnees.prenoms, l.identifiant]),
  ), [lignes, criteres, filtres, requete])
  const clesFiltrees = filtrees.map((l) => l.donnees.cle)
  const parCle = useMemo(() => new Map(lignes.map((l) => [l.donnees.cle, l])), [lignes])
  const choisies = selection.map((cle) => parCle.get(cle)).filter((l): l is LigneDocument<D> => !!l)
  const incompletes = choisies.filter((l) => l.donnees.manques.length > 0)

  const filtresActifs = criteres
    .filter((c) => filtres[c.id] && filtres[c.id] !== TOUS)
    .map((c) => ({ label: `${c.libelle} : ${filtres[c.id]}`, onRemove: () => setFiltres((f) => ({ ...f, [c.id]: TOUS })) }))
  const reinitialiser = () => { setRecherche(""); setFiltres({}) }

  /** Liste à imprimer : groupe = critère de regroupement, triée par groupe puis par nom. */
  const preparer = (choix: LigneDocument<D>[]): D[] =>
    trierParGroupe(choix.map((l) => ({
      ...l.donnees,
      groupe: regroupement === AUCUN ? undefined : l.criteres[regroupement] || "Sans " + (criteres.find((c) => c.id === regroupement)?.libelle.toLowerCase() ?? "groupe"),
    })))

  const groupeDuFichier = () => {
    const actifs = criteres.filter((c) => filtres[c.id] && filtres[c.id] !== TOUS).map((c) => filtres[c.id])
    return actifs.length ? actifs.join(" ") : null
  }

  async function lancer(choix: LigneDocument<D>[], mode: "telecharger" | "apercu") {
    if (blocage || choix.length === 0) return
    try {
      setEtape({ libelle: "Préparation" })
      const liste = preparer(choix)
      const { blob, avertissements } = await generer(liste, {
        intercalaires: mode === "telecharger" && type === "badges" && regroupement !== AUCUN,
        etape: setEtape,
      })
      for (const message of avertissements) toast.warning(message)
      if (!blob) return
      if (mode === "apercu") {
        setApercu(URL.createObjectURL(blob))
      } else {
        const groupe = choix.length === 1 ? `${choix[0].donnees.nom} ${choix[0].donnees.prenoms ?? ""}` : groupeDuFichier()
        telecharger(blob, nomFichier(type, nomProfil, groupe))
        toast.success(`${choix.length} ${unite}${choix.length > 1 ? "s" : ""} généré${choix.length > 1 ? "s" : ""}`)
      }
    } catch (e) {
      toast.error(errorText(e, "La génération du PDF a échoué."))
    } finally {
      setEtape(null)
    }
  }

  const colonnes: Column<LigneDocument<D>>[] = [
    {
      id: "nom", header: "Nom et prénoms", sortValue: (l) => `${l.donnees.nom} ${l.donnees.prenoms ?? ""}`,
      cell: (l) => (
        <div className="min-w-0">
          <div className="font-medium">{l.donnees.nom || "—"}</div>
          <div className="text-sm text-muted-foreground">{l.donnees.prenoms}</div>
        </div>
      ),
    },
    { id: "identifiant", header: "Identifiant", hideBelow: "md", sortValue: (l) => l.identifiant,
      cell: (l) => <span className="font-mono text-xs">{l.identifiant}</span> },
    ...criteres.map((c): Column<LigneDocument<D>> => ({
      id: c.id, header: c.libelle, hideBelow: "sm", sortValue: (l) => l.criteres[c.id] ?? "",
      cell: (l) => l.criteres[c.id] || <span className="text-muted-foreground">—</span>,
    })),
    {
      id: "manques", header: "À compléter", hideBelow: "lg",
      cell: (l) => l.donnees.manques.length
        ? <span className="text-xs text-amber-700 dark:text-amber-400">{l.donnees.manques.map((m) => LIBELLES_MANQUES[m] ?? m).join(", ")}</span>
        : <span className="text-xs text-muted-foreground">—</span>,
    },
    {
      id: "actions", header: <span className="sr-only">Actions</span>, align: "right",
      cell: (l) => (
        <Button type="button" variant="ghost" size="sm" disabled={occupe || !!blocage}
          onClick={() => lancer([l], "telecharger")} aria-label={`Télécharger le ${unite} de ${l.donnees.nom} ${l.donnees.prenoms ?? ""}`}>
          <Download aria-hidden="true" /> PDF
        </Button>
      ),
    },
  ]

  const nombre = choisies.length
  const pluriel = nombre > 1 ? "s" : ""

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="min-w-0 xl:col-span-2">
        <ListPanel title={titre} description={description}>
          <FilterBar
            search={recherche}
            onSearchChange={setRecherche}
            searchLabel={`Rechercher dans la liste : ${titre}`}
            searchPlaceholder="Nom, prénoms ou identifiant…"
            filters={criteres.map((c) => (
              <Select key={c.id} value={filtres[c.id] ?? TOUS} onValueChange={(v) => setFiltres((f) => ({ ...f, [c.id]: v }))}>
                <SelectTrigger className="w-full bg-card sm:w-52" aria-label={`Filtrer par ${c.libelle.toLowerCase()}`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={TOUS}>{c.tous}</SelectItem>
                  {valeurs[c.id].map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            ))}
            activeFilters={filtresActifs}
            onReset={reinitialiser}
            count={lignes.length > 0 ? countLabel(filtrees.length, lignes.length, "personne", "personnes") : undefined}
            actions={
              <>
                <SelectionActions
                  filteredCount={clesFiltrees.length}
                  allFilteredSelected={isAllSelected(selection, clesFiltrees)}
                  selectedCount={nombre}
                  onSelectFiltered={() => setSelection((s) => addToSelection(s, clesFiltrees))}
                  onClear={() => setSelection([])}
                />
                <Button variant="outline" size="icon" onClick={onRecharger} disabled={chargement} aria-label="Actualiser la liste">
                  <RefreshCw className={chargement ? "animate-spin" : undefined} aria-hidden="true" />
                </Button>
              </>
            }
          />
          <DataTable
            caption={`${titre} : sélection pour l'impression`}
            columns={colonnes}
            rows={filtrees}
            getRowKey={(l) => l.donnees.cle}
            loading={chargement}
            error={erreur}
            onRetry={onRecharger}
            pageSize={25}
            selection={{
              selected: new Set(selection),
              onChange: (next) => setSelection((s) => applySelection(s, next)),
              label: (l) => `${l.donnees.nom} ${l.donnees.prenoms ?? ""}`.trim(),
            }}
            empty={
              <EmptyState
                icon={Users}
                title={filtresActifs.length || requete ? "Aucun résultat" : "Liste vide"}
                message={filtresActifs.length || requete ? "Personne ne correspond à ces filtres." : "Aucune personne à afficher pour l'édition en cours."}
                action={filtresActifs.length || requete ? <Button variant="outline" onClick={reinitialiser}>Réinitialiser les filtres</Button> : undefined}
              />
            }
          />
        </ListPanel>
      </div>

      <div className="space-y-6">
        {blocage && (
          <Alert variant="destructive">
            <AlertTriangle aria-hidden="true" />
            <AlertTitle>Génération impossible</AlertTitle>
            <AlertDescription>{blocage}</AlertDescription>
          </Alert>
        )}
        <Card className="gap-4">
          <CardHeader>
            <CardTitle className="text-base">Génération</CardTitle>
            <CardDescription>
              {nombre === 0 ? "Aucune personne sélectionnée." : `${nombre} personne${pluriel} sélectionnée${pluriel}.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {criteres.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor={`regroupement-${nomProfil}-${type}`}>Regrouper par</label>
                <Select value={regroupement} onValueChange={setRegroupement}>
                  <SelectTrigger id={`regroupement-${nomProfil}-${type}`} className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={AUCUN}>Aucun regroupement (ordre alphabétique)</SelectItem>
                    {criteres.map((c) => <SelectItem key={c.id} value={c.id}>{c.libelle}</SelectItem>)}
                  </SelectContent>
                </Select>
                {type === "badges" && regroupement !== AUCUN && (
                  <p className="text-xs text-muted-foreground">Une page de séparation (suivie d&apos;une page blanche) précède chaque groupe.</p>
                )}
              </div>
            )}
            {options}
            {incompletes.length > 0 && (
              <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
                {incompletes.length} fiche{incompletes.length > 1 ? "s" : ""} sélectionnée{incompletes.length > 1 ? "s" : ""} incomplète{incompletes.length > 1 ? "s" : ""} :
                les informations absentes ne seront pas imprimées (colonne « À compléter »).
              </p>
            )}
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <Button variant="outline" onClick={() => lancer(choisies.slice(0, 1), "apercu")} disabled={nombre === 0 || occupe || !!blocage}>
                <Eye aria-hidden="true" /> Aperçu
              </Button>
              <Button onClick={() => lancer(choisies, "telecharger")} disabled={nombre === 0 || occupe || !!blocage}>
                {occupe ? <Loader2 className="animate-spin" aria-hidden="true" /> : <FileText aria-hidden="true" />}
                Télécharger {nombre > 0 ? `${nombre} ${unite}${pluriel}` : ""} (PDF)
              </Button>
            </div>
            {etape && (
              <p className="text-sm text-muted-foreground" role="status">
                {etape.libelle}{etape.total ? ` (${etape.faits ?? 0} / ${etape.total})` : "…"}
              </p>
            )}
            <ul className="list-disc space-y-1 rounded-md bg-muted px-6 py-3 text-xs text-muted-foreground">
              {notes.map((note) => <li key={note}>{note}</li>)}
            </ul>
          </CardContent>
        </Card>
        {apercu && (
          <Card className="gap-3">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">Aperçu (premier élément sélectionné)</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setApercu(null)}>Fermer</Button>
            </CardHeader>
            <CardContent>
              <iframe title={`Aperçu du ${unite}`} src={`${apercu}#toolbar=0&view=FitH`} className="h-[32rem] w-full rounded-md border border-border bg-white" />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
