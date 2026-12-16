// PDF de la fiche médicale complète, construit UNIQUEMENT à partir de GET /sante/patients/{matricule}/fiche-medicale/export
// (l'appel est tracé côté serveur) : alertes d'abord, parent à prévenir, séjour, puis toutes les consultations.
import type { jsPDF } from "jspdf"

import type { Consultation, FicheMedicale } from "./api"
import { MENTION_SANTE } from "./consultation-pdf"
import { chargerGabarit, creerDocument, type RessourcesGabarit } from "./documents/gabarit"
import { photoEnJpeg } from "./documents/images"
import { EDITION } from "./edition"
import { formatDate } from "./format"
import { etatSante } from "./seminariste-sante"

export interface DonneesFicheMedicale {
  fiche: FicheMedicale
  consultations: Consultation[]
}

const texteSante = (valeur: string | null, neant: string) =>
  ({ alerte: valeur ?? "", neant, inconnu: "Non renseigné : à demander au parent" })[etatSante(valeur)]

/** Pure : `ressources` = polices et logo déjà chargés ; `photo` = data URL JPEG. */
export function ficheMedicalePDF(
  { fiche, consultations }: DonneesFicheMedicale, ressources: RessourcesGabarit, photo: string | null = null, genereLe = new Date(),
): jsPDF {
  const { patient: p, informations_medicales: infos } = fiche
  const d = creerDocument({
    titre: "Fiche médicale",
    sousTitre: `${p.nom_prenoms} · ${p.matricule}`,
    edition: `Séminaire An-Nour ${EDITION.version} · ${EDITION.dates}`,
    mention: MENTION_SANTE,
    genereLe,
    photo,
  }, ressources)

  d.encadre("Allergies", texteSante(infos.allergies, "Aucune allergie signalée"), etatSante(infos.allergies) === "alerte")
  d.encadre("Antécédents médicaux", texteSante(infos.antecedents_medicaux, "Aucun antécédent signalé"), etatSante(infos.antecedents_medicaux) === "alerte")
  d.avance(4)

  d.section("Séminariste")
  d.champs([
    ["Nom et prénoms", p.nom_prenoms],
    ["Parent à prévenir", infos.contact_parent],
    ["Sexe", p.sexe === "F" ? "Féminin" : p.sexe === "M" ? "Masculin" : p.sexe],
    p.date_naissance ? ["Date de naissance", `${formatDate(p.date_naissance)} (${p.age} ans)`] : ["Âge", `${p.age} ans`],
    ["Dortoir", p.dortoir ?? p.dortoir_code],
    ["Niveau du séminaire", p.niveau || "Non attribué"],
    ["Matricule", p.matricule],
    ["Niveau scolaire", p.niveau_scolaire],
  ])

  if (consultations.length === 0) {
    d.section("Consultations")
    d.texte("Historique", "Aucune consultation enregistrée.")
  }
  consultations.forEach((c, i) => {
    d.section(`Consultation ${consultations.length - i} / ${consultations.length} · ${formatDate(c.date_consultation, true)}`)
    d.champs([["Médecin responsable", c.medecin_responsable], ["Dernière modification", formatDate(c.updated_at, true)]])
    d.texte("Motif de la consultation", c.motif_consultation)
    d.texte("Observations / diagnostic", c.observations_diagnostic)
    d.texte("Traitement prescrit", c.traitement_prescrit)
    if (c.notes_medicales_supplementaires?.trim()) d.texte("Notes médicales supplémentaires", c.notes_medicales_supplementaires)
    d.avance(2)
  })
  return d.terminer()
}

export async function exportFicheMedicalePdf(donnees: DonneesFicheMedicale): Promise<void> {
  const { photo_url, matricule } = donnees.fiche.patient
  const [ressources, photo] = await Promise.all([chargerGabarit(), photo_url ? photoEnJpeg(photo_url) : null])
  ficheMedicalePDF(donnees, ressources, photo).save(`Fiche-medicale-${matricule}.pdf`)
}
