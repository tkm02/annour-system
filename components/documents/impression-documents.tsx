"use client"

// Écran commun d'impression des badges et des diplômes (lot 6) : liste filtrable, sélection, regroupement,
// aperçu du PDF réel (premier élément sélectionné), génération avec progression, fiches incomplètes signalées.
import type React from "react"
import { useEffect, useMemo, useState } from "react"
import { Download, Eye, FileText, Loader2, Users } from "lucide-react"
import { toast } from "sonner"

import { DataTable, type Column } from "@/components/common/data-table"
import { FilterBar, FilterSelect } from "@/components/common/filter-bar"
import { Note } from "@/components/common/note"
import { EmptyState, errorText } from "@/components/common/states"
import { Cell2 } from "@/components/common/table-cells"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { nomFichier, trierParGroupe } from "@/lib/documents/donnees"
import type { Etape } from "@/lib/documents/generer"
import { telecharger } from "@/lib/documents/generer"
import type { DispositionBadges } from "@/lib/documents/mise-en-page"
import { formatNombre } from "@/lib/format"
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
  selection: D[], options: { intercalaires: boolean; disposition: DispositionBadges; etape: (e: Etape) => void },
) => Promise<{ blob: Blob | null; avertissements: string[] }>

const TOUS = "__tous__"
const AUCUN = "__aucun__"

/** Dispositions des badges (décisions du 2026-12-23) : côte à côte à plier par défaut, recto-verso au choix. */
const DISPOSITIONS: Record<DispositionBadges, { libelle: string; consigne: string }> = {
  "cote-a-cote": {
    libelle: "Côte à côte, à plier (2 badges par page)",
    consigne: "Imprimer en recto seul, taille réelle (100 %). Plier la feuille en deux, bord contre bord, puis découper le contour à travers les deux épaisseurs.",
  },
  "recto-verso": {
    libelle: "Recto-verso (4 badges par feuille)",
    consigne: "Imprimer en recto-verso, bord long, taille réelle (100 %) : la page verso est en miroir.",
  },
}
const DISPOSITION_PAR_DEFAUT: DispositionBadges = "cote-a-cote"

const LIBELLES_MANQUES: Record<string, string> = {
  niveau: "niveau", dortoir: "dortoir", commission: "commission",
  // B-43 : photo du formulaire public ; refusée, elle se reprend à l'accueil avec la PWA
  photo: "photo à vérifier",
}

export function ImpressionDocuments<D extends DonneesDocument>({
  type, titre, nomProfil, lignes, chargement, erreur, onRecharger, criteres, generer, blocage, notes, options,
}: {
  type: "badges" | "diplomes"
  titre: string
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
  const [disposition, setDisposition] = useState<DispositionBadges>(DISPOSITION_PAR_DEFAUT)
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
        disposition,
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
      cell: (l) => <Cell2 title={`${l.donnees.nom || "—"} ${l.donnees.prenoms ?? ""}`.trim()} subtitle={l.identifiant} mono />,
    },
    ...criteres.map((c): Column<LigneDocument<D>> => ({
      id: c.id, header: c.libelle, hideBelow: "sm", sortValue: (l) => l.criteres[c.id] ?? "",
      cell: (l) => l.criteres[c.id] || <span className="text-muted-foreground">—</span>,
    })),
    {
      id: "manques", header: "À compléter", hideBelow: "lg",
      cell: (l) => l.donnees.manques.length
        ? <span className="text-xs text-warning-strong">{l.donnees.manques.map((m) => LIBELLES_MANQUES[m] ?? m).join(", ")}</span>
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
  const filtre = filtresActifs.length > 0 || !!requete
  const libelleTelecharger = `Télécharger ${nombre > 0 ? `${formatNombre(nombre)} ${unite}${pluriel}` : ""} (PDF)`.replace("  ", " ")
  const basculer = (cle: string, coche: boolean) => setSelection((sel) => (coche ? addToSelection(sel, [cle]) : sel.filter((c) => c !== cle)))
  const tableId = `table-${type}-${nomProfil}`

  // Guide des écrans métier § 13.5 (même schéma que les bulletins) : liste à gauche, panneau collant à droite
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.62fr_1fr]">
      <section aria-labelledby={`${tableId}-titre`} className="min-w-0 space-y-3">
        <h2 id={`${tableId}-titre`} className="text-lg font-bold text-heading">{titre}</h2>
        <DataTable
          id={tableId}
          caption={`${titre} : sélection pour l'impression`}
          filterBar={
            <FilterBar
              search={recherche}
              onSearchChange={setRecherche}
              searchLabel={`Rechercher dans la liste : ${titre}`}
              searchPlaceholder="Nom, prénoms ou identifiant…"
              filters={criteres.map((c) => (
                <FilterSelect key={c.id} label={c.libelle} value={filtres[c.id] ?? TOUS} defaultValue={TOUS}
                  onChange={(v) => setFiltres((f) => ({ ...f, [c.id]: v }))}
                  options={[{ value: TOUS, label: "Tous" }, ...valeurs[c.id].map((v) => ({ value: v, label: v }))]} />
              ))}
              activeFilters={filtresActifs}
              onReset={reinitialiser}
              count={lignes.length > 0 ? countLabel(filtrees.length, lignes.length, "personne", "personnes") : undefined}
              actions={!isAllSelected(selection, clesFiltrees) && clesFiltrees.length > 0 ? (
                <Button type="button" variant="tonal" size="sm" onClick={() => setSelection((sel) => addToSelection(sel, clesFiltrees))}>
                  Tout sélectionner ({formatNombre(clesFiltrees.length)})
                </Button>
              ) : undefined}
            />
          }
          columns={colonnes}
          rows={filtrees}
          getRowKey={(l) => l.donnees.cle}
          loading={chargement}
          error={erreur}
          onRetry={onRecharger}
          pageSize={25}
          noun={["personne", "personnes"]}
          selection={{
            selected: new Set(selection),
            onChange: (next) => setSelection((sel) => applySelection(sel, next)),
            label: (l) => `${l.donnees.nom} ${l.donnees.prenoms ?? ""}`.trim(),
          }}
          bulkActions={() => (
            <Button size="sm" onClick={() => lancer(choisies, "telecharger")} disabled={nombre === 0 || occupe || !!blocage}>
              <FileText aria-hidden="true" /> {type === "badges" ? "Imprimer les badges" : "Imprimer les diplômes"}
            </Button>
          )}
          renderCard={(l) => (
            <label className="flex cursor-pointer items-start gap-3 rounded-[18px] bg-card p-3.5 shadow-soft has-[:focus-visible]:shadow-(--focus)">
              <Checkbox checked={selection.includes(l.donnees.cle)} onCheckedChange={(v) => basculer(l.donnees.cle, v === true)}
                aria-label={`Sélectionner ${l.donnees.nom} ${l.donnees.prenoms ?? ""}`.trim()} className="mt-0.5" />
              <span className="min-w-0 flex-1 space-y-1">
                <Cell2 title={`${l.donnees.nom || "—"} ${l.donnees.prenoms ?? ""}`.trim()} subtitle={l.identifiant} mono nowrap={false} />
                {criteres.some((c) => l.criteres[c.id]) && (
                  <span className="block text-xs text-muted-foreground">{criteres.map((c) => l.criteres[c.id]).filter(Boolean).join(" · ")}</span>
                )}
                {l.donnees.manques.length > 0 && (
                  <span className="block text-xs text-warning-strong">À compléter : {l.donnees.manques.map((m) => LIBELLES_MANQUES[m] ?? m).join(", ")}</span>
                )}
              </span>
            </label>
          )}
          empty={
            <EmptyState
              icon={Users}
              title={filtre ? "Aucun résultat" : "Liste vide"}
              message={filtre ? "Personne ne correspond à ces filtres." : "Aucune personne à afficher pour l'édition en cours."}
              action={filtre ? <Button variant="tonal" size="sm" onClick={reinitialiser}>Tout effacer</Button> : undefined}
            />
          }
        />
      </section>

      <div className="min-w-0 space-y-6 lg:sticky lg:top-3 lg:self-start">
        {blocage && <Note tone="warn" title="Génération impossible.">{blocage}</Note>}
        <Card className="gap-4">
          <CardHeader>
            <CardTitle className="text-base">Génération</CardTitle>
            <CardDescription>
              {nombre === 0 ? "Aucune personne sélectionnée." : `${formatNombre(nombre)} personne${pluriel} sélectionnée${pluriel}.`}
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
                  <p className="text-xs text-muted-foreground">
                    Une page de séparation{disposition === "recto-verso" ? " (suivie d’une page blanche)" : ""} précède chaque groupe.
                  </p>
                )}
              </div>
            )}
            {type === "badges" && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor={`disposition-${nomProfil}`}>Disposition</label>
                <Select value={disposition} onValueChange={(v) => setDisposition(v as DispositionBadges)}>
                  <SelectTrigger id={`disposition-${nomProfil}`} className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(DISPOSITIONS) as DispositionBadges[]).map((d) => (
                      <SelectItem key={d} value={d}>{DISPOSITIONS[d].libelle}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">{DISPOSITIONS[disposition].consigne}</p>
              </div>
            )}
            {options}
            {incompletes.length > 0 && (
              <Note tone="warn">
                {incompletes.length} fiche{incompletes.length > 1 ? "s" : ""} sélectionnée{incompletes.length > 1 ? "s" : ""} incomplète{incompletes.length > 1 ? "s" : ""} :
                les informations absentes ne seront pas imprimées (colonne « À compléter »).
              </Note>
            )}
            <div className="grid gap-2 sm:grid-cols-[auto_1fr]">
              <Button variant="tonal" onClick={() => lancer(choisies.slice(0, 1), "apercu")} disabled={nombre === 0 || occupe || !!blocage}>
                <Eye aria-hidden="true" /> Aperçu
              </Button>
              <Button onClick={() => lancer(choisies, "telecharger")} disabled={nombre === 0 || occupe || !!blocage} aria-busy={occupe || undefined}>
                {occupe ? <Loader2 className="animate-spin" aria-hidden="true" /> : <FileText aria-hidden="true" />}
                {libelleTelecharger}
              </Button>
            </div>
            {etape && (
              <p className="text-sm text-muted-foreground" role="status">
                {etape.libelle}{etape.total ? ` (${etape.faits ?? 0} / ${etape.total})` : "…"}
              </p>
            )}
            <ul className="list-disc space-y-1 rounded-xl bg-tint px-6 py-3 text-xs text-muted-foreground">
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
              <iframe title={`Aperçu du ${unite}`} src={`${apercu}#toolbar=0&view=FitH`} className="h-[32rem] w-full rounded-xl bg-white" />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
