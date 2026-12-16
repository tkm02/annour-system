"use client";

import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { Edit, FileText, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { DataTable, type Column } from "@/components/common/data-table";
import { FilterBar } from "@/components/common/filter-bar";
import { EmptyState, errorText } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { scientificApi, type Note, type UpdateNote } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { TOUTES_EVALUATIONS, filtrerNotes } from "@/lib/notes";
import { countLabel } from "@/lib/table";

/** « note1 » → « Évaluation 1 » ; type et libellé peuvent être vides. */
const libelleLabel = (libelle: string | null) => {
  if (!libelle) return "—";
  const match = /^note(\d+)$/i.exec(libelle);
  return match ? `Évaluation ${match[1]}` : libelle;
};

/** Évaluation de la note ; ancienne note sans libellé : son type. */
const evaluationTexte = (n: Note) =>
  n.libelle ? libelleLabel(n.libelle) : n.type === "TEST_ENTREE" ? "Test d'entrée" : n.type || "—";

const noteTexte = (n: Note) => n.note.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * F-A5 : notes réelles de GET /scientific/notes (type Note de lib/api.ts).
 * Pas de matière ni de coefficient (décision : ces champs n'existent pas).
 */
export default function NotesTable() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedLibelle, setSelectedLibelle] = useState(TOUTES_EVALUATIONS);

  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [updateData, setUpdateData] = useState<UpdateNote>({ note: 0, observation: "" });
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);

  const fetchNotes = async () => {
    try {
      setLoading(true);
      setError(null);
      setNotes(await scientificApi.getNotes());
    } catch (err) {
      setError(errorText(err, "Chargement des notes impossible"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotes();
  }, []);

  const libelles = useMemo(
    () => Array.from(new Set(notes.map((n) => n.libelle).filter((l): l is string => !!l))).sort(),
    [notes]
  );

  const filteredNotes = useMemo(
    () => filtrerNotes(notes, searchTerm, selectedLibelle),
    [notes, searchTerm, selectedLibelle]
  );

  const openEditModal = (note: Note) => {
    setEditingNote(note);
    setUpdateData({ note: note.note, observation: note.observation ?? "" });
    setUpdateError(null);
  };

  const handleUpdateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNote) return;
    if (!Number.isFinite(updateData.note) || updateData.note < 0 || updateData.note > 20) {
      setUpdateError("La note doit être comprise entre 0 et 20");
      return;
    }
    try {
      setUpdating(true);
      await scientificApi.updateNote(editingNote.id, updateData);
      toast.success("Note mise à jour. Pensez à recalculer l'année dans Bulletins si des bulletins existent.");
      await fetchNotes();
      setEditingNote(null);
    } catch (err) {
      setUpdateError(errorText(err, "Mise à jour impossible"));
    } finally {
      setUpdating(false);
    }
  };

  const editButton = (note: Note) => (
    <Button variant="ghost" size="icon" onClick={() => openEditModal(note)}
      aria-label={`Modifier la note de ${note.nom_seminariste ?? note.matricule} (${libelleLabel(note.libelle)})`}>
      <Edit className="h-4 w-4" aria-hidden="true" />
    </Button>
  );

  const columns: Column<Note>[] = [
    { id: "matricule", header: "Matricule", cell: (n) => n.matricule, className: "font-mono text-xs", hideBelow: "lg", sortValue: (n) => n.matricule },
    {
      id: "nom", header: "Séminariste", sortValue: (n) => `${n.nom_seminariste ?? ""} ${n.prenom_seminariste ?? ""}`,
      cell: (n) => <span className="font-medium">{n.nom_seminariste ?? "—"} {n.prenom_seminariste ?? ""}</span>,
    },
    { id: "evaluation", header: "Évaluation", cell: evaluationTexte, sortValue: (n) => n.libelle },
    { id: "note", header: "Note", align: "right", sortValue: (n) => n.note, cell: (n) => <span className="font-semibold tabular-nums">{noteTexte(n)}</span> },
    { id: "observation", header: "Observation", cell: (n) => n.observation || "—", className: "max-w-xs truncate", hideBelow: "lg" },
    { id: "date", header: "Date", cell: (n) => formatDate(n.created_at), sortValue: (n) => n.created_at, hideBelow: "lg" },
    { id: "actions", header: <span className="sr-only">Actions</span>, cell: editButton, align: "right" },
  ];

  const filtered = !!searchTerm.trim() || selectedLibelle !== TOUTES_EVALUATIONS;
  const reset = () => { setSearchTerm(""); setSelectedLibelle(TOUTES_EVALUATIONS); };

  return (
    <>
      <FilterBar
        search={searchTerm}
        onSearchChange={setSearchTerm}
        searchLabel="Rechercher une note"
        searchPlaceholder="Nom, prénom ou matricule"
        filters={
          <Select value={selectedLibelle} onValueChange={setSelectedLibelle}>
            <SelectTrigger className="w-full bg-card sm:w-52" aria-label="Filtrer par évaluation"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={TOUTES_EVALUATIONS}>Toutes les évaluations</SelectItem>
              {libelles.map((l) => <SelectItem key={l} value={l}>{libelleLabel(l)}</SelectItem>)}
            </SelectContent>
          </Select>
        }
        actions={
          <Button variant="outline" onClick={fetchNotes} disabled={loading}>
            <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden="true" />Actualiser
          </Button>
        }
        count={!error && (!loading || notes.length > 0) ? countLabel(filteredNotes.length, notes.length, "note", "notes") : undefined}
      />

      <DataTable
        caption="Notes enregistrées"
        columns={columns}
        rows={filteredNotes}
        getRowKey={(n) => n.id}
        loading={loading && notes.length === 0}
        error={error}
        onRetry={fetchNotes}
        pageSize={25}
        empty={
          <EmptyState
            icon={FileText}
            title={filtered ? "Aucun résultat" : "Aucune note"}
            message={filtered ? "Aucune note ne correspond à ces critères." : "Les notes saisies apparaîtront ici."}
            action={filtered ? <Button variant="outline" onClick={reset}>Réinitialiser les filtres</Button> : undefined}
          />
        }
        renderCard={(n) => (
          <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card p-3">
            <div className="min-w-0">
              <p className="font-medium">{n.nom_seminariste ?? "—"} {n.prenom_seminariste ?? ""}</p>
              <p className="font-mono text-xs text-muted-foreground">{n.matricule}</p>
              <p className="text-sm text-muted-foreground">{evaluationTexte(n)} · {formatDate(n.created_at)}</p>
              {n.observation && <p className="break-words text-sm">{n.observation}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <span className="font-semibold tabular-nums">{noteTexte(n)}</span>
              {editButton(n)}
            </div>
          </div>
        )}
      />

      <Dialog open={!!editingNote} onOpenChange={(open) => !open && !updating && setEditingNote(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Modifier la note — {editingNote?.matricule}</DialogTitle>
            <DialogDescription>
              {editingNote?.nom_seminariste} {editingNote?.prenom_seminariste} · {libelleLabel(editingNote?.libelle ?? null)}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateNote} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="edit-note">Note (0 à 20) *</Label>
              <Input id="edit-note" type="number" min={0} max={20} step={0.25} value={updateData.note}
                onChange={(e) => setUpdateData((prev) => ({ ...prev, note: parseFloat(e.target.value) }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-observation">Observation</Label>
              <Input id="edit-observation" maxLength={500} value={updateData.observation}
                onChange={(e) => setUpdateData((prev) => ({ ...prev, observation: e.target.value }))} />
            </div>
            {updateError && <p className="text-sm text-destructive" role="alert">{updateError}</p>}
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setEditingNote(null)} disabled={updating}>Annuler</Button>
              <Button type="submit" disabled={updating}>
                {updating && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Enregistrer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
