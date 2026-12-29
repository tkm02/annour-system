"use client";

// Bulletins (refonte du 2026-12-17 : guide des écrans métier § 13.5) : liste à gauche (onglets Tous / Complets /
// Incomplets, notes saisies), panneau collant à droite (aperçu « 1 sur N », génération des seuls bulletins complets).
// Les calculs (moyenne, mention, rang) restent faits par l'API.
import { ChevronLeft, ChevronRight, FileText, Printer, RefreshCw, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { DataTable, type Column } from "@/components/common/data-table";
import { FilterBar, FilterSelect } from "@/components/common/filter-bar";
import { Note } from "@/components/common/note";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, errorText } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { StatusTabs } from "@/components/common/status-tabs";
import { Cell2, Tag } from "@/components/common/table-cells";
import { ApercuBulletin } from "@/components/documents/apercu-bulletin";
import { GeneratePanel, niveauxOf, PreviewPanel } from "@/components/documents/document-panels";
import DashboardLayout from "@/components/layout/dashboard-layout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useBlocageDocuments } from "@/hooks/use-blocage-documents";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useEdition } from "@/hooks/use-edition";
import { useFiltresUrl } from "@/hooks/use-filtres-url";
import { type Bulletin, bulletinsApi, evaluationsApi, scientificApi, type Seminariste } from "@/lib/api";
import { bulletinsPDF, chargerRessourcesBulletin, type PageBulletin } from "@/lib/documents/bulletin";
import { blobEnDataUrl, chargerAvatars, chargerPhotos } from "@/lib/documents/images";
import { estPepiniere } from "@/lib/documents/donnees";
import { EDITION } from "@/lib/edition";
import {
  bulletinComplet, compterOngletsBulletin, dansOngletBulletin, libelleManquantes, notesManquantesBulletin,
  ONGLETS_BULLETIN, PARTIES_BULLETIN, type LigneEvaluation, type OngletBulletin, toutesLesEvaluations,
} from "@/lib/evaluations";
import { sansExpirees } from "@/lib/expiration-inscriptions";
import { ecrireTri, lirePage, lireTri } from "@/lib/filtres-url";
import { formatNombre, pluriel } from "@/lib/format";
import { niveauSeminaire } from "@/lib/niveaux";
import { parametresPrets } from "@/lib/parametres-edition";
import { addToSelection, applySelection, isAllSelected } from "@/lib/selection";
import { countLabel, matchesSearch } from "@/lib/table";

type SeminaristeEvalue = Seminariste & { evaluation?: LigneEvaluation };

const messageErreur = (error: unknown, repli: string) => (error instanceof Error && error.message) || repli;

// Onglet, niveau, tri et page dans l'adresse ; la recherche jamais (décision D1)
const DEFAUTS = { onglet: "tous", niveau: "tous", tri: "", page: "1" };
const AUTORISES = { onglet: ONGLETS_BULLETIN.map((o) => o.value) };
const COLONNES_TRIABLES = ["seminariste", "niveau", "bulletin"] as const;
const ID_TABLE = "table-bulletins";

const nomComplet = (s: Pick<Seminariste, "nom" | "prenom">) => `${s.nom.toUpperCase()} ${s.prenom ?? ""}`.trim();
const libelleNiveau = (niveau: string | null | undefined) => niveauSeminaire(niveau)?.libelle ?? niveau ?? null;

/** Pastilles Entrée · Conduite · Sortie : vertes si saisies ; texte équivalent pour les lecteurs d'écran. */
function NotesSaisies({ evaluation }: { evaluation?: LigneEvaluation }) {
  const manquantes = notesManquantesBulletin(evaluation);
  const aria = "Notes : " + PARTIES_BULLETIN.map((p) => `${p.libelle} ${manquantes.includes(p.cle) ? "manquante" : "saisie"}`).join(", ");
  return (
    <span className="inline-flex gap-1" role="img" aria-label={aria}>
      {PARTIES_BULLETIN.map((p) => (
        <Tag key={p.cle} tone={manquantes.includes(p.cle) ? "missing" : "done"} aria-hidden="true">{p.libelle}</Tag>
      ))}
    </span>
  );
}

const EtatBulletin = ({ evaluation }: { evaluation?: LigneEvaluation }) => bulletinComplet(evaluation)
  ? <StatusBadge tone="success">Complet</StatusBadge>
  : <StatusBadge tone="warning">Incomplet</StatusBadge>;

export default function BulletinGenerationPage() {
  const edition = useEdition(); // aperçu ; le PDF lit EDITION au moment d'imprimer
  const blocage = useBlocageDocuments("bulletins");
  const { valeurs: f, modifier, reinitialiser } = useFiltresUrl(DEFAUTS, AUTORISES);
  const onglet = f.onglet as OngletBulletin;
  const [seminaristes, setSeminaristes] = useState<SeminaristeEvalue[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const query = useDebouncedValue(searchTerm);
  const [selectedSeminaristes, setSelectedSeminaristes] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  /** Séminariste sélectionné affiché dans l'aperçu (« 1 sur N ») */
  const [indexApercu, setIndexApercu] = useState(0);
  /** Bulletin enregistré du séminariste affiché (null : pas encore généré). */
  const [apercu, setApercu] = useState<{ matricule: string; bulletin: Bulletin | null } | null>(null);
  const [versionApercu, setVersionApercu] = useState(0);
  const [generationErrors, setGenerationErrors] = useState<string[]>([]);
  const [recalculating, setRecalculating] = useState(false);

  const count = selectedSeminaristes.length;
  const index = Math.min(indexApercu, Math.max(0, count - 1));
  const courant = selectedSeminaristes[index] ?? null;

  // F-A4 : après correction de notes, recalcul des moyennes et rangs de toute l'édition
  const recalculer = async () => {
    try {
      setRecalculating(true);
      const r = await bulletinsApi.recalculer(EDITION.anneeScolaire);
      toast.success(
        `${countLabel(r.bulletins, r.bulletins, "bulletin vérifié", "bulletins vérifiés")} : ${r.moyennes_modifiees} moyenne(s) et ${r.rangs_modifies} rang(s) mis à jour`
      );
      setGenerationErrors(r.incomplets.map((m) => `${m} : notes devenues incomplètes, rang retiré`));
      setVersionApercu((v) => v + 1);
    } catch (error) {
      toast.error(messageErreur(error, "Recalcul impossible"));
    } finally {
      setRecalculating(false);
    }
  };

  const fetchSeminaristes = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [liste, evaluations] = await Promise.all([
        // Inscriptions vérifiées seulement : pas de bulletin sinon (décision du 2026-12-22 ; l'API refuse aussi, 409)
        scientificApi.getSeminaristes(1, 10000, { inscription: "verifiees" }),
        toutesLesEvaluations(evaluationsApi.list),
      ]);
      const parMatricule = new Map(evaluations.map((e) => [e.matricule, e]));
      // Pépinière : pas de bulletin (décision du 2026-12-18 ; l'API refuse aussi, 422)
      setSeminaristes(sansExpirees(liste.data as Seminariste[]).filter((s) => !estPepiniere(s))
        .map((s) => ({ ...s, evaluation: parMatricule.get(s.matricule) })));
    } catch (error) {
      setLoadError(errorText(error, "Chargement des séminaristes impossible"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSeminaristes();
  }, []);

  // Lecture seule : l'aperçu montre le bulletin déjà généré (aucune écriture à la sélection)
  useEffect(() => {
    if (!courant) return;
    let actif = true;
    bulletinsApi.list({ matricule: courant, annee_scolaire: EDITION.anneeScolaire, limit: 1 })
      .then(({ data }) => data[0] ?? null, () => null)
      .then((bulletin) => { if (actif) setApercu({ matricule: courant, bulletin }); });
    return () => { actif = false; };
  }, [courant, versionApercu]);

  const niveaux = useMemo(() => niveauxOf(seminaristes), [seminaristes]);
  // Compteurs des onglets : tiennent compte du niveau et de la recherche, pas de l'onglet
  const horsOnglet = useMemo(() => seminaristes.filter((sem) =>
    (f.niveau === "tous" || sem.niveau === f.niveau) &&
    matchesSearch(query, [sem.nom, sem.prenom, sem.matricule])
  ), [seminaristes, query, f.niveau]);
  const compteurs = useMemo(() => compterOngletsBulletin(horsOnglet.map((s) => s.evaluation)), [horsOnglet]);
  const filtres = useMemo(() => horsOnglet.filter((s) => dansOngletBulletin(onglet, s.evaluation)), [horsOnglet, onglet]);
  const clesFiltrees = filtres.map((s) => s.matricule);

  const parMatricule = useMemo(() => new Map(seminaristes.map((s) => [s.matricule, s])), [seminaristes]);
  const choisis = selectedSeminaristes.flatMap((m) => parMatricule.get(m) ?? []);
  const complets = choisis.filter((s) => bulletinComplet(s.evaluation));
  const exclus = choisis.length - complets.length;
  const aGenerer = blocage ? 0 : complets.length;

  // Bulletins incomplets exclus d'office (guide § 13.5) ; le serveur refuse aussi (422) et nomme les notes manquantes
  const generatePDF = async () => {
    if (blocage || complets.length === 0) return;
    try {
      setGenerating(true);
      await parametresPrets();
      // Lue avant tout enregistrement : sans elle, rien n'est généré (jamais de lot non signé par erreur)
      let signature: string;
      try {
        signature = await blobEnDataUrl(await scientificApi.getSignatureBulletins());
      } catch (error) {
        toast.error(`Signature non chargée, aucun bulletin généré : ${messageErreur(error, "réessayez")}`);
        return;
      }
      const echecs: string[] = [];
      const pages: PageBulletin[] = [];
      for (const identite of complets) {
        try {
          const bulletin = await scientificApi.generateBulletin({ matricule: identite.matricule, annee_scolaire: EDITION.anneeScolaire });
          pages.push({ bulletin, identite });
        } catch (error) {
          echecs.push(`${identite.nom} ${identite.prenom ?? ""} (${identite.matricule}) : ${messageErreur(error, "erreur")}`);
        }
      }
      setGenerationErrors(echecs);

      if (pages.length > 0) {
        const [ressources, avatars, { photos, illisibles }, rangs] = await Promise.all([
          chargerRessourcesBulletin(),
          chargerAvatars(),
          chargerPhotos(complets.map((s) => ({ cle: s.matricule, photoUrl: s.photo_url }))),
          // Rangs relus à la fin : chaque bulletin généré peut déplacer ceux des précédents
          bulletinsApi.list({ annee_scolaire: EDITION.anneeScolaire, limit: 1000 }).then(({ data }) => new Map(data.map((b) => [b.numero, b]))),
        ]);
        const doc = bulletinsPDF(pages.map((p) => {
          const aJour = rangs.get(p.bulletin.numero);
          return {
            ...p,
            bulletin: aJour ? { ...p.bulletin, rang: aJour.rang, effectif_classe: aJour.effectif_classe } : p.bulletin,
            photo: photos.get(p.identite.matricule) ?? null,
          };
        }), { ...ressources, avatars, signature }, EDITION);
        doc.save(`bulletins-annour-${EDITION.version}-${new Date().toISOString().split("T")[0]}.pdf`);
        toast.success(pages.length > 1 ? `${pages.length} bulletins générés` : "Bulletin généré");
        if (illisibles.length > 0) toast.warning(`Photo illisible, remplacée par l'avatar : ${illisibles.join(", ")}`);
        setVersionApercu((v) => v + 1);
      }
      if (echecs.length > 0) {
        toast.error(echecs.length > 1 ? `${echecs.length} bulletins non générés` : "1 bulletin non généré");
      }
    } catch (error) {
      toast.error(messageErreur(error, "Génération impossible"));
    } finally {
      setGenerating(false);
    }
  };

  const filteredOut = f.niveau !== "tous" || !!query.trim() || onglet !== "tous";
  const resetFilters = () => {
    setSearchTerm("");
    reinitialiser();
  };
  const changerSelection = (suivante: string[]) => setSelectedSeminaristes(suivante);
  const basculer = (matricule: string, coche: boolean) => changerSelection(coche
    ? addToSelection(selectedSeminaristes, [matricule])
    : selectedSeminaristes.filter((m) => m !== matricule));

  const affiche = courant ? parMatricule.get(courant) : undefined;
  const bulletinApercu = apercu?.matricule === courant ? apercu : null;
  const libelleGenerer = `Générer ${formatNombre(aGenerer)} ${aGenerer > 1 ? "bulletins" : "bulletin"} (PDF)`;

  const columns: Column<SeminaristeEvalue>[] = [
    {
      id: "seminariste", header: "Séminariste", sortValue: (s) => `${s.nom} ${s.prenom ?? ""}`,
      cell: (s) => <Cell2 title={nomComplet(s)} subtitle={s.matricule} mono />,
    },
    {
      id: "niveau", header: "Niveau", sortValue: (s) => libelleNiveau(s.niveau) ?? "", hideBelow: "sm",
      cell: (s) => libelleNiveau(s.niveau) ?? <span className="text-muted-foreground">Non classé</span>,
    },
    { id: "notes", header: "Notes saisies", cell: (s) => <NotesSaisies evaluation={s.evaluation} /> },
    {
      id: "bulletin", header: "Bulletin", sortValue: (s) => (bulletinComplet(s.evaluation) ? 1 : 0),
      cell: (s) => <EtatBulletin evaluation={s.evaluation} />,
    },
  ];

  return (
    <DashboardLayout>
      <PageHeader
        title="Bulletins"
        actions={
          <Button variant="outline" onClick={recalculer} disabled={recalculating || !!blocage}>
            <RefreshCw className={recalculating ? "animate-spin" : undefined} aria-hidden="true" />
            Recalculer les bulletins
          </Button>
        }
      />

      {generationErrors.length > 0 && (
        <div role="alert" className="mb-6 space-y-2 rounded-xl bg-destructive-soft px-4 py-3 text-sm text-destructive-strong">
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold">Bulletins à compléter</p>
            <Button variant="link" size="sm" className="h-auto p-0 text-destructive-strong" onClick={() => setGenerationErrors([])}>
              Masquer
            </Button>
          </div>
          <ul className="list-disc space-y-1 pl-5">
            {generationErrors.map((e) => <li key={e} className="whitespace-pre-line">{e}</li>)}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.62fr_1fr]">
        <div className="min-w-0">
          <DataTable
            id={ID_TABLE}
            caption="Séminaristes à sélectionner pour les bulletins"
            filterBar={
              <FilterBar
                tabs={
                  <StatusTabs label="État des bulletins" controls={ID_TABLE} value={onglet}
                    onChange={(o) => modifier({ onglet: o })}
                    tabs={ONGLETS_BULLETIN.map((o) => ({ ...o, count: compteurs[o.value] }))} />
                }
                search={searchTerm}
                onSearchChange={(v) => { setSearchTerm(v); if (lirePage(f.page) !== 1) modifier({ page: "1" }); }}
                searchLabel="Rechercher un séminariste"
                searchPlaceholder="Nom, prénom ou matricule…"
                filters={
                  <FilterSelect label="Niveau" value={f.niveau} defaultValue="tous" onChange={(niveau) => modifier({ niveau })}
                    options={[{ value: "tous", label: "Tous" }, ...niveaux.map((n) => ({ value: n, label: libelleNiveau(n) ?? n }))]} />
                }
                activeFilters={f.niveau !== "tous" ? [{ label: `Niveau : ${libelleNiveau(f.niveau)}`, onRemove: () => modifier({ niveau: "tous" }) }] : []}
                onReset={resetFilters}
                count={seminaristes.length > 0 ? countLabel(filtres.length, seminaristes.length, "séminariste", "séminaristes") : undefined}
                actions={!isAllSelected(selectedSeminaristes, clesFiltrees) && clesFiltrees.length > 0 ? (
                  <Button type="button" variant="tonal" size="sm" onClick={() => changerSelection(addToSelection(selectedSeminaristes, clesFiltrees))}>
                    Tout sélectionner ({formatNombre(clesFiltrees.length)})
                  </Button>
                ) : undefined}
              />
            }
            columns={columns}
            rows={filtres}
            getRowKey={(s) => s.matricule}
            loading={loading}
            error={loadError}
            onRetry={fetchSeminaristes}
            pageSize={25}
            noun={["séminariste", "séminaristes"]}
            sort={lireTri(f.tri, COLONNES_TRIABLES)}
            onSortChange={(tri) => modifier({ tri: ecrireTri(tri) })}
            page={lirePage(f.page)}
            onPageChange={(page) => modifier({ page: String(page) })}
            selection={{
              selected: new Set(selectedSeminaristes),
              onChange: (next) => changerSelection(applySelection(selectedSeminaristes, next)),
              label: (s) => `${s.nom} ${s.prenom ?? ""}`.trim(),
            }}
            bulkActions={() => (
              <Button size="sm" onClick={generatePDF} disabled={aGenerer === 0 || generating}>
                <Printer aria-hidden="true" /> {libelleGenerer}
              </Button>
            )}
            renderCard={(s) => {
              const coche = selectedSeminaristes.includes(s.matricule);
              return (
                <label className="flex cursor-pointer items-start gap-3 rounded-[18px] bg-card p-3.5 shadow-soft has-[:focus-visible]:shadow-(--focus)">
                  <Checkbox checked={coche} onCheckedChange={(v) => basculer(s.matricule, v === true)}
                    aria-label={`Sélectionner ${s.nom} ${s.prenom ?? ""}`.trim()} className="mt-0.5" />
                  <span className="min-w-0 flex-1 space-y-2">
                    <span className="flex items-start justify-between gap-2">
                      <Cell2 title={nomComplet(s)} subtitle={s.matricule} mono nowrap={false} />
                      <EtatBulletin evaluation={s.evaluation} />
                    </span>
                    <NotesSaisies evaluation={s.evaluation} />
                  </span>
                </label>
              );
            }}
            empty={
              <EmptyState
                icon={Users}
                title={filteredOut ? "Aucun résultat" : "Aucun séminariste"}
                message={filteredOut ? "Aucun séminariste ne correspond à ces filtres." : "Aucun séminariste n'est encore inscrit."}
                action={filteredOut ? <Button variant="tonal" size="sm" onClick={resetFilters}>Tout effacer</Button> : undefined}
              />
            }
          />
        </div>

        <div className="min-w-0 space-y-6 lg:sticky lg:top-3 lg:self-start">
          {blocage && <Note tone="warn" title="Génération impossible.">{blocage}</Note>}
          <PreviewPanel
            title="Aperçu du bulletin"
            emptyIcon={FileText}
            emptyMessage="Sélectionnez un séminariste pour voir son bulletin."
            footer={count > 1 || bulletinApercu?.bulletin?.a_recalculer ? (
              <div className="space-y-3">
                {count > 1 && (
                  <div className="flex items-center justify-between gap-2">
                    <Button variant="tonal" size="icon" onClick={() => setIndexApercu(Math.max(0, index - 1))} disabled={index === 0}
                      aria-label="Séminariste précédent">
                      <ChevronLeft aria-hidden="true" />
                    </Button>
                    <p className="text-sm text-muted-foreground" aria-live="polite">
                      <b className="font-semibold text-foreground">{formatNombre(index + 1)}</b> sur {formatNombre(count)}
                      {affiche && <span className="sr-only"> : {nomComplet(affiche)}</span>}
                    </p>
                    <Button variant="tonal" size="icon" onClick={() => setIndexApercu(Math.min(count - 1, index + 1))} disabled={index >= count - 1}
                      aria-label="Séminariste suivant">
                      <ChevronRight aria-hidden="true" />
                    </Button>
                  </div>
                )}
                {bulletinApercu?.bulletin?.a_recalculer && (
                  <p className="text-sm text-warning-strong">
                    Une note a changé depuis la génération de ce bulletin : générez-le de nouveau ou recalculez les bulletins.
                  </p>
                )}
              </div>
            ) : undefined}
          >
            {affiche && bulletinApercu ? (
              bulletinApercu.bulletin ? (
                <ApercuBulletin bulletin={bulletinApercu.bulletin} identite={affiche} photoUrl={affiche.photo_url} edition={edition} />
              ) : (
                <p className="w-full rounded-xl bg-tint px-4 py-6 text-center text-sm text-muted-foreground">
                  Le bulletin de {affiche.nom} {affiche.prenom} n&apos;est pas encore généré.
                  {!bulletinComplet(affiche.evaluation) && ` Il manque : ${libelleManquantes(notesManquantesBulletin(affiche.evaluation))}.`}
                </p>
              )
            ) : null}
          </PreviewPanel>

          <GeneratePanel
            label={libelleGenerer}
            icon={Printer}
            count={aGenerer}
            generating={generating}
            onGenerate={generatePDF}
            description={count === 0 ? "Aucun séminariste sélectionné." : `${pluriel(count, "séminariste sélectionné", "séminaristes sélectionnés")}.`}
            warning={exclus > 0 ? (
              <Note tone="warn">
                {formatNombre(exclus)} {exclus > 1 ? "bulletins incomplets seront exclus." : "bulletin incomplet sera exclu."}{" "}
                <button type="button" className="font-semibold underline underline-offset-2 focus-visible:rounded-sm focus-visible:shadow-(--focus) focus-visible:outline-none"
                  onClick={() => modifier({ onglet: "incomplets" })}>
                  Voir les notes manquantes
                </button>
              </Note>
            ) : undefined}
            notes={["A5, deux bulletins par feuille A4 paysage (trait de coupe au milieu)", "Moyenne : (test d'entrée + conduite + 2 × test de sortie) / 4", "Rang parmi les séminaristes du même niveau"]}
          />
        </div>
      </div>
    </DashboardLayout>
  );
}
