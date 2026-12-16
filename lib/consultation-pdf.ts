// F-S6 : PDF de la fiche de consultation, construit UNIQUEMENT à partir de GET /sante/consultations/{id}/export
// (l'appel est tracé côté serveur). Sections de la maquette : informations générales, consultation,
// informations médicales complémentaires. Mise en page : gabarit commun (lib/documents/gabarit.ts).
import type { jsPDF } from "jspdf"

import type { Consultation, FicheMedicale } from "./api"
import { chargerGabarit, creerDocument, type RessourcesGabarit } from "./documents/gabarit"
import { EDITION } from "./edition"
import { formatDate } from "./format"

export interface DonneesConsultation {
  fiche: FicheMedicale
  consultation: Consultation
}

const SEXES: Record<string, string> = { M: "Masculin", F: "Féminin" }

export const MENTION_SANTE = "Document médical confidentiel : accès réservé à l'équipe santé."

/** Pure : `ressources` = polices et logo déjà chargés. */
export function consultationPDF(
  { fiche, consultation }: DonneesConsultation, ressources: RessourcesGabarit, genereLe = new Date(),
): jsPDF {
  const { patient: p, informations_medicales: infos } = fiche
  const d = creerDocument({
    titre: "Fiche de consultation médicale",
    sousTitre: `${p.nom_prenoms} · ${p.matricule}`,
    edition: `Séminaire An-Nour ${EDITION.version} · ${EDITION.dates}`,
    mention: MENTION_SANTE,
    genereLe,
  }, ressources)

  d.section("Informations générales")
  d.champs([
    ["Nom et prénoms", p.nom_prenoms],
    ["Matricule", p.matricule],
    ["Sexe", SEXES[p.sexe] ?? p.sexe],
    p.date_naissance
      ? ["Date de naissance", `${formatDate(p.date_naissance)} (${p.age} ans)`]
      : ["Âge", `${p.age} ans`],
    ["Niveau du séminaire", p.niveau || "Non attribué"],
    ["Niveau scolaire", p.niveau_scolaire],
    ["Dortoir", p.dortoir ?? p.dortoir_code],
    ["Contact du parent", infos.contact_parent],
  ])

  d.section("Consultation")
  d.champs([
    ["Date", formatDate(consultation.date_consultation, true)],
    ["Médecin responsable", consultation.medecin_responsable],
  ])
  d.texte("Motif de la consultation", consultation.motif_consultation)
  d.texte("Observations / diagnostic", consultation.observations_diagnostic)
  d.texte("Traitement prescrit", consultation.traitement_prescrit)
  d.texte("Notes médicales supplémentaires", consultation.notes_medicales_supplementaires)

  d.section("Informations médicales complémentaires")
  d.texte("Allergies", infos.allergies)
  d.texte("Antécédents médicaux", infos.antecedents_medicaux)

  return d.terminer()
}

export async function exportConsultationPdf(donnees: DonneesConsultation): Promise<void> {
  const doc = consultationPDF(donnees, await chargerGabarit())
  doc.save(`Consultation-${donnees.fiche.patient.matricule}-${donnees.consultation.date_consultation.slice(0, 10)}.pdf`)
}
