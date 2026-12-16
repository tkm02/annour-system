"use client";

import { AlertTriangle, FileText, Printer, RefreshCw, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { DataTable, type Column } from "@/components/common/data-table";
import { FilterBar } from "@/components/common/filter-bar";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, errorText } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { ApercuBulletin } from "@/components/documents/apercu-bulletin";
import {
  GeneratePanel,
  ListPanel,
  NiveauFilter,
  niveauxOf,
  PreviewPanel,
  SelectionActions,
  seminaristeColumns,
} from "@/components/documents/document-panels";
import DashboardLayout from "@/components/layout/dashboard-layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useBlocageDocuments } from "@/hooks/use-blocage-documents";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useEdition } from "@/hooks/use-edition";
import { type Bulletin, bulletinsApi, evaluationsApi, scientificApi, type Seminariste } from "@/lib/api";
import { bulletinsPDF, chargerRessourcesBulletin, type PageBulletin } from "@/lib/documents/bulletin";
import { chargerAvatars, chargerPhotos } from "@/lib/documents/images";
import { EDITION } from "@/lib/edition";
import { type LigneEvaluation, toutesLesEvaluations } from "@/lib/evaluations";
import { sansExpirees } from "@/lib/expiration-inscriptions";
import { parametresPrets } from "@/lib/parametres-edition";
import { addToSelection, applySelection, isAllSelected } from "@/lib/selection";
import { countLabel, matchesSearch } from "@/lib/table";

type SeminaristeEvalue = Seminariste & { evaluation?: LigneEvaluation };

const messageErreur = (error: unknown, repli: string) => (error instanceof Error && error.message) || repli;

/** Notes qui manquent encore pour générer le bulletin (la conduite est toujours calculée). */
const notesManquantes = (s: SeminaristeEvalue) => {
  const manquantes = [
    s.evaluation?.test_entree == null && "test d'entrée",
    s.evaluation?.test_sortie == null && "test de sortie",
  ].filter(Boolean);
  return manquantes as string[];
};

export default function BulletinGenerationPage() {
  const edition = useEdition(); // aperçu ; le PDF lit EDITION au moment d'imprimer
  const blocage = useBlocageDocuments("bulletins");
  const [seminaristes, setSeminaristes] = useState<SeminaristeEvalue[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const query = useDebouncedValue(searchTerm);
  const [selectedNiveau, setSelectedNiveau] = useState("tous");
  const [selectedSeminaristes, setSelectedSeminaristes] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  /** Bulletin enregistré du premier séminariste coché (null : pas encore généré). */
  const [apercu, setApercu] = useState<{ matricule: string; bulletin: Bulletin | null } | null>(null);
  const [versionApercu, setVersionApercu] = useState(0);
  const [generationErrors, setGenerationErrors] = useState<string[]>([]);
  const [recalculating, setRecalculating] = useState(false);

  const premier = selectedSeminaristes[0] ?? null;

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
        scientificApi.getSeminaristes(1, 10000),
        toutesLesEvaluations(evaluationsApi.list),
      ]);
      const parMatricule = new Map(evaluations.map((e) => [e.matricule, e]));
      setSeminaristes(sansExpirees(liste.data as Seminariste[]).map((s) => ({ ...s, evaluation: parMatricule.get(s.matricule) })));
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
    if (!premier) return;
    let actif = true;
    bulletinsApi.list({ matricule: premier, annee_scolaire: EDITION.anneeScolaire, limit: 1 })
      .then(({ data }) => data[0] ?? null, () => null)
      .then((bulletin) => { if (actif) setApercu({ matricule: premier, bulletin }); });
    return () => { actif = false; };
  }, [premier, versionApercu]);

  const niveaux = useMemo(() => niveauxOf(seminaristes), [seminaristes]);
  const filteredSeminaristes = useMemo(() => seminaristes.filter((sem) =>
    (selectedNiveau === "tous" || sem.niveau === selectedNiveau) &&
    matchesSearch(query, [sem.nom, sem.prenom, sem.matricule])
  ), [seminaristes, query, selectedNiveau]);
  const filteredKeys = filteredSeminaristes.map((s) => s.matricule);

  const generatePDF = async () => {
    if (blocage || selectedSeminaristes.length === 0) return;
    try {
      setGenerating(true);
      await parametresPrets();
      const choisis = selectedSeminaristes.flatMap((m) => seminaristes.find((s) => s.matricule === m) ?? []);
      const echecs: string[] = [];
      const pages: PageBulletin[] = [];
      for (const identite of choisis) {
        try {
          const bulletin = await scientificApi.generateBulletin({ matricule: identite.matricule, annee_scolaire: EDITION.anneeScolaire });
          pages.push({ bulletin, identite });
        } catch (error) {
          // 422 : le serveur nomme les notes manquantes
          echecs.push(`${identite.nom} ${identite.prenom ?? ""} (${identite.matricule}) : ${messageErreur(error, "erreur")}`);
        }
      }
      setGenerationErrors(echecs);

      if (pages.length > 0) {
        const [ressources, avatars, { photos, illisibles }, rangs] = await Promise.all([
          chargerRessourcesBulletin(),
          chargerAvatars(),
          chargerPhotos(choisis.map((s) => ({ cle: s.matricule, photoUrl: s.photo_url }))),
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
        }), { ...ressources, avatars }, EDITION);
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

  const filteredOut = selectedNiveau !== "tous" || !!query.trim();
  const resetFilters = () => {
    setSearchTerm("");
    setSelectedNiveau("tous");
  };
  const firstSelected = seminaristes.find((s) => s.matricule === premier);
  const bulletinApercu = apercu?.matricule === premier ? apercu : null;
  const count = selectedSeminaristes.length;

  const columns: Column<SeminaristeEvalue>[] = [
    ...seminaristeColumns<SeminaristeEvalue>(),
    {
      id: "notes", header: "Notes", sortValue: (s) => notesManquantes(s).length,
      cell: (s) => {
        const manquantes = notesManquantes(s);
        return manquantes.length === 0
          ? <StatusBadge tone="success" icon={null}>Complètes</StatusBadge>
          : <StatusBadge tone="neutral" icon={null}>Manque : {manquantes.join(", ")}</StatusBadge>;
      },
    },
  ];

  return (
    <DashboardLayout>
      <PageHeader
        title="Bulletins"
        description={`Bulletins de fin de séminaire : notes, moyenne, mention et rang (${edition.libelle}).`}
        actions={
          <Button variant="outline" onClick={recalculer} disabled={recalculating || !!blocage}>
            <RefreshCw className={recalculating ? "animate-spin" : undefined} aria-hidden="true" />
            Recalculer les bulletins
          </Button>
        }
      />

      {generationErrors.length > 0 && (
        <div role="alert" className="mb-6 space-y-2 rounded-lg border border-destructive/30 bg-destructive-soft p-4 text-sm text-destructive-strong">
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <ListPanel title="Séminaristes" description="Cochez les séminaristes dont vous voulez générer le bulletin.">
            <FilterBar
              search={searchTerm}
              onSearchChange={setSearchTerm}
              searchLabel="Rechercher un séminariste"
              searchPlaceholder="Nom, prénom ou matricule…"
              filters={<NiveauFilter value={selectedNiveau} onChange={setSelectedNiveau} niveaux={niveaux} />}
              activeFilters={selectedNiveau !== "tous" ? [{ label: `Niveau : ${selectedNiveau}`, onRemove: () => setSelectedNiveau("tous") }] : []}
              onReset={resetFilters}
              count={seminaristes.length > 0 ? countLabel(filteredSeminaristes.length, seminaristes.length, "séminariste", "séminaristes") : undefined}
              actions={
                <>
                  <SelectionActions
                    filteredCount={filteredKeys.length}
                    allFilteredSelected={isAllSelected(selectedSeminaristes, filteredKeys)}
                    selectedCount={count}
                    onSelectFiltered={() => setSelectedSeminaristes((prev) => addToSelection(prev, filteredKeys))}
                    onClear={() => setSelectedSeminaristes([])}
                  />
                  <Button variant="outline" size="icon" onClick={fetchSeminaristes} disabled={loading} aria-label="Actualiser la liste">
                    <RefreshCw className={loading ? "animate-spin" : undefined} aria-hidden="true" />
                  </Button>
                </>
              }
            />
            <DataTable
              caption="Séminaristes à sélectionner pour les bulletins"
              columns={columns}
              rows={filteredSeminaristes}
              getRowKey={(s) => s.matricule}
              loading={loading}
              error={loadError}
              onRetry={fetchSeminaristes}
              pageSize={25}
              selection={{
                selected: new Set(selectedSeminaristes),
                onChange: (next) => setSelectedSeminaristes((prev) => applySelection(prev, next)),
                label: (s) => `${s.nom} ${s.prenom ?? ""}`.trim(),
              }}
              empty={
                <EmptyState
                  icon={Users}
                  title={filteredOut ? "Aucun résultat" : "Aucun séminariste"}
                  message={filteredOut ? "Aucun séminariste ne correspond à ces filtres." : "Aucun séminariste n'est encore inscrit."}
                  action={filteredOut ? <Button variant="outline" onClick={resetFilters}>Réinitialiser les filtres</Button> : undefined}
                />
              }
            />
          </ListPanel>
        </div>

        <div className="min-w-0 space-y-6">
          {blocage && (
            <Alert variant="destructive">
              <AlertTriangle aria-hidden="true" />
              <AlertTitle>Génération impossible</AlertTitle>
              <AlertDescription>{blocage}</AlertDescription>
            </Alert>
          )}
          <PreviewPanel
            title="Aperçu du bulletin"
            emptyIcon={FileText}
            emptyMessage="Sélectionnez un séminariste pour afficher l'aperçu de son bulletin."
            footer={bulletinApercu?.bulletin?.a_recalculer ? (
              <p className="text-sm text-warning-strong">
                Une note a changé depuis la génération de ce bulletin : générez-le de nouveau ou recalculez les bulletins.
              </p>
            ) : undefined}
          >
            {firstSelected && bulletinApercu ? (
              bulletinApercu.bulletin ? (
                <ApercuBulletin bulletin={bulletinApercu.bulletin} identite={firstSelected} photoUrl={firstSelected.photo_url} edition={edition} />
              ) : (
                <p className="rounded-lg bg-muted px-4 py-6 text-center text-sm text-muted-foreground">
                  Le bulletin de {firstSelected.nom} {firstSelected.prenom} n&apos;est pas encore généré.
                  {notesManquantes(firstSelected).length > 0 && ` Il manque : ${notesManquantes(firstSelected).join(", ")}.`}
                </p>
              )
            ) : null}
          </PreviewPanel>

          <GeneratePanel
            label={`Générer ${count} bulletin${count > 1 ? "s" : ""} (PDF)`}
            icon={Printer}
            count={blocage ? 0 : count}
            generating={generating}
            onGenerate={generatePDF}
            notes={["A4 paysage, un bulletin par page", "Moyenne : (test d'entrée + conduite + 2 × test de sortie) / 4", "Rang parmi les séminaristes du même niveau"]}
          />
        </div>
      </div>
    </DashboardLayout>
  );
}
