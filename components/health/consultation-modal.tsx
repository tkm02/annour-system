"use client"

import type React from "react"
import { useCallback, useEffect, useRef, useState } from "react"
import { FileDown, FileHeart, Loader2, Pencil } from "lucide-react"
import { toast } from "sonner"

import AbandonConfirm from "@/components/common/abandon-confirm"
import { ErrorState, LoadingState, errorText } from "@/components/common/states"
import ConsultationFields from "@/components/health/consultation-fields"
import DossierSante, { BandeauVital, NON_RENSEIGNE } from "@/components/health/dossier-sante"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/contexts/auth-context"
import { isAdministration } from "@/lib/roles"
import { santeApi, type Consultation, type FicheMedicale } from "@/lib/api"
import { diffConsultation, validateConsultation, type ConsultationFormValues, type Errors } from "@/lib/consultation-form"
import { exportConsultationPdf } from "@/lib/consultation-pdf"
import { formatDate, isoToLocalInput } from "@/lib/format"
import { saisieModifiee } from "@/lib/saisie"

const toForm = (c: Consultation): ConsultationFormValues => ({
  date_consultation: isoToLocalInput(c.date_consultation),
  motif_consultation: c.motif_consultation,
  observations_diagnostic: c.observations_diagnostic,
  traitement_prescrit: c.traitement_prescrit,
  notes_medicales_supplementaires: c.notes_medicales_supplementaires ?? "",
  medecin_responsable_id: c.medecin_responsable_id,
})

/**
 * F-S5 / F-S6 : détail, modification (patient inchangé, aucune suppression) et PDF depuis l'export tracé.
 * Les allergies et antécédents sont toujours rappelés en tête : fournis par la fiche déjà ouverte (`fiche`), sinon lus
 * dans la fiche du patient (lecture tracée par l'API, comme toute ouverture de fiche).
 */
export default function ConsultationModal({ consultationId, fiche, onClose, onChanged, onOpenFiche }: {
  consultationId: string | null
  fiche?: FicheMedicale | null
  onClose: () => void
  onChanged?: () => void
  /** Ouvre la fiche médicale du patient (absent quand la consultation est déjà ouverte depuis la fiche) */
  onOpenFiche?: (matricule: string) => void
}) {
  const { user } = useAuth()
  const isAdmin = isAdministration(user?.role)
  const [consultation, setConsultation] = useState<Consultation | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [values, setValues] = useState<ConsultationFormValues | null>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  // Saisie en cours au moment de fermer (« fermer ») ou d'annuler la modification (« annuler »)
  const [abandon, setAbandon] = useState<"fermer" | "annuler" | null>(null)
  const [ficheLue, setFicheLue] = useState<FicheMedicale | null>(null)
  const [ficheErreur, setFicheErreur] = useState(false)
  // F-20 : seule la dernière requête met à jour le détail (une réponse d'une consultation précédente est ignorée)
  const lastRequest = useRef(0)

  const load = useCallback(async () => {
    const request = ++lastRequest.current
    if (!consultationId) return
    setConsultation(null)
    setError(null)
    setEditing(false)
    try {
      const data = await santeApi.getConsultation(consultationId)
      if (request === lastRequest.current) setConsultation(data)
    } catch (err) {
      if (request === lastRequest.current) setError(errorText(err, "Consultation introuvable"))
    }
  }, [consultationId])

  useEffect(() => {
    load()
  }, [load])

  const matricule = consultation?.matricule
  const ficheFournie = !!fiche
  const loadFiche = useCallback(async () => {
    setFicheLue(null)
    setFicheErreur(false)
    if (!matricule || ficheFournie) return
    const request = lastRequest.current
    try {
      const data = await santeApi.getFiche(matricule)
      if (request === lastRequest.current) setFicheLue(data)
    } catch {
      if (request === lastRequest.current) setFicheErreur(true)
    }
  }, [matricule, ficheFournie])

  useEffect(() => {
    loadFiche()
  }, [loadFiche])

  const modifiee = editing && !!consultation && !!values && saisieModifiee(toForm(consultation), values)
  const requestClose = () => {
    if (saving) return
    if (modifiee) setAbandon("fermer")
    else onClose()
  }
  const requestCancelEdit = () => {
    if (modifiee) setAbandon("annuler")
    else setEditing(false)
  }
  const confirmAbandon = () => {
    setEditing(false)
    setAbandon(null)
    if (abandon === "fermer") onClose()
  }

  const startEdit = () => {
    if (!consultation) return
    setValues(toForm(consultation))
    setErrors({})
    setEditing(true)
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!consultation || !values) return
    const local = validateConsultation(values, false)
    setErrors(local)
    if (Object.keys(local).length) return
    const update = diffConsultation(consultation, values, isAdmin)
    if (Object.keys(update).length === 0) {
      setEditing(false)
      return
    }
    setSaving(true)
    try {
      setConsultation(await santeApi.updateConsultation(consultation.id, update))
      setEditing(false)
      toast.success("Consultation modifiée")
      onChanged?.()
    } catch (err) {
      setErrors({ _form: errorText(err, "Modification impossible") })
    } finally {
      setSaving(false)
    }
  }

  const exportPdf = async () => {
    if (!consultation) return
    setExporting(true)
    try {
      // Données exclusivement issues de l'export tracé côté serveur
      await exportConsultationPdf(await santeApi.exportConsultation(consultation.id))
    } catch (err) {
      toast.error(errorText(err, "Export impossible"))
    } finally {
      setExporting(false)
    }
  }

  const dossier = fiche ?? ficheLue
  // `key` : sans elles, React recycle « Modifier » en « Enregistrer » pendant le clic, qui envoie alors le formulaire
  const pied = !consultation || error ? undefined : editing ? (
    <>
      <Button key="annuler" type="button" variant="outline" onClick={requestCancelEdit} disabled={saving}>Annuler</Button>
      <Button key="enregistrer" type="submit" form="edit-consultation-form" disabled={saving}>
        {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}Enregistrer
      </Button>
    </>
  ) : (
    <>
      {onOpenFiche && (
        <Button key="fiche" variant="outline" className="gap-2" onClick={() => onOpenFiche(consultation.matricule)}>
          <FileHeart className="h-4 w-4" aria-hidden="true" />Ouvrir la fiche médicale
        </Button>
      )}
      <Button key="modifier" type="button" variant="outline" className="gap-2" onClick={startEdit}><Pencil className="h-4 w-4" aria-hidden="true" />Modifier</Button>
      <Button key="pdf" className="gap-2" onClick={exportPdf} disabled={exporting}>
        {exporting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileDown className="h-4 w-4" aria-hidden="true" />}PDF de la consultation
      </Button>
    </>
  )

  return (
    <DossierSante
      open={!!consultationId}
      onRequestClose={requestClose}
      titre={editing ? "Modifier la consultation" : "Consultation"}
      description={consultation
        ? `${dossier ? `${dossier.patient.nom_prenoms} — ` : ""}${consultation.matricule} — ${formatDate(consultation.date_consultation, true)}`
        : "Chargement"}
      entete={consultation && (dossier ? <BandeauVital infos={dossier.informations_medicales} /> : ficheErreur ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-destructive" role="alert">
          Allergies et antécédents indisponibles.
          <Button type="button" size="sm" variant="outline" onClick={loadFiche}>Réessayer</Button>
        </p>
      ) : <p className="text-sm text-muted-foreground" role="status">Chargement des allergies et antécédents…</p>)}
      pied={pied}
    >
      {error ? <ErrorState message={error} onRetry={load} /> : !consultation ? <LoadingState /> : editing && values ? (
        <form id="edit-consultation-form" onSubmit={save} className="space-y-4" noValidate>
          <ConsultationFields idPrefix="edit-consultation" values={values} errors={errors} showMedecin={isAdmin}
            onChange={(field, value) => setValues((v) => (v ? { ...v, [field]: value } : v))} />
          {errors._form && <p className="text-sm text-destructive whitespace-pre-line" role="alert">{errors._form}</p>}
        </form>
      ) : (
        <div className="space-y-4 text-sm">
          <dl className="space-y-4">
            {([
              ["Médecin responsable", consultation.medecin_responsable ?? NON_RENSEIGNE],
              ["Motif de la consultation", consultation.motif_consultation],
              ["Observations / diagnostic", consultation.observations_diagnostic],
              ["Traitement prescrit", consultation.traitement_prescrit],
              ["Notes médicales supplémentaires", consultation.notes_medicales_supplementaires || NON_RENSEIGNE],
            ] as const).map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="whitespace-pre-line break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-muted-foreground">
            Saisie par {consultation.created_by} le {formatDate(consultation.created_at, true)} · modifiée le {formatDate(consultation.updated_at, true)}.
            L&apos;historique médical est conservé : aucune suppression possible.
          </p>
        </div>
      )}
      <AbandonConfirm open={!!abandon} onCancel={() => setAbandon(null)} onAbandon={confirmAbandon} />
    </DossierSante>
  )
}
