// Tests de lib/seminaristes.ts : caractérisation du filtrage de l'écran /seminaristes (avant extraction du composant).
// Données fictives uniquement.
import "./helpers/resolution-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

import { matchesReinscriptionFilter } from "../lib/reinscription.ts";
import { matchesSearch } from "../lib/table.ts";
const {
  EMPTY_SEMINARISTE_FILTERS, PAIEMENTS_NON_VERIFIES, TOUS, dortoirsPourSexe, filterSeminaristes, hasActiveSeminaristeFilters,
  inscriptionNonVerifiee, matchesSeminaristeFilters, seminaristeFilterOptions,
} = await import("../lib/seminaristes.ts");

const LIGNES = [
  { matricule: "FICT26-D01-001", nom: "Kouadio", prenom: "Awa", sexe: "F", niveau_academique: "Licence 1",
    dortoir: "Dortoir Aïcha", payment_status: "verifie", matricule_precedent: "FICT25-D01-007" },
  { matricule: "FICT26-D02-002", nom: "Traoré", prenom: "Moussa", sexe: "M", niveau_academique: "Terminale",
    dortoir: "Dortoir Bilal 1", payment_status: "en_attente", reinscription_a_verifier: true },
  { matricule: "FICT26-D02-003", nom: "Bamba", prenom: "Ali", sexe: "M", niveau_academique: "Licence 1",
    dortoir: "Dortoir Bilal 12", payment_status: "rejete" },
  { matricule: "FICT26-D03-004", nom: "Diallo", prenom: "Fatou", sexe: "F", niveau_academique: "",
    dortoir: null, payment_status: undefined },
  { matricule: "fict26-d03-005", nom: "Koné", prenom: "Ibrahim", sexe: "M", niveau_academique: "3e",
    dortoir: "DORTOIR OMAR", payment_status: "completed", matricule_precedent: "  " },
];

const f = (partial) => ({ ...EMPTY_SEMINARISTE_FILTERS, ...partial });
const matricules = (partial) =>
  filterSeminaristes(LIGNES, f(partial), matchesReinscriptionFilter).map((s) => s.matricule);

// Copie conforme du filtre de components/seminaristes/seminaristes-table.tsx avant extraction (oracle de non-régression),
// sauf la recherche : remplacée le 2026-12-09 par la recherche commune des listes (`matchesSearch`, lib/table.ts)
function ancienFiltre(seminaristes, { searchTerm, selectedGenre, selectedDortoir, selectedNiveau, selectedPaiement, selectedReinscription }) {
  return seminaristes.filter((seminarist) => {
    const matchesRecherche = matchesSearch(searchTerm, [seminarist.nom, seminarist.prenom, seminarist.matricule]);
    const matchesGenre = selectedGenre === "tous" || seminarist.sexe === selectedGenre;
    const matchesDortoir =
      selectedDortoir === "tous" ||
      (seminarist.dortoir ?? "").toLowerCase().includes(selectedDortoir.toLowerCase());
    const matchesNiveau = selectedNiveau === "tous" || seminarist.niveau_academique === selectedNiveau;
    const matchesPaiement = selectedPaiement === "tous" || seminarist.payment_status === selectedPaiement;
    const matchesReinscription = matchesReinscriptionFilter(seminarist, selectedReinscription);
    return matchesRecherche && matchesGenre && matchesDortoir && matchesNiveau && matchesPaiement && matchesReinscription;
  });
}

test("sans filtre : toutes les lignes, dans l'ordre d'origine", () => {
  assert.equal(TOUS, "tous");
  assert.deepEqual(matricules({}), LIGNES.map((s) => s.matricule));
  assert.equal(hasActiveSeminaristeFilters(EMPTY_SEMINARISTE_FILTERS), false);
});

test("recherche : chaque mot dans le nom, le prénom ou le matricule ; casse, accents et ordre ignorés", () => {
  assert.deepEqual(matricules({ search: "KOUA" }), ["FICT26-D01-001"]);
  assert.deepEqual(matricules({ search: "traoré mou" }), ["FICT26-D02-002"]);
  assert.deepEqual(matricules({ search: "d02" }), ["FICT26-D02-002", "FICT26-D02-003"]);
  assert.deepEqual(matricules({ search: "FICT26-D03-005" }), ["fict26-d03-005"]);
  // Nouveau comportement (2026-12-09), identique à Notes, Bulletins et Attributions
  assert.deepEqual(matricules({ search: "awa kouadio" }), ["FICT26-D01-001"]);
  assert.deepEqual(matricules({ search: "traore" }), ["FICT26-D02-002"]);
  assert.deepEqual(matricules({ search: " bamba" }), ["FICT26-D02-003"]);
  assert.deepEqual(matricules({ search: "kone ibrahim" }), ["fict26-d03-005"]);
  assert.deepEqual(matricules({ search: "awa traore" }), []);
  assert.equal(hasActiveSeminaristeFilters(f({ search: " " })), true);
});

test("genre, niveau et paiement : égalité stricte", () => {
  assert.deepEqual(matricules({ genre: "F" }), ["FICT26-D01-001", "FICT26-D03-004"]);
  assert.deepEqual(matricules({ niveau: "Licence 1" }), ["FICT26-D01-001", "FICT26-D02-003"]);
  assert.deepEqual(matricules({ niveau: "licence 1" }), []);
  assert.deepEqual(matricules({ paiement: "en_attente" }), ["FICT26-D02-002"]);
  // Le statut absent ne correspond à aucun statut précis (pas même « en_attente »)
  assert.deepEqual(matricules({ paiement: "verifie" }), ["FICT26-D01-001"]);
  assert.deepEqual(matricules({ paiement: "completed" }), ["fict26-d03-005"]);
});

test("paiement « non vérifiés » : tout statut connu autre que vérifié (décision du 2026-12-22)", () => {
  assert.deepEqual(matricules({ paiement: PAIEMENTS_NON_VERIFIES }), ["FICT26-D02-002", "FICT26-D02-003"]);
  for (const statut of ["en_attente", "rejete", "erreur", "rembourse", "expiree"]) {
    assert.equal(inscriptionNonVerifiee(statut), true, statut);
  }
  // Statut absent (rôle qui ne le reçoit pas) : jamais compté comme non vérifié
  for (const statut of ["verifie", "completed", "verifie_historique", null, undefined, ""]) {
    assert.equal(inscriptionNonVerifiee(statut), false, String(statut));
  }
});

test("dortoir : correspondance partielle insensible à la casse, dortoir absent toléré", () => {
  assert.deepEqual(matricules({ dortoir: "Dortoir Bilal 1" }), ["FICT26-D02-002", "FICT26-D02-003"]);
  assert.deepEqual(matricules({ dortoir: "dortoir omar" }), ["fict26-d03-005"]);
  assert.deepEqual(matricules({ dortoir: "Dortoir" }), ["FICT26-D01-001", "FICT26-D02-002", "FICT26-D02-003", "fict26-d03-005"]);
});

test("réinscription : délègue à matchesReinscriptionFilter (ancien confirmé, à vérifier)", () => {
  assert.deepEqual(matricules({ reinscription: "ancien" }), ["FICT26-D01-001"]);
  assert.deepEqual(matricules({ reinscription: "a_verifier" }), ["FICT26-D02-002"]);
  assert.deepEqual(matricules({ reinscription: "valeur-inconnue" }), LIGNES.map((s) => s.matricule));
  // Le filtre reçoit la ligne et la valeur choisie
  const appels = [];
  matchesSeminaristeFilters(LIGNES[0], f({ reinscription: "ancien" }), (s, v) => { appels.push([s.matricule, v]); return true; });
  assert.deepEqual(appels, [["FICT26-D01-001", "ancien"]]);
});

test("filtres combinés (ET) et filtre actif détecté", () => {
  assert.deepEqual(matricules({ genre: "M", niveau: "Licence 1", dortoir: "bilal" }), ["FICT26-D02-003"]);
  assert.deepEqual(matricules({ genre: "F", paiement: "rejete" }), []);
  for (const key of ["genre", "niveau", "paiement", "reinscription", "dortoir"]) {
    assert.equal(hasActiveSeminaristeFilters(f({ [key]: "x" })), true, key);
  }
});

test("non-régression : identique à l'ancien filtre du composant sur toutes les combinaisons", () => {
  const recherches = ["", "a", "BILAL", "fict26-d0", "koné", "zz", " "];
  const genres = ["tous", "M", "F"];
  const niveaux = ["tous", "Licence 1", "Terminale", ""];
  const paiements = ["tous", "en_attente", "verifie", "rejete", "erreur", "completed"];
  const reinscriptions = ["tous", "a_verifier", "ancien"];
  const dortoirs = ["tous", "Dortoir Bilal 1", "aïcha", "DORTOIR"];
  let cas = 0;
  for (const search of recherches) for (const genre of genres) for (const niveau of niveaux)
    for (const paiement of paiements) for (const reinscription of reinscriptions) for (const dortoir of dortoirs) {
      const attendu = ancienFiltre(LIGNES, {
        searchTerm: search, selectedGenre: genre, selectedDortoir: dortoir, selectedNiveau: niveau,
        selectedPaiement: paiement, selectedReinscription: reinscription,
      });
      const obtenu = filterSeminaristes(LIGNES, { search, genre, niveau, paiement, reinscription, dortoir }, matchesReinscriptionFilter);
      assert.deepEqual(obtenu, attendu);
      cas++;
    }
  assert.equal(cas, 7 * 3 * 4 * 6 * 3 * 4);
});

test("options : niveaux et dortoirs distincts, non vides, triés", () => {
  const { niveaux, dortoirs } = seminaristeFilterOptions(LIGNES);
  assert.deepEqual(niveaux, ["3e", "Licence 1", "Terminale"]);
  assert.deepEqual(dortoirs, ["DORTOIR OMAR", "Dortoir Aïcha", "Dortoir Bilal 1", "Dortoir Bilal 12"]);
  assert.deepEqual(seminaristeFilterOptions([]), { niveaux: [], dortoirs: [] });
});

test("filtres depuis l'adresse : liens des cartes indicateurs (genre, dortoir, recherche)", async () => {
  const { filtresDepuisAdresse, EMPTY_SEMINARISTE_FILTERS } = await import("../lib/seminaristes.ts");
  assert.deepEqual(filtresDepuisAdresse(null), EMPTY_SEMINARISTE_FILTERS);
  assert.deepEqual(filtresDepuisAdresse(new URLSearchParams("")), EMPTY_SEMINARISTE_FILTERS);
  const f = filtresDepuisAdresse(new URLSearchParams("genre=F&dortoir=P%C3%A9pini%C3%A8re&q=%20kone%20"));
  assert.equal(f.genre, "F");
  assert.equal(f.dortoir, "Pépinière");
  assert.equal(f.search, "kone");
  assert.equal(f.niveau, "tous");
});

test("filtres depuis l'adresse : valeurs inconnues ignorées, longueur bornée", async () => {
  const { filtresDepuisAdresse } = await import("../lib/seminaristes.ts");
  assert.equal(filtresDepuisAdresse(new URLSearchParams("genre=X")).genre, "tous");
  assert.equal(filtresDepuisAdresse(new URLSearchParams("genre=%20%20")).genre, "tous");
  assert.equal(filtresDepuisAdresse(new URLSearchParams(`dortoir=${"a".repeat(500)}`)).dortoir.length, 80);
  assert.ok(!("role" in filtresDepuisAdresse(new URLSearchParams("role=super_admin"))));
});

test("dortoirs proposés selon le sexe, Pépinière comprise", () => {
  const dortoirs = {
    Masculin: [{ code: "GA", name: "A" }], "Féminin": [{ code: "FB", name: "B" }],
    "Pépinière": [{ code: "PEPINIERE-G", name: "PG" }, { code: "PEPINIERE-F", name: "PF" }],
    Autre: [{ code: "X", name: "X" }],
  };
  const codes = (sexe) => Object.values(dortoirsPourSexe(dortoirs, sexe)).flat().map((d) => d.code);
  assert.deepEqual(codes("M"), ["GA", "PEPINIERE-G", "X"]);
  assert.deepEqual(codes("F"), ["FB", "PEPINIERE-F", "X"]);
  assert.equal("Féminin" in dortoirsPourSexe(dortoirs, "M"), false);
});
