// Patient du module Santé : séminariste, membre du CO ou formateur (API du 2026-12-21, scan du badge).
// Une API antérieure n'envoie pas le type : le patient est alors un séminariste.
import type { FicheMedicale } from "./api"
import { formatDate } from "./format"
import { niveauSeminaire } from "./niveaux"
import { qualiteLabel } from "./recensement-co"

export type TypePatient = "seminariste" | "co" | "formateur"
type Patient = FicheMedicale["patient"]

export const TYPE_PATIENT_LABELS: Record<TypePatient, string> = {
  seminariste: "Séminariste",
  co: "Membre du CO",
  formateur: "Formateur",
}

export const typePatient = (type: TypePatient | undefined): TypePatient => type ?? "seminariste"

/** Allergies, antécédents et contact du parent ne se modifient ici que pour un séminariste. */
export const estSeminariste = (p: Pick<Patient, "type">) => typePatient(p.type) === "seminariste"

const sexe = (valeur: string | null) => (valeur === "F" ? "Féminin" : valeur === "M" ? "Masculin" : valeur)

/** « 26 ans · Féminin », sans les données jamais recueillies (formateurs). */
export const etatCivil = (p: Pick<Patient, "age" | "sexe">) =>
  [p.age != null ? `${p.age} ans` : null, sexe(p.sexe)].filter(Boolean).join(" · ")

/** Identité complète pour les PDF : seulement les lignes qui concernent ce type de patient. */
export function champsIdentite(fiche: FicheMedicale): [string, string | null][] {
  const { patient: p, informations_medicales: infos } = fiche
  const naissance: [string, string | null] = p.date_naissance
    ? ["Date de naissance", `${formatDate(p.date_naissance)}${p.age != null ? ` (${p.age} ans)` : ""}`]
    : ["Âge", p.age != null ? `${p.age} ans` : null]
  if (typePatient(p.type) === "co") {
    return [
      ["Nom et prénoms", p.nom_prenoms], ["Téléphone", p.telephone ?? null], ["Sexe", sexe(p.sexe)], naissance,
      ["Commission", p.commission ?? null], ["Qualité", p.qualite ? qualiteLabel(p.qualite) : null],
      ["Référence du badge", p.matricule],
    ]
  }
  if (typePatient(p.type) === "formateur") {
    return [
      ["Nom et prénoms", p.nom_prenoms], ["Téléphone", p.telephone ?? null], ["Module", p.module ?? null],
      ["Référence du badge", p.matricule],
    ]
  }
  return [
    ["Nom et prénoms", p.nom_prenoms], ["Parent à prévenir", infos.contact_parent], ["Sexe", sexe(p.sexe)], naissance,
    ["Dortoir", p.dortoir ?? p.dortoir_code], ["Niveau du séminaire", p.niveau || "Non attribué"],
    ["Matricule", p.matricule], ["Niveau scolaire", p.niveau_scolaire],
  ]
}

/** Rubrique « Séjour » de la fiche affichée ; `null` : à afficher « Non renseigné ». */
export function champsSejour(p: Patient): [string, string | null][] {
  const naissance: [string, string | null] = ["Date de naissance", p.date_naissance ? formatDate(p.date_naissance) : null]
  if (typePatient(p.type) === "co") {
    return [["Commission", p.commission ?? null], ["Qualité", p.qualite ? qualiteLabel(p.qualite) : null], naissance]
  }
  if (typePatient(p.type) === "formateur") return [["Module enseigné", p.module ?? null]]
  return [
    ["Dortoir", p.dortoir ?? p.dortoir_code],
    ["Niveau (séminaire)", niveauSeminaire(p.niveau)?.libelle ?? (p.niveau || "Non classé")],
    ["Niveau d'étude", p.niveau_scolaire],
    naissance,
  ]
}
