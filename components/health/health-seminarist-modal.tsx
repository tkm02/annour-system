"use client"

import type React from "react"
import { useCallback, useEffect, useRef, useState } from "react"
import { ClipboardList, FileDown, Loader2, Pencil, Plus } from "lucide-react"
import { toast } from "sonner"

import AbandonConfirm from "@/components/common/abandon-confirm"
import Pager from "@/components/common/pager"
import { EmptyState, ErrorState, LoadingState, errorText } from "@/components/common/states"
import Field from "@/components/common/field"
import AddConsultationModal from "@/components/health/add-consultation-modal"
import ConsultationModal from "@/components/health/consultation-modal"
import DossierSante, { BandeauVital, NON_RENSEIGNE, ParentAPrevenir } from "@/components/health/dossier-sante"
import MedicamentsPatient from "@/components/health/medicaments-patient"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { santeApi, type Consultation, type FicheMedicale } from "@/lib/api"
import { diffInformations, type InfosFormValues } from "@/lib/consultation-form"
import { exportFicheMedicalePdf } from "@/lib/fiche-medicale-pdf"
import { formatDate } from "@/lib/format"
import { TYPE_PATIENT_LABELS, champsSejour, estSeminariste, etatCivil, typePatient } from "@/lib/patient"
import { saisieModifiee } from "@/lib/saisie"

const LIMIT = 10

const INFOS_FORM = "fiche-infos-form"

const valeursInitiales = (fiche: FicheMedicale): InfosFormValues => ({
  contact_parent: fiche.informations_medicales.contact_parent ?? "",
  allergies: fiche.informations_medicales.allergies ?? "",
  antecedents_medicaux: fiche.informations_medicales.antecedents_medicaux ?? "",
  date_naissance: fiche.patient.date_naissance ?? "",
})

/** Informations médicales : les boutons sont dans le pied de la fiche, toujours visibles (`form` = INFOS_FORM). */
function InfosForm({ fiche, onSaved, onCancel, onDirtyChange, onSavingChange }: {
  fiche: FicheMedicale
  onSaved: (f: FicheMedicale) => void
  onCancel: () => void
  onDirtyChange: (dirty: boolean) => void
  onSavingChange: (saving: boolean) => void
}) {
  const [values, setValues] = useState<InfosFormValues>(() => valeursInitiales(fiche))
  const [error, setError] = useState<string | null>(null)
  const [champErreur, setChampErreur] = useState<keyof InfosFormValues | null>(null)
  const formulaire = useRef<HTMLFormElement>(null)
  const set = (field: keyof InfosFormValues, value: string) => {
    const suivantes = { ...values, [field]: value }
    setValues(suivantes)
    onDirtyChange(saisieModifiee(valeursInitiales(fiche), suivantes))
    if (champErreur === field) { setChampErreur(null); setError(null) }
  }

  // Le formulaire s'ouvre depuis le pied de la fenêtre : on y amène l'écran et le curseur
  useEffect(() => {
    formulaire.current?.querySelector("input")?.focus()
  }, [])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const { update, error: problem, champ } = diffInformations(
      { ...fiche.informations_medicales, date_naissance: fiche.patient.date_naissance },
      values,
    )
    if (problem) {
      if (problem === "Aucune modification") { onCancel(); return }
      setError(problem)
      setChampErreur(champ ?? null)
      if (champ) formulaire.current?.querySelector<HTMLElement>(`[name="${champ}"]`)?.focus()
      return
    }
    setError(null)
    onSavingChange(true)
    try {
      onSaved(await santeApi.updateInformations(fiche.patient.matricule, update))
      toast.success("Informations médicales mises à jour")
    } catch (err) {
      setError(errorText(err, "Mise à jour impossible"))
    } finally {
      onSavingChange(false)
    }
  }

  const erreurDe = (champ: keyof InfosFormValues) => (champErreur === champ ? error ?? undefined : undefined)

  return (
    <form id={INFOS_FORM} ref={formulaire} onSubmit={submit} className="space-y-3" noValidate>
      <Field id="infos-contact" label="Parent à prévenir (téléphone) *" error={erreurDe("contact_parent")}>
        {(p) => <Input {...p} name="contact_parent" type="tel" maxLength={30} value={values.contact_parent} onChange={(e) => set("contact_parent", e.target.value)} />}
      </Field>
      <Field id="infos-allergies" label="Allergies" hint="Écrire « RAS » s'il n'y en a pas. Vide : non renseigné.">
        {(p) => <Textarea {...p} rows={2} maxLength={2000} value={values.allergies} onChange={(e) => set("allergies", e.target.value)} />}
      </Field>
      <Field id="infos-antecedents" label="Antécédents médicaux" hint="Écrire « Néant » s'il n'y en a pas. Vide : non renseigné.">
        {(p) => <Textarea {...p} rows={2} maxLength={2000} value={values.antecedents_medicaux} onChange={(e) => set("antecedents_medicaux", e.target.value)} />}
      </Field>
      <Field id="infos-naissance" label="Date de naissance">
        {(p) => <Input {...p} type="date" max={new Date().toISOString().slice(0, 10)} value={values.date_naissance} onChange={(e) => set("date_naissance", e.target.value)} />}
      </Field>
      {error && !champErreur && <p className="text-sm text-destructive" role="alert">{error}</p>}
    </form>
  )
}

/**
 * F-S2 / F-S3 / F-S4 : fiche médicale du patient, informations médicales et historique des consultations.
 * `matricule` : celui d'un séminariste, ou la référence du badge d'un membre du CO ou d'un formateur (informations
 * médicales alors en lecture seule : celles du recensement CO, aucune pour un formateur).
 */
export default function HealthSeminaristModal({ matricule, onClose }: { matricule: string | null; onClose: () => void }) {
  const [fiche, setFiche] = useState<FicheMedicale | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editingInfos, setEditingInfos] = useState(false)
  const [infosModifiees, setInfosModifiees] = useState(false)
  const [savingInfos, setSavingInfos] = useState(false)
  // Saisie en cours au moment de fermer la fiche (« fermer ») ou d'annuler la modification (« annuler »)
  const [abandon, setAbandon] = useState<"fermer" | "annuler" | null>(null)
  const [consultations, setConsultations] = useState<Consultation[] | null>(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [consultError, setConsultError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  // F-18 : patient affiché et numéro de la dernière requête de chaque type ; une réponse arrivée après un changement
  // de patient ou de page (ou un rappel d'un patient précédent) est ignorée.
  const shownMatricule = useRef<string | null>(null)
  const ficheRequest = useRef(0)
  const consultRequest = useRef(0)

  const loadFiche = useCallback(async () => {
    if (matricule !== shownMatricule.current) return
    const request = ++ficheRequest.current
    if (!matricule) return
    setFiche(null)
    setError(null)
    setEditingInfos(false)
    setInfosModifiees(false)
    setSavingInfos(false)
    setAbandon(null)
    try {
      const data = await santeApi.getFiche(matricule)
      if (request === ficheRequest.current) setFiche(data)
    } catch (err) {
      if (request === ficheRequest.current) setError(errorText(err, "Fiche médicale indisponible"))
    }
  }, [matricule])

  const loadConsultations = useCallback(async () => {
    if (matricule !== shownMatricule.current) return
    const request = ++consultRequest.current
    if (!matricule) return
    setConsultError(null)
    try {
      const res = await santeApi.getPatientConsultations(matricule, page, LIMIT)
      if (request !== consultRequest.current) return
      setConsultations(res.data)
      setTotal(res.total)
    } catch (err) {
      if (request === consultRequest.current) setConsultError(errorText(err, "Historique indisponible"))
    }
  }, [matricule, page])

  useEffect(() => {
    // F-18 : rien du patient précédent ne reste affiché ni cliquable sous le nouveau
    shownMatricule.current = matricule
    setPage(1)
    setConsultations(null)
    setTotal(0)
    setConsultError(null)
    setSelected(null)
    setAdding(false)
    loadFiche()
  }, [matricule, loadFiche])

  useEffect(() => {
    loadConsultations()
  }, [loadConsultations])

  const exportPdf = async () => {
    if (!matricule) return
    setExporting(true)
    try {
      // Données exclusivement issues de l'export tracé côté serveur
      await exportFicheMedicalePdf(await santeApi.exportFiche(matricule))
    } catch (err) {
      toast.error(errorText(err, "Export de la fiche impossible"))
    } finally {
      setExporting(false)
    }
  }

  const fermerInfos = () => { setEditingInfos(false); setInfosModifiees(false) }
  const requestClose = () => {
    if (savingInfos) return
    if (editingInfos && infosModifiees) setAbandon("fermer")
    else onClose()
  }
  const requestCancelEdit = () => {
    if (infosModifiees) setAbandon("annuler")
    else fermerInfos()
  }
  const confirmAbandon = () => {
    const fermer = abandon === "fermer"
    setAbandon(null)
    fermerInfos()
    if (fermer) onClose()
  }

  // S-09 : la fiche reste affichée (et une modification en cours conservée) ; seuls le compteur et la liste changent
  const onConsultationCreated = () => {
    setFiche((f) => (f ? { ...f, nombre_consultations: f.nombre_consultations + 1 } : f))
    if (page === 1) loadConsultations()
    else setPage(1)
  }

  const p = fiche?.patient
  const infos = fiche?.informations_medicales

  // `key` : sans elles, React recycle « Modifier » en « Enregistrer » pendant le clic, qui envoie alors le formulaire
  const pied = !fiche ? undefined : editingInfos ? (
    <>
      <Button key="annuler" type="button" variant="outline" onClick={requestCancelEdit} disabled={savingInfos}>Annuler</Button>
      <Button key="enregistrer" type="submit" form={INFOS_FORM} disabled={savingInfos}>
        {savingInfos && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}Enregistrer
      </Button>
    </>
  ) : (
    <>
      <Button key="pdf" variant="outline" className="gap-2" onClick={exportPdf} disabled={exporting}>
        {exporting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileDown className="h-4 w-4" aria-hidden="true" />}Fiche complète (PDF)
      </Button>
      {estSeminariste(fiche.patient) && (
        <Button key="modifier" type="button" variant="outline" className="gap-2" onClick={() => setEditingInfos(true)}>
          <Pencil className="h-4 w-4" aria-hidden="true" /><span>Modifier<span className="max-sm:sr-only"> les informations</span></span>
        </Button>
      )}
      <Button key="ajouter" type="button" className="gap-2 max-sm:basis-full" onClick={() => setAdding(true)}><Plus className="h-4 w-4" aria-hidden="true" />Nouvelle consultation</Button>
    </>
  )

  return (
    <DossierSante
      open={!!matricule}
      onRequestClose={requestClose}
      large
      titre={p ? p.nom_prenoms : "Fiche médicale"}
      description={p ? [estSeminariste(p) ? "Fiche médicale" : `Fiche médicale · ${TYPE_PATIENT_LABELS[typePatient(p.type)]}`, p.matricule, etatCivil(p)].filter(Boolean).join(" · ") : matricule}
      photo={p ? { url: p.photo_url, sexe: p.sexe } : undefined}
      entete={infos && <BandeauVital infos={infos} />}
      pied={pied}
    >
      {error ? <ErrorState message={error} onRetry={loadFiche} /> : !fiche || !p || !infos ? <LoadingState /> : (
        <>
          {editingInfos ? (
            <section aria-labelledby="fiche-infos" className="space-y-3">
              <h3 id="fiche-infos" className="font-semibold">Modifier les informations médicales</h3>
              <InfosForm fiche={fiche} onCancel={fermerInfos} onDirtyChange={setInfosModifiees} onSavingChange={setSavingInfos}
                onSaved={(f) => { if (f.patient.matricule === shownMatricule.current) { setFiche(f); fermerInfos() } }} />
            </section>
          ) : estSeminariste(p) ? <ParentAPrevenir contact={infos.contact_parent} />
            : <ParentAPrevenir titre="Téléphone" contact={p.telephone} />}

          <section aria-labelledby="fiche-sejour" className="border-t border-border pt-4">
            <h3 id="fiche-sejour" className="font-semibold">Séjour</h3>
            <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
              {champsSejour(p).map(([libelle, valeur], i) => (
                <div key={libelle}>
                  <dt className="text-muted-foreground">{libelle}</dt>
                  <dd className={i === 0 ? "font-medium" : undefined}>{valeur || NON_RENSEIGNE}</dd>
                </div>
              ))}
            </dl>
          </section>

          {!editingInfos && <MedicamentsPatient key={p.matricule} fiche={fiche} />}

          <section aria-labelledby="fiche-consultations" className="space-y-3 border-t border-border pt-4">
            <div>
              <h3 id="fiche-consultations" className="font-semibold">Consultations ({fiche.nombre_consultations})</h3>
              {fiche.nombre_consultations > 1 && <p className="text-xs text-muted-foreground">De la plus récente à la plus ancienne</p>}
            </div>
            {consultError ? <ErrorState message={consultError} onRetry={loadConsultations} /> : !consultations ? <LoadingState /> : consultations.length === 0 ? (
              <EmptyState icon={ClipboardList} message="Aucune consultation." />
            ) : (
              <ul role="list" className="divide-y divide-border">
                {consultations.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => setSelected(c.id)} className="w-full min-w-0 rounded-md px-2 py-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70">
                      <p className="font-medium">{formatDate(c.date_consultation, true)} — {c.medecin_responsable ?? NON_RENSEIGNE}</p>
                      <p className="text-sm text-muted-foreground truncate">{c.motif_consultation}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {total > LIMIT && <Pager page={page} limit={LIMIT} total={total} onPageChange={setPage} />}
          </section>
        </>
      )}
      <AddConsultationModal
        patient={adding && p && infos ? { matricule: p.matricule, nom: p.nom_prenoms, infos } : null}
        onClose={() => setAdding(false)}
        onCreated={onConsultationCreated}
      />
      <ConsultationModal consultationId={selected} fiche={fiche} onClose={() => setSelected(null)} onChanged={loadConsultations} />
      <AbandonConfirm open={!!abandon} onCancel={() => setAbandon(null)} onAbandon={confirmAbandon} />
    </DossierSante>
  )
}
