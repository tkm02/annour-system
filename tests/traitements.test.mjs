// Médicaments apportés et suivi des prises (2026-12-21) : libellés, grille, fiche du jour, restitution. Données FICTIVES.
import "./helpers/resolution-ts.mjs"
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"

const {
  ETATS, grilleTraitement, heureCourte, lignesFicheDuJour, periode, peutEcrireMedicaments, resumePosologie,
  COLONNES_FICHE_DU_JOUR, ficheDuJourPDF, restitutionPDF,
} = await import("../lib/traitements.ts")
const { POLICES } = await import("../lib/documents/polices.ts")
const { A4 } = await import("../lib/documents/gabarit.ts")
const { police } = await import("../lib/documents/dessin.ts")

const R = new URL("../public/documents/fonts/", import.meta.url)
const ressources = {
  polices: Object.fromEntries(Object.keys(POLICES).map((f) => [f, fs.readFileSync(new URL(f, R)).toString("base64")])), logo: null,
}

const prise = (jour, moment, statut = "donnee", champs = {}) => ({
  id: `${jour}-${moment}`, traitement_id: "t1", jour, moment, statut, motif: null, observation: null,
  administree_le: `${jour}T${moment === "matin" ? "07:05" : "19:02"}:00Z`, saisie_differee: false, par_nom: "Infirmière Fictive",
  annulee: false, annulee_par: null, annulee_le: null, motif_annulation: null, created_at: `${jour}T20:00:00Z`, ...champs,
})

const traitement = (champs = {}) => ({
  id: "t1", patient: "ANNOUR26-NASSR-001", type_patient: "seminariste", nom: "Amoxicilline (fictif)", forme: "comprime",
  dosage: "500 mg", quantite_remise: "1 boîte de 16", dose: "1 comprimé", moments: ["matin", "soir"],
  date_debut: "2026-12-26", date_fin: "2026-12-31", si_besoin: false, condition: null, intervalle_min_heures: null,
  max_par_jour: null, consignes: "Pendant le repas", ordonnance_presentee: true, garde: "infirmerie", statut: "actif",
  motif_arret: null, arrete_par: null, arrete_le: null, restitue_le: null, restitue_a: null, quantite_restante: null,
  restitue_par: null, saisi_par: "sante.fictif", modifie_par: null, created_at: "2026-12-26T06:00:00Z",
  posologie_modifiable: false, aujourdhui: [{ moment: "matin", heure: "07:00", etat: "manquee", prise: null },
    { moment: "soir", heure: "19:00", etat: "a_donner", prise: null }],
  prises_du_jour: 0, derniere_prise_le: null, prises_manquees: 2, prises: [], ...champs,
})

test("résumé de la posologie, période et heure d'une prise", () => {
  assert.equal(resumePosologie(traitement()), "1 comprimé · matin et soir · Pendant le repas")
  assert.equal(resumePosologie(traitement({ moments: ["matin", "midi", "coucher"], consignes: null })),
    "1 comprimé · matin, midi et coucher")
  assert.equal(resumePosologie(traitement({ si_besoin: true, moments: [], condition: "essoufflement", max_par_jour: 4,
    intervalle_min_heures: 4, consignes: null, dose: "2 bouffées" })),
  "2 bouffées · si besoin : essoufflement · 4 par jour au plus · 4 h d'écart")
  assert.match(periode(traitement()), /^du \d\d\/\d\d\/2026 au \d\d\/\d\d\/2026$/)
  assert.match(periode(traitement({ date_fin: null })), /^depuis le /)
  assert.equal(heureCourte("2026-12-27T19:04:00Z"), "19:04")
  assert.equal(heureCourte(null), "")
})

test("écriture réservée à la commission Santé (D4)", () => {
  assert.equal(peutEcrireMedicaments("sante"), true)
  assert.equal(peutEcrireMedicaments("santé"), true)
  for (const role of ["admin", "super_admin", "scientifique", null]) assert.equal(peutEcrireMedicaments(role), false)
})

test("grille : jours du début à aujourd'hui (sans dépasser la fin), plus récent d'abord ; annulée ignorée", () => {
  const t = traitement({
    prises: [prise("2026-12-26", "matin"), prise("2026-12-26", "soir", "refusee", { motif: "Refus" }),
      prise("2026-12-27", "matin", "donnee", { annulee: true })],
  })
  const grille = grilleTraitement(t, "2026-12-28")
  assert.deepEqual(grille.map((l) => l.jour), ["2026-12-28", "2026-12-27", "2026-12-26"])
  assert.deepEqual(grille[2].cases.map((c) => c.etat), ["donnee", "refusee"])
  assert.deepEqual(grille[1].cases.map((c) => c.etat), ["non_notee", "non_notee"])   // annulée : plus comptée
  assert.deepEqual(grille[0].cases.map((c) => c.etat), ["manquee", "a_donner"])     // aujourd'hui : état de l'API
  assert.equal(grilleTraitement(t, "2027-01-15").length, 6)                        // arrêt à la date de fin
  assert.deepEqual(grilleTraitement(traitement({ si_besoin: true, moments: [] }), "2026-12-28"), [])
  for (const etat of ["donnee", "non_notee", "manquee"]) assert.ok(ETATS[etat].libelle)
})

const ligneTournee = (champs) => ({
  patient: { type: "seminariste", identifiant: "ANNOUR26-NASSR-001", nom_prenoms: "Fictif Moussa", sexe: "M",
    groupe: "Dortoir Nassr", allergies: "Pénicilline (fictif)" },
  traitement_id: "t1", nom: "Amoxicilline (fictif)", forme: "comprime", dosage: "500 mg", dose: "1 comprimé",
  consignes: null, jour: "2026-12-27", moment: "matin", heure: "07:00", etat: "a_donner", prise: null, ...champs,
})

test("fiche du jour : une ligne par médicament, case à cocher, prise déjà notée, « — » hors prescription", () => {
  const tournee = {
    jour: "2026-12-27", moment: null, compteurs: {},
    data: [
      ligneTournee({ moment: "matin", etat: "donnee", prise: prise("2026-12-27", "matin") }),
      ligneTournee({ moment: "soir" }),
      ligneTournee({ traitement_id: "t2", nom: "Vitamine C (fictif)", dosage: null, moment: "soir",
        patient: { type: "co", identifiant: "CO-ANNOUR26-ABC123", nom_prenoms: "Fictive Awa", sexe: "F",
          groupe: "Comité d'organisation", allergies: "RAS" } }),
    ],
  }
  const lignes = lignesFicheDuJour(tournee)
  assert.deepEqual(lignes.map((l) => l.groupe), ["Comité d'organisation", "Dortoir Nassr"])
  const [co, seminariste] = lignes
  assert.equal(co.allergies, "Aucune")
  assert.deepEqual(seminariste.cases, { matin: "Donnée 07:05", midi: "—", soir: "[   ]", coucher: "—" })
  assert.equal(seminariste.allergies, "Pénicilline (fictif)")
  assert.match(seminariste.medicament, /^Amoxicilline \(fictif\) 500 mg · 1 comprimé$/)

  const doc = ficheDuJourPDF(tournee, ressources, new Date("2026-12-27T06:00:00Z"))
  assert.equal(doc.getNumberOfPages(), 1)
  assert.equal(ficheDuJourPDF({ ...tournee, data: [] }, ressources).getNumberOfPages(), 1)

  // Recette du 22/12 : « Coucher 21h30 » débordait de sa colonne. Chaque en-tête (une seule ligne) doit tenir.
  assert.equal(COLONNES_FICHE_DU_JOUR.reduce((total, c) => total + c.largeur, 0), A4.utile)
  police(doc, "Jakarta", "bold", 2.8, "#FFFFFF")
  for (const c of COLONNES_FICHE_DU_JOUR) assert.ok(doc.getTextWidth(c.titre) <= c.largeur - 4, `en-tête trop large : ${c.titre}`)
})

test("fiche de restitution : générée pour un séminariste, restitué ou non", () => {
  const fiche = {
    patient: { type: "seminariste", matricule: "ANNOUR26-NASSR-001", nom_prenoms: "Fictif Moussa", sexe: "M", age: 15,
      date_naissance: null, niveau: null, dortoir: "Nassr", dortoir_code: "NASSR", niveau_scolaire: "Seconde",
      photo_url: null, telephone: null, commission: null, qualite: null, module: null },
    informations_medicales: { contact_parent: "0700000000", allergies: "RAS", antecedents_medicaux: null },
    nombre_consultations: 0,
  }
  const traitements = [traitement(), traitement({ id: "t2", statut: "arrete", restitue_le: "2026-12-31T10:00:00Z",
    restitue_a: "Parent fictif", quantite_restante: "6 comprimés" })]
  assert.equal(restitutionPDF(fiche, traitements, ressources).getNumberOfPages(), 1)
  assert.equal(restitutionPDF(fiche, [], ressources).getNumberOfPages(), 1)
})
