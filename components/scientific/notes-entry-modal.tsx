"use client";

import { Badge } from "@/components/ui/badge";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { scientificApi, Seminariste } from "@/lib/api";
import { sansExpirees } from "@/lib/expiration-inscriptions";
import {
  analyserSaisies,
  enregistrerChangements,
  indexerNotes,
  libelleColonne,
  valeurCellule,
  type Erreur,
  type IndexNotes,
  type Saisies,
} from "@/lib/saisie-notes";
import { Loader2, Save, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

interface NotesEntryModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  currentNoteColumns: number;
}

export default function NotesEntryModal({
  open,
  onClose,
  onSuccess,
  currentNoteColumns,
}: NotesEntryModalProps) {
  const [step, setStep] = useState<"level" | "notes">("level");
  const [selectedNiveau, setSelectedNiveau] = useState("");
  const [availableLevels, setAvailableLevels] = useState<string[]>([]);
  const [seminaristes, setSeminaristes] = useState<Seminariste[]>([]);
  const [index, setIndex] = useState<IndexNotes>({});
  const [doublons, setDoublons] = useState(0);
  const [saisies, setSaisies] = useState<Saisies>({});
  const [erreurs, setErreurs] = useState<Erreur[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      fetchLevels();
      setStep("level");
      setSelectedNiveau("");
      setSeminaristes([]);
      setSaisies({});
      setErreurs([]);
    }
  }, [open]);

  const fetchLevels = async () => {
    try {
      const response = await scientificApi.getSeminaristes(1, 10000);
      const levels: string[] = [];
      response.data.forEach((s: Seminariste) => {
        if (s.niveau && !levels.includes(s.niveau)) {
          levels.push(s.niveau);
        }
      });
      setAvailableLevels(levels.sort());
    } catch (error) {
      console.error("Erreur chargement niveaux:", error);
    }
  };

  const handleLevelConfirm = async () => {
    if (!selectedNiveau) {
      toast.error("Veuillez sélectionner un niveau");
      return;
    }

    try {
      setLoading(true);
      const response = await scientificApi.getSeminaristes(1, 10000);
      
      const filtered = sansExpirees(response.data as Seminariste[]).filter((s) => s.niveau === selectedNiveau);
      const niveau = new Set(filtered.map((s) => s.matricule));

      const notes = indexerNotes((await scientificApi.getNotes()).filter((n) => niveau.has(n.matricule)));
      setIndex(notes.index);
      setDoublons(notes.doublons);
      setSaisies({});
      setErreurs([]);
      setSeminaristes(filtered);
      setStep("notes");
    } catch (error: any) {
      console.error("Erreur chargement séminaristes:", error);
      toast.error(error.message || "Erreur chargement");
    } finally {
      setLoading(false);
    }
  };

  const analyse = useMemo(() => analyserSaisies(saisies, index), [saisies, index]);

  const handleNoteChange = (matricule: string, libelle: string, value: string) => {
    setSaisies((prev) => ({ ...prev, [matricule]: { ...prev[matricule], [libelle]: value } }));
    setErreurs((prev) => prev.filter((e) => e.matricule !== matricule || e.libelle !== libelle));
  };

  // Seules les cellules modifiées sont envoyées ; le dialogue reste ouvert tant qu'une note n'est pas enregistrée.
  const handleSaveNotes = async () => {
    if (analyse.erreurs.length > 0) {
      setErreurs(analyse.erreurs);
      return;
    }
    if (analyse.changements.length === 0) {
      toast.info("Aucune note modifiée");
      return;
    }
    setSaving(true);
    setErreurs([]);
    const { enregistrees, echecs } = await enregistrerChangements(analyse.changements, {
      creer: (matricule, libelle, note) =>
        scientificApi.createNote({ matricule, libelle, note, type_evaluation: "EVALUATION" }),
      modifier: (id, note) => scientificApi.updateNote(id, { note }),
    });
    if (enregistrees.length > 0) {
      toast.success(`${enregistrees.length} note${enregistrees.length > 1 ? "s enregistrées" : " enregistrée"}`);
      onSuccess();
    }
    if (echecs.length === 0) {
      setSaving(false);
      onClose();
      return;
    }
    setErreurs(echecs);
    setIndex((prev) => {
      const suivant = { ...prev };
      for (const n of enregistrees) suivant[n.matricule] = { ...suivant[n.matricule], [n.libelle as string]: n };
      return suivant;
    });
    try {
      // Une note créée entre-temps par quelqu'un d'autre doit être connue avant un nouvel essai
      setIndex(indexerNotes(await scientificApi.getNotes()).index);
    } catch {
      // Lecture impossible (réseau) : l'index local, déjà à jour des notes enregistrées, est conservé
    } finally {
      setSaving(false);
    }
  };

  const nomDe = (matricule: string) => {
    const s = seminaristes.find((x) => x.matricule === matricule);
    return s ? `${s.nom} ${s.prenom ?? ""}`.trim() : matricule;
  };

  const renderNoteInputs = (sem: Seminariste) => {
    const inputs = [];
    for (let i = 1; i <= currentNoteColumns; i++) {
      const libelle = libelleColonne(i);
      const enErreur = erreurs.some((e) => e.matricule === sem.matricule && e.libelle === libelle);
      inputs.push(
        <TableCell key={libelle}>
          <Input
            inputMode="decimal"
            maxLength={5}
            disabled={saving}
            aria-invalid={enErreur || undefined}
            value={valeurCellule(saisies, index, sem.matricule, libelle)}
            onChange={(e) => handleNoteChange(sem.matricule, libelle, e.target.value)}
            className="w-16 text-center"
            placeholder="—"
            aria-label={`Note ${i} de ${sem.nom} ${sem.prenom ?? ""}`.trim()}
          />
        </TableCell>
      );
    }
    return inputs;
  };

  const renderNoteHeaders = () => {
    const headers = [];
    for (let i = 1; i <= currentNoteColumns; i++) {
      headers.push(
        <TableHead key={`header-${i}`} className="text-center w-20">
          Note {i}
        </TableHead>
      );
    }
    return headers;
  };

  return (
    <Dialog open={open} onOpenChange={(ouvert) => !ouvert && !saving && onClose()}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-5xl"
        // Un clic à côté du dialogue ne doit pas effacer une saisie en cours
        onInteractOutside={(e) => step === "notes" && e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>
            {step === "level" ? "Sélectionner le niveau (test d'entrée)" : `Saisie des notes — ${selectedNiveau}`}
          </DialogTitle>
          <DialogDescription>
            {step === "level"
              ? "Choisissez le niveau attribué après le test d'entrée pour les séminaristes"
              : `Entrez les notes pour chaque séminariste (colonnes Note 1 à Note ${currentNoteColumns})`}
          </DialogDescription>
        </DialogHeader>

        {step === "level" ? (
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label htmlFor="notes-niveau" className="text-sm font-medium">Niveau (attribué après test d&apos;entrée) *</label>
              <Select value={selectedNiveau} onValueChange={setSelectedNiveau}>
                <SelectTrigger id="notes-niveau">
                  <SelectValue placeholder="Sélectionnez un niveau" />
                </SelectTrigger>
                <SelectContent>
                  {availableLevels.length === 0 ? (
                    <SelectItem value="none" disabled>Aucun niveau disponible</SelectItem>
                  ) : (
                    availableLevels.map((level) => (
                      <SelectItem key={level} value={level}>
                        {level}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {availableLevels.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Aucun séminariste n&apos;a encore de niveau attribué. Veuillez d&apos;abord effectuer les tests d&apos;entrée.
                </p>
              )}
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Annuler
              </Button>
              <Button
                onClick={handleLevelConfirm}
                disabled={!selectedNiveau || loading}
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Chargement…
                  </>
                ) : (
                  "Continuer"
                )}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Badge variant="outline">
                {seminaristes.length} séminariste(s) trouvé(s)
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setStep("level")}
                disabled={saving || analyse.changements.length > 0}
              >
                Changer de niveau
              </Button>
            </div>

            {doublons > 0 && (
              <p className="rounded-md bg-warning-soft px-4 py-3 text-sm text-warning-strong">
                {doublons} note{doublons > 1 ? "s de ce niveau sont enregistrées" : " de ce niveau est enregistrée"} en double.
                La plus récente est affichée ici, mais le bulletin peut en compter une autre : signalez-le à l&apos;administration.
              </p>
            )}
            {erreurs.length > 0 && (
              <div role="alert" className="rounded-md border border-destructive/20 bg-destructive-soft px-4 py-3 text-sm text-destructive-strong">
                <p className="font-semibold">
                  {erreurs.length} note{erreurs.length > 1 ? "s" : ""} non enregistrée{erreurs.length > 1 ? "s" : ""} :
                </p>
                <ul className="mt-1 max-h-32 list-disc space-y-0.5 overflow-y-auto pl-5">
                  {erreurs.map((e) => (
                    <li key={`${e.matricule}-${e.libelle}`}>
                      {nomDe(e.matricule)}, Note {e.libelle.replace("note", "")} : {e.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {seminaristes.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                Aucun séminariste trouvé pour ce niveau
              </div>
            ) : (
              <div className="overflow-x-auto border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="hidden w-12 sm:table-cell">N°</TableHead>
                      <TableHead className="hidden sm:table-cell">Matricule</TableHead>
                      <TableHead>Nom et prénom</TableHead>
                      <TableHead className="hidden w-16 sm:table-cell">Sexe</TableHead>
                      {renderNoteHeaders()}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {seminaristes.map((sem, index) => (
                      <TableRow key={sem.matricule}>
                        <TableCell className="hidden font-mono text-muted-foreground sm:table-cell">
                          {index + 1}
                        </TableCell>
                        <TableCell className="hidden font-mono text-xs sm:table-cell">
                          {sem.matricule}
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold">{sem.nom}</div>
                          <div className="text-sm text-muted-foreground">
                            {sem.prenom}
                          </div>
                          <div className="font-mono text-xs text-muted-foreground sm:hidden">{sem.matricule}</div>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          {sem.sexe}
                        </TableCell>
                        {renderNoteInputs(sem)}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            <DialogFooter className="gap-2 pt-4 border-t">
              <Button variant="outline" onClick={onClose} disabled={saving}>
                <X className="mr-2 h-4 w-4" />
                Annuler
              </Button>
              <Button
                onClick={handleSaveNotes}
                disabled={saving || seminaristes.length === 0}
              >
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Enregistrement…
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Enregistrer{analyse.changements.length > 0 ? ` (${analyse.changements.length})` : " les notes"}
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
