"use client"

import type React from "react"
import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import AbandonConfirm from "@/components/common/abandon-confirm"
import { errorText } from "@/components/common/states"
import ConsultationFields from "@/components/health/consultation-fields"
import DossierSante, { BandeauVital, type InfosVitales } from "@/components/health/dossier-sante"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/contexts/auth-context"
import { isAdministration } from "@/lib/roles"
import { ApiError, santeApi } from "@/lib/api"
import { buildConsultation, validateConsultation, type ConsultationFormValues, type Errors } from "@/lib/consultation-form"
import { nowLocalInput } from "@/lib/format"
import { saisieModifiee } from "@/lib/saisie"

const empty = (): ConsultationFormValues => ({
  date_consultation: nowLocalInput(),
  motif_consultation: "",
  observations_diagnostic: "",
  traitement_prescrit: "",
  notes_medicales_supplementaires: "",
  medecin_responsable_id: "",
})

/** F-S4 : nouvelle consultation, allergies et antécédents rappelés pendant la prescription. Un admin doit désigner le médecin ; un utilisateur « sante » l'est par défaut. */
export default function AddConsultationModal({ patient, onClose, onCreated }: {
  patient: { matricule: string; nom: string; infos: InfosVitales } | null
  onClose: () => void
  onCreated: () => void
}) {
  const { user } = useAuth()
  const isAdmin = isAdministration(user?.role)
  const [values, setValues] = useState<ConsultationFormValues>(empty)
  const [initial, setInitial] = useState<ConsultationFormValues>(values)
  const [abandon, setAbandon] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const matricule = patient?.matricule
  useEffect(() => {
    if (matricule) {
      const vide = empty()
      setInitial(vide)
      setValues(vide)
      setErrors({})
      setAbandon(false)
    }
  }, [matricule])

  const requestClose = () => {
    if (saving) return
    if (saisieModifiee(initial, values)) setAbandon(true)
    else onClose()
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!patient) return
    const local = validateConsultation(values, isAdmin)
    setErrors(local)
    if (Object.keys(local).length) return
    setSaving(true)
    try {
      await santeApi.createConsultation(patient.matricule, buildConsultation(values, isAdmin))
      toast.success("Consultation enregistrée")
      onCreated()
      onClose()
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        const mapped: Errors = {}
        for (const [path, msg] of Object.entries(err.fieldErrors)) mapped[path.split(".").pop() || "_form"] = msg
        setErrors(mapped)
      } else {
        setErrors({ _form: errorText(err, "Enregistrement impossible") })
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <DossierSante
      open={!!patient}
      onRequestClose={requestClose}
      titre="Nouvelle consultation"
      description={patient ? `${patient.nom} — ${patient.matricule}` : ""}
      entete={patient && <BandeauVital infos={patient.infos} />}
      pied={<>
        <Button type="button" variant="outline" onClick={requestClose} disabled={saving}>Annuler</Button>
        <Button type="submit" form="new-consultation-form" disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}Enregistrer
        </Button>
      </>}
    >
      <form id="new-consultation-form" onSubmit={submit} className="space-y-4" noValidate>
        <ConsultationFields idPrefix="new-consultation" values={values} errors={errors} showMedecin={isAdmin}
          onChange={(field, value) => setValues((v) => ({ ...v, [field]: value }))} />
        {errors._form && <p className="text-sm text-destructive whitespace-pre-line" role="alert">{errors._form}</p>}
      </form>
      <AbandonConfirm open={abandon} onCancel={() => setAbandon(false)} onAbandon={() => { setAbandon(false); onClose() }} />
    </DossierSante>
  )
}
