"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CreditCard,
  Download,
  FileSpreadsheet,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Unlink,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import ConfirmDialog from "@/components/common/confirm-dialog";
import { DataTable, type Column } from "@/components/common/data-table";
import Field from "@/components/common/field";
import { FilterBar, type ActiveFilter } from "@/components/common/filter-bar";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, LoadingState, errorText } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import PaymentStatusBadge from "@/components/finance/payment-status-badge";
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/contexts/auth-context";
import {
  adminApi,
  CreateSeminariste,
  scientificApi,
  Seminariste,
  StaticMetadata,
} from "@/lib/api";
import { downloadBlob } from "@/lib/format";
import { DELAI_PAIEMENT_JOURS, STATUT_EXPIREE } from "@/lib/expiration-inscriptions";
import { PAYMENT_STATUS_FILTERS, isPaymentVerified, paymentStatusInfo } from "@/lib/payment-status";
import PDFGenerator, { SeminaristData } from "@/lib/pdf-generator";
import { REINSCRIPTION_FILTRES, matchesReinscriptionFilter } from "@/lib/reinscription";
import { isAdministration } from "@/lib/roles";
import { corpsModification, santeFormulaire } from "@/lib/seminariste-sante";
import {
  EMPTY_SEMINARISTE_FILTERS,
  TOUS,
  filterSeminaristes,
  hasActiveSeminaristeFilters,
  seminaristeFilterOptions,
  type SeminaristeFilters,
} from "@/lib/seminaristes";
import { countLabel } from "@/lib/table";
import ReinscriptionBadge from "./reinscription-badge";
import ReinscriptionDialog, { type ReinscriptionAction } from "./reinscription-dialog";

const PAGE_SIZE = 25;

const GENRE_LABELS: Record<string, string> = { M: "Masculin", F: "Féminin" };
const genreLabel = (sexe: string) => GENRE_LABELS[sexe] ?? sexe;

const EMPTY_FORM: CreateSeminariste = {
  nom: "",
  prenom: "",
  sexe: "M",
  age: 0,
  commune_habitation: "",
  niveau_academique: "",
  dortoir_code: "",
  contact_parent: "",
  contact_seminariste: "",
  allergie: "RAS",
  antecedent_medical: "Néant",
};

interface SeminaristesTableProps {
  seminaristes: Seminariste[];
  /** Total renvoyé par l'API (affiché s'il diffère du nombre de lignes chargées) */
  total: number;
  loading?: boolean;
  error?: string | null;
  /** Actualisation (invalide le cache et recharge la liste) */
  onRefresh: () => void;
  /** Nouvel essai après une erreur de chargement */
  onRetry?: () => void;
}

export default function SeminaristesTable({
  seminaristes,
  total,
  loading = false,
  error = null,
  onRefresh,
  onRetry,
}: SeminaristesTableProps) {
  // Filtres (recherche, genre, niveau, paiement, réinscription — TAF lot 2 —, dortoir)
  const [filters, setFilters] = useState<SeminaristeFilters>(EMPTY_SEMINARISTE_FILTERS);
  const [reinscription, setReinscription] = useState<{ seminariste: Seminariste; action: ReinscriptionAction } | null>(null);
  const [exporting, setExporting] = useState(false);

  const { user } = useAuth();
  const isAdmin = isAdministration(user?.role);

  const options = useMemo(() => seminaristeFilterOptions(seminaristes), [seminaristes]);

  // Métadonnées (niveaux, dortoirs, communes) du formulaire
  const [metadata, setMetadata] = useState<StaticMetadata | null>(null);
  const [loadingMetadata, setLoadingMetadata] = useState(false);

  // Formulaire unifié (création / modification)
  const [showFormModal, setShowFormModal] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingMatricule, setEditingMatricule] = useState<string | null>(null);
  const [formData, setFormData] = useState<CreateSeminariste>(EMPTY_FORM);
  // Valeurs à l'ouverture de l'édition : base du corps du PUT (F-42)
  const [initialFormData, setInitialFormData] = useState<CreateSeminariste | null>(null);
  const [saving, setSaving] = useState(false);

  // Suppression
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [seminaristeToDelete, setSeminaristeToDelete] = useState<Seminariste | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Lien personnel de paiement : affiché seulement si la copie automatique est impossible, jamais stocké
  const [lienEnCours, setLienEnCours] = useState<string | null>(null);
  const [lienPaiement, setLienPaiement] = useState<{ matricule: string; lien: string } | null>(null);

  const fetchMetadata = useCallback(async () => {
    try {
      setLoadingMetadata(true);
      const data = await scientificApi.getStaticMetadata();
      setMetadata(data);
    } catch {
      toast.error("Impossible de charger les options");
    } finally {
      setLoadingMetadata(false);
    }
  }, []);

  useEffect(() => {
    fetchMetadata();
  }, [fetchMetadata]);

  // Séminariste → formulaire
  const mapSeminaristeToFormData = (seminarist: Seminariste): CreateSeminariste => {
    const dortoirCode = metadata?.dortoirs
      ? Object.values(metadata.dortoirs)
          .flat()
          .find((d) => d.name.toLowerCase().includes(seminarist.dortoir.toLowerCase()))?.code || ""
      : "";

    return {
      nom: seminarist.nom,
      prenom: seminarist.prenom,
      sexe: seminarist.sexe,
      age: seminarist.age,
      commune_habitation: seminarist.commune_habitation || "",
      niveau_academique: seminarist.niveau_academique,
      dortoir_code: dortoirCode,
      contact_parent: seminarist.contact_parent || "",
      contact_seminariste: seminarist.contact_seminariste || "",
      // F-42 : null = masqué par l'API pour ce rôle, distinct de « RAS » / « Néant »
      allergie: santeFormulaire(seminarist.allergie, "allergie"),
      antecedent_medical: santeFormulaire(seminarist.antecedent_medical, "antecedent_medical"),
    };
  };

  const openCreateModal = () => {
    setIsEditMode(false);
    setEditingMatricule(null);
    setFormData(EMPTY_FORM);
    setShowFormModal(true);
  };

  const openEditModal = (seminarist: Seminariste) => {
    if (!metadata) {
      toast.error("Métadonnées non chargées");
      return;
    }
    setIsEditMode(true);
    setEditingMatricule(seminarist.matricule);
    const initial = mapSeminaristeToFormData(seminarist);
    setInitialFormData(initial);
    setFormData(initial);
    setShowFormModal(true);
  };

  const confirmDelete = (seminarist: Seminariste) => {
    setSeminaristeToDelete(seminarist);
    setShowDeleteModal(true);
  };

  const handleDelete = async () => {
    if (!seminaristeToDelete) return;

    try {
      setDeleting(true);
      await scientificApi.deleteSeminariste(seminaristeToDelete.matricule);
      toast.success("Séminariste supprimé");
      scientificApi.invalidateCache();
      onRefresh();
      setShowDeleteModal(false);
      setSeminaristeToDelete(null);
    } catch (err) {
      toast.error(errorText(err, "Erreur suppression"));
    } finally {
      setDeleting(false);
    }
  };

  const copierLienPaiement = async (matricule: string) => {
    setLienEnCours(matricule);
    try {
      const { lien } = await scientificApi.lienPaiement(matricule);
      try {
        await navigator.clipboard.writeText(lien);
        toast.success(`Lien de paiement de ${matricule} copié (valable ${DELAI_PAIEMENT_JOURS} jours)`);
      } catch {
        setLienPaiement({ matricule, lien });
      }
      if (seminaristes.some((s) => s.matricule === matricule && s.payment_status === STATUT_EXPIREE)) onRefresh();
    } catch (err) {
      toast.error(errorText(err, "Lien de paiement indisponible"));
    } finally {
      setLienEnCours(null);
    }
  };

  const handleDownloadReceipt = async (seminarist: Seminariste) => {
    try {
      toast.info("Génération du reçu en cours...");

      const pdfData: SeminaristData = {
        matricule: seminarist.matricule,
        personalInfo: {
          nom: seminarist.nom,
          prenom: seminarist.prenom,
          sexe: seminarist.sexe,
          age: seminarist.age,
          communeHabitation: seminarist.commune_habitation || "",
          niveauAcademique: seminarist.niveau_academique,
          contactParent: seminarist.contact_parent,
        },
        photoUrl: seminarist.photo_url,
        // Statut réel du paiement sur la fiche (plus de « PAIEMENT VALIDE » par défaut)
        paymentStatus: seminarist.payment_status ?? "en_attente",
        dormitoryInfo: {
          dortoir: seminarist.dortoir,
          matricule: seminarist.matricule,
        },
      };

      // Reçu v2 (lot 7) : QR du matricule généré par le générateur, aucune donnée de santé imprimée
      await PDFGenerator.generateRegistrationPDF(pdfData);
      toast.success("Reçu téléchargé");
    } catch {
      toast.error("Erreur lors du téléchargement du reçu");
    }
  };

  // Filtrage (logique pure testée : lib/seminaristes.ts)
  const filteredSeminaristes = useMemo(
    () => filterSeminaristes(seminaristes, filters, matchesReinscriptionFilter),
    [seminaristes, filters]
  );
  const filteredOut = hasActiveSeminaristeFilters(filters);
  const setFilter = (key: keyof SeminaristeFilters) => (value: string) =>
    setFilters((prev) => ({ ...prev, [key]: value }));
  const resetFilters = () => setFilters(EMPTY_SEMINARISTE_FILTERS);

  const activeFilters: ActiveFilter[] = [];
  const addChip = (key: keyof SeminaristeFilters, label: string, value: string) => {
    if (filters[key] !== TOUS) activeFilters.push({ label: `${label} : ${value}`, onRemove: () => setFilter(key)(TOUS) });
  };
  addChip("genre", "Genre", genreLabel(filters.genre));
  addChip("niveau", "Niveau", filters.niveau);
  // Statut de paiement : admin et super_admin seulement (l'API ne l'envoie pas aux autres rôles)
  if (isAdmin) addChip("paiement", "Paiement", paymentStatusInfo(filters.paiement).label);
  addChip("reinscription", "Réinscription",
    REINSCRIPTION_FILTRES.find(([code]) => code === filters.reinscription)?.[1] ?? filters.reinscription);
  addChip("dortoir", "Dortoir", filters.dortoir);

  const fmt = (n: number) => n.toLocaleString("fr-FR");
  const count = loading || error
    ? undefined
    : countLabel(filteredSeminaristes.length, seminaristes.length, "séminariste", "séminaristes")
      + (total !== seminaristes.length ? ` (total enregistré : ${fmt(total)})` : "");

  // F-A2 : export Excel par fetch authentifié (un lien simple n'enverrait pas le token)
  const handleExport = async () => {
    try {
      setExporting(true);
      const { blob, filename } = await adminApi.exportSeminaristesXlsx();
      downloadBlob(blob, filename ?? "seminaristes.xlsx");
      toast.success("Export Excel téléchargé");
    } catch (err) {
      toast.error(errorText(err, "Export impossible"));
    } finally {
      setExporting(false);
    }
  };

  const handleInputChange = (field: keyof CreateSeminariste, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [field]: field === "age" ? parseInt(value) || 0 : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      setSaving(true);

      if (isEditMode && editingMatricule) {
        // F-42 : champs santé envoyés seulement s'ils ont été modifiés (l'API ignore les champs absents)
        const corps = initialFormData ? corpsModification(initialFormData, formData) : formData;
        await scientificApi.updateSeminariste(editingMatricule, corps);
        toast.success("Séminariste modifié");
      } else {
        const cree = await scientificApi.createSeminariste(formData);
        // Décision du 2026-11-28 : créé par l'administration, le paiement reste à valider par la commission Finance
        toast.success(cree?.payment_status === "en_attente"
          ? "Séminariste ajouté — paiement à valider par la commission Finance"
          : "Séminariste ajouté");
      }

      scientificApi.invalidateCache();
      onRefresh();
      setShowFormModal(false);
    } catch (err) {
      toast.error(errorText(err, `Erreur ${isEditMode ? "modification" : "ajout"}`));
    } finally {
      setSaving(false);
    }
  };

  // Actions d'une ligne (administration seulement) : libellés explicites incluant le matricule
  const rowActions = (s: Seminariste) => (
    <div className="flex justify-end gap-1">
      <Button size="icon" variant="ghost" className="size-8" title="Modifier"
        aria-label={`Modifier ${s.matricule}`} onClick={() => openEditModal(s)}>
        <Pencil className="h-4 w-4" aria-hidden="true" />
      </Button>
      <Button size="icon" variant="ghost" className="size-8" title="Télécharger le reçu"
        aria-label={`Télécharger le reçu de ${s.matricule}`} onClick={() => handleDownloadReceipt(s)}>
        <Download className="h-4 w-4" aria-hidden="true" />
      </Button>
      {!isPaymentVerified(s.payment_status) && (
        <Button size="icon" variant="ghost" className="size-8" title="Copier le lien de paiement"
          aria-label={`Copier le lien de paiement de ${s.matricule}`} disabled={lienEnCours === s.matricule}
          onClick={() => copierLienPaiement(s.matricule)}>
          {lienEnCours === s.matricule
            ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            : <CreditCard className="h-4 w-4" aria-hidden="true" />}
        </Button>
      )}
      {s.matricule_precedent ? (
        <Button size="icon" variant="ghost" className="size-8" title="Délier de l'inscription de l'an dernier"
          aria-label={`Délier ${s.matricule} de l'inscription de l'an dernier`}
          onClick={() => setReinscription({ seminariste: s, action: "delier" })}>
          <Unlink className="h-4 w-4" aria-hidden="true" />
        </Button>
      ) : (
        <Button size="icon" variant="ghost" className="size-8" title="Lier à l'inscription de l'an dernier"
          aria-label={`Lier ${s.matricule} à l'inscription de l'an dernier`}
          onClick={() => setReinscription({ seminariste: s, action: "lier" })}>
          <Link2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      )}
      <Button size="icon" variant="ghost" title="Supprimer"
        className="size-8 text-destructive hover:bg-destructive-soft hover:text-destructive"
        aria-label={`Supprimer ${s.matricule}`} onClick={() => confirmDelete(s)}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </Button>
    </div>
  );

  const genreBadge = (s: Seminariste) => <StatusBadge tone="neutral" icon={null}>{genreLabel(s.sexe)}</StatusBadge>;

  const paiementBadge = (s: Seminariste) => (
    <>
      <PaymentStatusBadge status={s.payment_status} />
      {s.sans_place && isPaymentVerified(s.payment_status) && (
        <p className="mt-1 text-xs font-medium text-destructive">Sans place : changer de dortoir</p>
      )}
    </>
  );

  const columns: Column<Seminariste>[] = [
    {
      id: "matricule", header: "Matricule", sortValue: (s) => s.matricule,
      cell: (s) => <span className="whitespace-nowrap font-mono text-xs font-medium">{s.matricule}</span>,
    },
    {
      id: "nom", header: "Nom et prénom", sortValue: (s) => `${s.nom} ${s.prenom}`, className: "min-w-[180px]",
      cell: (s) => (
        <div>
          <div className="font-medium">{s.nom}</div>
          <div className="text-sm text-muted-foreground">{s.prenom}</div>
          <ReinscriptionBadge seminariste={s} />
        </div>
      ),
    },
    { id: "genre", header: "Genre", cell: genreBadge, hideBelow: "xl" },
    { id: "age", header: "Âge", cell: (s) => s.age, sortValue: (s) => s.age, align: "right", hideBelow: "xl" },
    { id: "niveau", header: "Niveau", cell: (s) => s.niveau_academique, sortValue: (s) => s.niveau_academique, hideBelow: "lg" },
    {
      id: "dortoir", header: "Dortoir", sortValue: (s) => s.dortoir, hideBelow: "lg",
      cell: (s) => <span className="block max-w-[180px] truncate" title={s.dortoir ?? undefined}>{s.dortoir || "—"}</span>,
    },
    ...(isAdmin
      ? [{
        id: "paiement", header: "Paiement", sortValue: (s: Seminariste) => paymentStatusInfo(s.payment_status).label,
        cell: paiementBadge,
      }]
      : []),
    ...(isAdmin
      ? [{ id: "actions", header: <span className="sr-only">Actions</span>, cell: rowActions, align: "right" as const }]
      : []),
  ];

  const renderCard = (s: Seminariste) => (
    <div className="space-y-2 rounded-lg border border-border bg-card p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{s.nom} {s.prenom}</p>
          <p className="font-mono text-xs text-muted-foreground">{s.matricule}</p>
          <ReinscriptionBadge seminariste={s} />
        </div>
        {isAdmin && <div className="text-right">{paiementBadge(s)}</div>}
      </div>
      <p className="text-sm text-muted-foreground">
        {genreLabel(s.sexe)} · {s.age} ans · {s.niveau_academique || "—"} · {s.dortoir || "—"}
      </p>
      {isAdmin && <div className="border-t border-border pt-2">{rowActions(s)}</div>}
    </div>
  );

  const selectClass = "w-full bg-card sm:w-auto sm:min-w-40";

  return (
    <>
      <PageHeader
        title="Séminaristes"
        description="Gestion des séminaristes du séminaire An-Nour."
        actions={
          <>
            <Button variant="outline" onClick={onRefresh} disabled={loading} className="gap-2">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Actualiser
            </Button>
            {isAdmin && (
              <Button variant="outline" className="gap-2" onClick={handleExport} disabled={exporting}>
                {exporting
                  ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  : <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />}
                Exporter (.xlsx)
              </Button>
            )}
            {isAdmin && (
              <Button className="gap-2" onClick={openCreateModal}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Ajouter un séminariste
              </Button>
            )}
          </>
        }
      />

      <FilterBar
        search={filters.search}
        onSearchChange={setFilter("search")}
        searchLabel="Rechercher un séminariste"
        searchPlaceholder="Nom, prénom ou matricule…"
        filters={
          <>
            <Select value={filters.genre} onValueChange={setFilter("genre")}>
              <SelectTrigger className={selectClass} aria-label="Filtrer par genre"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TOUS}>Tous les genres</SelectItem>
                <SelectItem value="M">Masculin</SelectItem>
                <SelectItem value="F">Féminin</SelectItem>
              </SelectContent>
            </Select>

            <Select value={filters.niveau} onValueChange={setFilter("niveau")}>
              <SelectTrigger className={selectClass} aria-label="Filtrer par niveau"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TOUS}>Tous les niveaux</SelectItem>
                {options.niveaux.map((niveau) => (
                  <SelectItem key={niveau} value={niveau}>{niveau}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {isAdmin && (
              <Select value={filters.paiement} onValueChange={setFilter("paiement")}>
                <SelectTrigger className={selectClass} aria-label="Filtrer par statut de paiement"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={TOUS}>Tous les paiements</SelectItem>
                  {PAYMENT_STATUS_FILTERS.map((statut) => (
                    <SelectItem key={statut} value={statut}>{paymentStatusInfo(statut).label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select value={filters.reinscription} onValueChange={setFilter("reinscription")}>
              <SelectTrigger className={selectClass} aria-label="Filtrer par réinscription"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TOUS}>Toutes les inscriptions</SelectItem>
                {REINSCRIPTION_FILTRES.map(([code, libelle]) => (
                  <SelectItem key={code} value={code}>{libelle}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filters.dortoir} onValueChange={setFilter("dortoir")}>
              <SelectTrigger className={selectClass} aria-label="Filtrer par dortoir"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TOUS}>Tous les dortoirs</SelectItem>
                {options.dortoirs.map((dortoir) => (
                  <SelectItem key={dortoir} value={dortoir}>{dortoir}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
        activeFilters={activeFilters}
        onReset={resetFilters}
        count={count}
      />

      <DataTable
        caption="Liste des séminaristes"
        columns={columns}
        rows={filteredSeminaristes}
        getRowKey={(s) => s.id}
        loading={loading}
        error={error}
        onRetry={onRetry ?? onRefresh}
        pageSize={PAGE_SIZE}
        empty={
          <EmptyState
            icon={Users}
            title={filteredOut ? "Aucun résultat" : "Aucun séminariste"}
            message={filteredOut
              ? "Aucun séminariste ne correspond à ces filtres."
              : "Aucun séminariste n'est inscrit pour le moment."}
            action={filteredOut
              ? <Button variant="outline" onClick={resetFilters}>Réinitialiser les filtres</Button>
              : isAdmin
                ? <Button className="gap-2" onClick={openCreateModal}><Plus className="h-4 w-4" aria-hidden="true" /> Ajouter un séminariste</Button>
                : undefined}
          />
        }
        renderCard={renderCard}
      />

      {isAdmin && reinscription && (
        <ReinscriptionDialog
          key={`${reinscription.seminariste.matricule}-${reinscription.action}`}
          seminariste={reinscription.seminariste}
          action={reinscription.action}
          onClose={() => setReinscription(null)}
          onDone={() => {
            setReinscription(null);
            scientificApi.invalidateCache();
            onRefresh();
          }}
        />
      )}

      {/* Formulaire unifié : création / modification */}
      <Dialog open={showFormModal} onOpenChange={setShowFormModal}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isEditMode ? "Modifier le séminariste" : "Nouvelle inscription"}</DialogTitle>
            <DialogDescription>
              {isEditMode
                ? `Modifiez les informations du séminariste ${editingMatricule}.`
                : "Remplissez toutes les informations pour inscrire un nouveau séminariste."}
            </DialogDescription>
          </DialogHeader>

          {loadingMetadata ? (
            <LoadingState label="Chargement des options…" />
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <fieldset className="space-y-4">
                <legend className="mb-3 w-full border-b border-border pb-2 text-sm font-semibold text-foreground">Informations générales</legend>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <Field id="seminariste-nom" label="Nom *">
                    {(p) => <Input {...p} required value={formData.nom} placeholder="Nom de famille"
                      onChange={(e) => handleInputChange("nom", e.target.value)} />}
                  </Field>
                  <Field id="seminariste-prenom" label="Prénom *">
                    {(p) => <Input {...p} required value={formData.prenom} placeholder="Prénom(s)"
                      onChange={(e) => handleInputChange("prenom", e.target.value)} />}
                  </Field>
                  <Field id="seminariste-sexe" label="Genre *">
                    {(p) => (
                      <Select value={formData.sexe} onValueChange={(value) => handleInputChange("sexe", value)}>
                        <SelectTrigger {...p} className="w-full"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="M">Masculin</SelectItem>
                          <SelectItem value="F">Féminin</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  </Field>
                  <Field id="seminariste-age" label="Âge *">
                    {(p) => <Input {...p} required type="number" min={5} max={35} placeholder="12"
                      value={formData.age || ""} onChange={(e) => handleInputChange("age", e.target.value)} />}
                  </Field>
                  <Field id="seminariste-niveau" label="Niveau académique *">
                    {(p) => (
                      <Select value={formData.niveau_academique}
                        onValueChange={(value) => handleInputChange("niveau_academique", value)}>
                        <SelectTrigger {...p} className="w-full"><SelectValue placeholder="Sélectionnez" /></SelectTrigger>
                        <SelectContent>
                          {metadata && Object.entries(metadata.niveaux_academiques).map(([categorie, niveaux]) => (
                            <SelectGroup key={categorie}>
                              <SelectLabel>{categorie}</SelectLabel>
                              {niveaux.map((niveau) => (
                                <SelectItem key={niveau} value={niveau}>{niveau}</SelectItem>
                              ))}
                            </SelectGroup>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </Field>
                  <Field id="seminariste-dortoir" label="Dortoir *">
                    {(p) => (
                      <Select value={formData.dortoir_code} onValueChange={(value) => handleInputChange("dortoir_code", value)}>
                        <SelectTrigger {...p} className="w-full"><SelectValue placeholder="Sélectionnez" /></SelectTrigger>
                        <SelectContent>
                          {metadata?.dortoirs ? (
                            Object.entries(metadata.dortoirs).map(([categorie, dortoirsList]) => (
                              <SelectGroup key={categorie}>
                                <SelectLabel>{categorie}</SelectLabel>
                                {dortoirsList.map((dortoir) => (
                                  <SelectItem key={dortoir.code} value={dortoir.code}>{dortoir.name}</SelectItem>
                                ))}
                              </SelectGroup>
                            ))
                          ) : (
                            <p className="px-2 py-1.5 text-sm text-muted-foreground">Aucun dortoir disponible</p>
                          )}
                        </SelectContent>
                      </Select>
                    )}
                  </Field>
                </div>
              </fieldset>

              <fieldset className="space-y-4">
                <legend className="mb-3 w-full border-b border-border pb-2 text-sm font-semibold text-foreground">Coordonnées</legend>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Field id="seminariste-commune" label="Commune d'habitation *">
                    {(p) => (
                      <Select value={formData.commune_habitation}
                        onValueChange={(value) => handleInputChange("commune_habitation", value)}>
                        <SelectTrigger {...p} className="w-full"><SelectValue placeholder="Sélectionnez" /></SelectTrigger>
                        <SelectContent>
                          {metadata?.communes?.length ? (
                            metadata.communes.map((commune) => (
                              <SelectItem key={commune} value={commune}>{commune}</SelectItem>
                            ))
                          ) : (
                            <p className="px-2 py-1.5 text-sm text-muted-foreground">Aucune commune disponible</p>
                          )}
                        </SelectContent>
                      </Select>
                    )}
                  </Field>
                  <Field id="seminariste-contact-parent" label="Contact parent/tuteur *">
                    {(p) => <Input {...p} required type="tel" value={formData.contact_parent} placeholder="01 23 45 67 89"
                      onChange={(e) => handleInputChange("contact_parent", e.target.value)} />}
                  </Field>
                  <Field id="seminariste-contact" label="Contact du séminariste">
                    {(p) => <Input {...p} value={formData.contact_seminariste} placeholder="01 23 45 67 89 (optionnel)"
                      onChange={(e) => handleInputChange("contact_seminariste", e.target.value)} />}
                  </Field>
                </div>
              </fieldset>

              <fieldset className="space-y-4">
                <legend className="mb-3 w-full border-b border-border pb-2 text-sm font-semibold text-foreground">Santé</legend>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Field id="seminariste-allergie" label="Allergies">
                    {(p) => <Input {...p} value={formData.allergie} placeholder="RAS, Asthme, Diabète..."
                      onChange={(e) => handleInputChange("allergie", e.target.value)} />}
                  </Field>
                  <Field id="seminariste-antecedent" label="Antécédents médicaux">
                    {(p) => <Input {...p} value={formData.antecedent_medical} placeholder="Néant, Opération, Maladie chronique..."
                      onChange={(e) => handleInputChange("antecedent_medical", e.target.value)} />}
                  </Field>
                </div>
              </fieldset>

              <DialogFooter className="gap-2 border-t border-border pt-4">
                <Button type="button" variant="outline" onClick={() => setShowFormModal(false)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={saving} className="gap-2">
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      {isEditMode ? "Modification…" : "Ajout…"}
                    </>
                  ) : isEditMode ? (
                    <>
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      Enregistrer les modifications
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Inscrire le séminariste
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!lienPaiement} onOpenChange={(ouvert) => !ouvert && setLienPaiement(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Lien de paiement de {lienPaiement?.matricule}</DialogTitle>
            <DialogDescription>
              Copie automatique impossible : copiez ce lien personnel (valable {DELAI_PAIEMENT_JOURS} jours) et envoyez-le à l&apos;inscrit.
            </DialogDescription>
          </DialogHeader>
          <Input readOnly value={lienPaiement?.lien ?? ""} aria-label="Lien de paiement"
            onFocus={(e) => e.target.select()} />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={showDeleteModal}
        busy={deleting}
        onCancel={() => setShowDeleteModal(false)}
        onConfirm={handleDelete}
        title={`Supprimer ${seminaristeToDelete?.nom ?? ""} ${seminaristeToDelete?.prenom ?? ""} ?`}
        description={`Le séminariste ${seminaristeToDelete?.matricule ?? ""} sera supprimé de la liste.`}
        confirmLabel={deleting ? "Suppression…" : "Supprimer"}
      />
    </>
  );
}
