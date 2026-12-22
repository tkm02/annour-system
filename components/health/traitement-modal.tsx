"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Ban, PackageCheck, Undo2 } from "lucide-react"
import { toast } from "sonner"

import { FormDialog } from "@/components/common/form-dialog"
import Field from "@/components/common/field"
import { ErrorState, LoadingState, errorText } from "@/components/common/states"
import { StatusBadge } from "@/components/common/status-badge"
import DossierSante, { BandeauVital, type InfosVitales } from "@/components/health/dossier-sante"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/contexts/auth-context"
import { santeApi, type PatientTraitement, type PriseMedicament, type TraitementApporte } from "@/lib/api"
import { formatDate } from "@/lib/format"
import { TYPE_PATIENT_LABELS, typePatient } from "@/lib/patient"
import {
  ETATS, STATUTS, grilleTraitement, heureCourte, libelleForme, libelleMoment, nomComplet, periode, peutEcrireMedicaments,
  resumePosologie,
} from "@/lib/traitements"

type Action = { type: "arret" } | { type: "restitution" } | { type: "annulation"; prise: PriseMedicament }

const aujourdhuiUtc = () => new Date().toISOString().slice(0, 10)

function LignePrise({ prise, peutAnnuler, onAnnuler }: { prise: PriseMedicament; peutAnnuler: boolean; onAnnuler: () => void }) {
  const etat = ETATS[prise.statut]
  return (
    <li className="flex flex-wrap items-start justify-between gap-2 py-2">
      <div className="min-w-0 text-sm">
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-medium">
            {formatDate(prise.jour)}{prise.moment ? ` · ${libelleMoment(prise.moment)}` : ""} · {heureCourte(prise.administree_le)}
          </span>
          <StatusBadge tone={prise.annulee ? "neutral" : etat.ton}>{prise.annulee ? `Annulée (${etat.libelle.toLowerCase()})` : etat.libelle}</StatusBadge>
        </p>
        <p className="text-muted-foreground">
          Par {prise.par_nom}{prise.saisie_differee ? " · saisie différée" : ""}{prise.motif ? ` · motif : ${prise.motif}` : ""}
          {prise.observation ? ` · ${prise.observation}` : ""}
        </p>
        {prise.annulee && (
          <p className="text-muted-foreground">Annulée par {prise.annulee_par ?? "—"} le {formatDate(prise.annulee_le, true)} : {prise.motif_annulation}</p>
        )}
      </div>
      {peutAnnuler && !prise.annulee && (
        <Button size="sm" variant="outline" className="gap-1.5" onClick={onAnnuler}
          aria-label={`Annuler la prise du ${formatDate(prise.jour)}${prise.moment ? ` ${libelleMoment(prise.moment)}` : ""}`}>
          <Undo2 className="h-4 w-4" aria-hidden="true" />Annuler
        </Button>
      )}
    </li>
  )
}

/**
 * Médicament apporté (2026-12-21) : posologie, grille des prises, historique complet (annulées comprises). Actions de la
 * commission Santé seule (D4) : annuler une prise, arrêter, noter la restitution. Aucune suppression.
 */
export default function TraitementModal({ traitementId, infos, patientInfo, onClose, onChanged }: {
  traitementId: string | null
  /** Patient lu dans la liste (nom, groupe, allergies) quand la fenêtre est ouverte depuis la liste */
  patientInfo?: PatientTraitement | null
  /** Allergies et antécédents à rappeler en tête (fiche déjà ouverte) */
  infos?: InfosVitales | null
  onClose: () => void
  onChanged?: () => void
}) {
  const { user } = useAuth()
  const peutEcrire = peutEcrireMedicaments(user?.role)
  const [t, setT] = useState<TraitementApporte | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [action, setAction] = useState<Action | null>(null)
  const [motif, setMotif] = useState("")
  const [remisA, setRemisA] = useState("")
  const [reste, setReste] = useState("")
  const [envoi, setEnvoi] = useState(false)
  const derniere = useRef(0)

  const load = useCallback(async () => {
    const requete = ++derniere.current
    if (!traitementId) return
    setError(null)
    try {
      const lu = await santeApi.getTraitement(traitementId)
      if (requete === derniere.current) setT(lu)
    } catch (err) {
      if (requete === derniere.current) setError(errorText(err, "Médicament indisponible"))
    }
  }, [traitementId])

  useEffect(() => {
    setT(null)
    setAction(null)
    load()
  }, [load])

  const ouvrir = (a: Action) => {
    setMotif("")
    setRemisA("")
    setReste("")
    setAction(a)
  }

  const envoyer = async () => {
    if (!t || !action) return
    setEnvoi(true)
    try {
      if (action.type === "arret") await santeApi.arreterTraitement(t.id, motif.trim())
      else if (action.type === "restitution") await santeApi.restituerTraitement(t.id, { remis_a: remisA.trim(), quantite_restante: reste.trim() || null })
      else await santeApi.annulerPrise(action.prise.id, motif.trim())
      toast.success(action.type === "arret" ? "Médicament arrêté" : action.type === "restitution" ? "Restitution enregistrée" : "Prise annulée")
      setAction(null)
      await load()
      onChanged?.()
    } catch (err) {
      toast.error(errorText(err, "Enregistrement impossible"))
    } finally {
      setEnvoi(false)
    }
  }

  const statut = t ? STATUTS[t.statut] : null
  const grille = t ? grilleTraitement(t, aujourdhuiUtc()) : []
  const prises = [...(t?.prises ?? [])].reverse()
  const patient = patientInfo ?? t?.patient_info

  const pied = t && peutEcrire ? (
    <>
      {!t.restitue_le && (
        <Button variant="outline" className="gap-2" onClick={() => ouvrir({ type: "restitution" })}>
          <PackageCheck className="h-4 w-4" aria-hidden="true" />Noter la restitution
        </Button>
      )}
      {t.statut !== "arrete" && (
        <Button variant="outline" className="gap-2" onClick={() => ouvrir({ type: "arret" })}>
          <Ban className="h-4 w-4" aria-hidden="true" />Arrêter
        </Button>
      )}
    </>
  ) : undefined

  return (
    <DossierSante
      open={!!traitementId}
      onRequestClose={() => { if (!envoi) onClose() }}
      titre={t ? nomComplet(t) : "Médicament"}
      description={t ? [libelleForme(t.forme), patient?.nom_prenoms, t.patient, TYPE_PATIENT_LABELS[typePatient(t.type_patient)]].filter(Boolean).join(" · ") : ""}
      entete={infos ? <BandeauVital infos={infos} /> : undefined}
      pied={pied}
    >
      {error ? <ErrorState message={error} onRetry={load} /> : !t || !statut ? <LoadingState /> : (
        <>
          <section aria-labelledby="traitement-posologie" className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 id="traitement-posologie" className="font-semibold">Posologie</h3>
              <StatusBadge tone={statut.ton}>{statut.libelle}</StatusBadge>
              {t.prises_manquees > 0 && <StatusBadge tone="danger">{t.prises_manquees} prise(s) manquée(s)</StatusBadge>}
            </div>
            <p className="text-sm">{resumePosologie(t)} · {periode(t)}</p>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              {([
                ...(!infos && patient ? [["Allergies", patient.allergies?.trim() || "Non renseigné"], ["Groupe", patient.groupe]] : []),
                ["Gardé par", t.garde === "infirmerie" ? "L'infirmerie" : "Le patient"],
                ["Ordonnance", t.ordonnance_presentee ? "Présentée" : "Non présentée"],
                ["Quantité remise", t.quantite_remise ?? "—"],
                ["Enregistré par", `${t.saisi_par} le ${formatDate(t.created_at, true)}`],
                ...(t.modifie_par ? [["Modifié par", t.modifie_par]] : []),
                ...(t.motif_arret ? [["Arrêt", `${t.motif_arret} (${t.arrete_par ?? "—"}, ${formatDate(t.arrete_le, true)})`]] : []),
                ...(t.restitue_le ? [["Restitution", `${formatDate(t.restitue_le, true)} à ${t.restitue_a ?? "—"}${t.quantite_restante ? ` · reste : ${t.quantite_restante}` : ""}`]] : []),
              ] as [string, string][]).map(([libelle, valeur]) => (
                <div key={libelle} className="min-w-0">
                  <dt className="text-muted-foreground">{libelle}</dt>
                  <dd className="break-words">{valeur}</dd>
                </div>
              ))}
            </dl>
          </section>

          {grille.length > 0 && (
            <section aria-labelledby="traitement-grille" className="space-y-2 border-t border-border pt-4">
              <h3 id="traitement-grille" className="font-semibold">Prises par jour</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Prises par jour et par moment, du plus récent au plus ancien</caption>
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th scope="col" className="py-1 pr-3 font-medium">Jour</th>
                      {t.moments.map((m) => <th key={m} scope="col" className="py-1 pr-3 font-medium">{libelleMoment(m)}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {grille.map((ligne) => (
                      <tr key={ligne.jour} className="border-t border-border">
                        <th scope="row" className="whitespace-nowrap py-1.5 pr-3 font-medium">{formatDate(ligne.jour)}</th>
                        {ligne.cases.map((c) => (
                          <td key={c.moment} className="py-1.5 pr-3">
                            <StatusBadge tone={ETATS[c.etat].ton}>
                              {ETATS[c.etat].libelle}{c.prise ? ` ${heureCourte(c.prise.administree_le)}` : ""}
                            </StatusBadge>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section aria-labelledby="traitement-historique" className="space-y-2 border-t border-border pt-4">
            <h3 id="traitement-historique" className="font-semibold">Historique des prises ({prises.length})</h3>
            {prises.length === 0 ? <p className="text-sm text-muted-foreground">Aucune prise notée.</p> : (
              <ul role="list" className="divide-y divide-border">
                {prises.map((p) => (
                  <LignePrise key={p.id} prise={p} peutAnnuler={peutEcrire} onAnnuler={() => ouvrir({ type: "annulation", prise: p })} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <FormDialog
        open={action?.type === "arret" || action?.type === "annulation"}
        onOpenChange={(o) => { if (!o) setAction(null) }}
        icon={action?.type === "arret" ? Ban : Undo2}
        tone="danger"
        title={action?.type === "arret" ? "Arrêter ce médicament" : "Annuler cette prise"}
        subtitle={action?.type === "arret" ? "Plus aucune prise ne sera attendue. Rien n'est supprimé."
          : "La prise reste visible dans l'historique, marquée annulée."}
        submitLabel={action?.type === "arret" ? "Arrêter" : "Annuler la prise"}
        onSubmit={envoyer}
        submitting={envoi}
        dirty={motif.trim() !== ""}
        submitDisabled={motif.trim().length < 2}
      >
        <Field id="traitement-motif" label="Motif">
          {(props) => <Textarea {...props} value={motif} maxLength={300} rows={3} onChange={(e) => setMotif(e.target.value)} />}
        </Field>
      </FormDialog>

      <FormDialog
        open={action?.type === "restitution"}
        onOpenChange={(o) => { if (!o) setAction(null) }}
        icon={PackageCheck}
        title="Noter la restitution"
        subtitle="Le reste du médicament est remis au parent ou au patient ; un médicament en cours est arrêté."
        submitLabel="Enregistrer"
        onSubmit={envoyer}
        submitting={envoi}
        dirty={remisA.trim() !== "" || reste.trim() !== ""}
        submitDisabled={remisA.trim().length < 2}
      >
        <div className="space-y-4">
          <Field id="traitement-remis-a" label="Remis à" hint="Nom et qualité, ex. « Parent : Mme Fictive »">
            {(props) => <Input {...props} value={remisA} maxLength={120} onChange={(e) => setRemisA(e.target.value)} />}
          </Field>
          <Field id="traitement-reste" label="Quantité restante" optional>
            {(props) => <Input {...props} value={reste} maxLength={120} onChange={(e) => setReste(e.target.value)} />}
          </Field>
        </div>
      </FormDialog>
    </DossierSante>
  )
}
