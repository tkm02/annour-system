// Patients du module Santé : séminariste, membre du CO, formateur (2026-12-21). Données FICTIVES uniquement.
import "./helpers/resolution-ts.mjs"
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"

const { champsIdentite, champsSejour, estSeminariste, etatCivil, typePatient } = await import("../lib/patient.ts")
const { POLICES } = await import("../lib/documents/polices.ts")
const { consultationPDF } = await import("../lib/consultation-pdf.ts")
const { ficheMedicalePDF } = await import("../lib/fiche-medicale-pdf.ts")

const R = new URL("../public/documents/fonts/", import.meta.url)
const ressources = {
  polices: Object.fromEntries(Object.keys(POLICES).map((f) => [f, fs.readFileSync(new URL(f, R)).toString("base64")])), logo: null,
}
const vide = {
  niveau: null, sexe: null, date_naissance: null, age: null, dortoir: null, dortoir_code: null, niveau_scolaire: null, photo_url: null,
  telephone: null, commission: null, qualite: null, module: null,
}
const fiche = (patient, infos = {}) => ({
  patient: { ...vide, ...patient },
  informations_medicales: { contact_parent: null, allergies: null, antecedents_medicaux: null, ...infos }, nombre_consultations: 1,
})
const SEMINARISTE = fiche({ matricule: "ANNOUR26-TEST-001", nom_prenoms: "Fictif Un", sexe: "M", age: 16, dortoir_code: "NASSR", niveau_scolaire: "Seconde" },
  { contact_parent: "0700000000" })   // API antérieure : pas de type
const CO = fiche({ type: "co", matricule: "CO-ANNOUR26-1A2B3C", nom_prenoms: "FICTIVE Awa", sexe: "F", age: 26, telephone: "0700000001",
  date_naissance: "2000-01-01", commission: "Logistique", qualite: "responsable_adjoint" }, { allergies: "Arachide (fictif)" })
const FORMATEUR = fiche({ type: "formateur", matricule: "FORM-ANNOUR26-4D5E6F", nom_prenoms: "Dr TRAORE Ali", telephone: "0700000002", module: "Fiqh" })
const CONSULTATION = {
  id: "c1", matricule: "x", date_consultation: "2026-12-24T09:30:00Z", medecin_responsable: "Dr Test", medecin_responsable_id: "u1",
  motif_consultation: "Fièvre", observations_diagnostic: "RAS", traitement_prescrit: "Repos", notes_medicales_supplementaires: null,
  created_by: "u1", created_at: "2026-12-24T09:30:00Z", updated_at: "2026-12-24T09:30:00Z",
}
const libelles = (champs) => champs.map(([l]) => l)

test("type absent (API antérieure) : séminariste", () => {
  assert.equal(typePatient(undefined), "seminariste")
  assert.equal(estSeminariste(SEMINARISTE.patient), true)
  assert.equal(estSeminariste(CO.patient) || estSeminariste(FORMATEUR.patient), false)
})

test("état civil : jamais « null ans » ni sexe inventé", () => {
  assert.equal(etatCivil(CO.patient), "26 ans · Féminin")
  assert.equal(etatCivil(FORMATEUR.patient), "")
})

test("identité et séjour : seulement les champs du type de patient", () => {
  assert.ok(libelles(champsIdentite(SEMINARISTE)).includes("Parent à prévenir"))
  for (const f of [CO, FORMATEUR]) {
    const champs = libelles([...champsIdentite(f), ...champsSejour(f.patient)])
    for (const absent of ["Parent à prévenir", "Dortoir", "Matricule", "Niveau scolaire", "Niveau d'étude"]) assert.ok(!champs.includes(absent), absent)
  }
  assert.deepEqual(champsSejour(CO.patient).slice(0, 2), [["Commission", "Logistique"], ["Qualité", "Responsable adjoint"]])
  assert.deepEqual(champsSejour(FORMATEUR.patient), [["Module enseigné", "Fiqh"]])
  assert.equal(champsSejour(SEMINARISTE.patient)[0][1], "NASSR")
})

test("PDF de la consultation et de la fiche : générés pour les trois types de patients", () => {
  for (const f of [SEMINARISTE, CO, FORMATEUR]) {
    for (const doc of [consultationPDF({ fiche: f, consultation: CONSULTATION }, ressources),
      ficheMedicalePDF({ fiche: f, consultations: [CONSULTATION] }, ressources)]) {
      assert.equal(doc.getNumberOfPages(), 1)
      assert.ok(!/null|undefined/.test(JSON.stringify(champsIdentite(f).map(([, v]) => v ?? ""))))
    }
  }
})
