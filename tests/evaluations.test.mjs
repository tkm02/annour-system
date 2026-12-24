// Tests de lib/evaluations.ts (lot 7 : évaluations 8.0 et présences) — données fictives
import "./helpers/resolution-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const {
  BAREME_TEST_ENTREE, feuilleCsv, formatNote, libelleChampHistorique, libelleCreneau, libelleManquantes, lireNote,
  nomFichierFeuille, tauxSeance, tonMention, tableauAncien, MENTIONS,
  bulletinComplet, compterOngletsBulletin, dansOngletBulletin, notesManquantesBulletin, PARTIES_BULLETIN,
} = await import("../lib/evaluations.ts");

test("édition passée : tableau de l'ancien modèle détecté ; mentions dans l'ordre du serveur", () => {
  assert.equal(tableauAncien([{ modele: "ancien" }, { modele: "ancien" }]), true);
  assert.equal(tableauAncien([{ modele: "pondere" }, {}]), false);
  assert.equal(tableauAncien([]), false);
  assert.deepEqual([...MENTIONS], ["Excellent", "Très bien", "Bien", "Passable", "Insuffisant"]);
  for (const mention of MENTIONS) assert.ok(tonMention(mention));
});

test("barème révisé du 2026-12-24 : bornes incluses, sans trou ni chevauchement de 0 à 20", () => {
  // Demi-points (2026-12-18) : aucun trou entre deux tranches (3 puis 3,5)
  assert.deepEqual(BAREME_TEST_ENTREE.map((b) => [b.de, b.a]), [[0, 3], [3.5, 8.5], [9, 11.5], [12, 20]]);
  assert.deepEqual(BAREME_TEST_ENTREE.map((b) => b.niveau.split(" ")[0]), ["Primaire", "Secondaire", "Supérieur", "Universitaire"]);
  for (let i = 1; i < BAREME_TEST_ENTREE.length; i++) assert.equal(BAREME_TEST_ENTREE[i].de, BAREME_TEST_ENTREE[i - 1].a + 0.5);
  assert.match(BAREME_TEST_ENTREE[3].niveau, /14 ans/);
});

test("notes : format français et saisie (entier pour le test d'entrée)", () => {
  assert.equal(formatNote(12.5), "12,5");
  assert.equal(formatNote(null), "—");
  assert.equal(lireNote("13,5"), 13.5);
  assert.equal(lireNote(" 20 "), 20);
  assert.equal(lireNote("12.25"), 12.25);
  for (const invalide of ["", "abc", "-1", "21", "12,345", "1e1", "0x10"]) assert.equal(lireNote(invalide), null, invalide);
  assert.equal(lireNote("12", { demiPoint: true }), 12);
  assert.equal(lireNote("12,5", { demiPoint: true }), 12.5);
  assert.equal(lireNote("12,25", { demiPoint: true }), null);
  assert.equal(lireNote("20,5", { demiPoint: true }), null);
});

test("libellés : créneaux, notes manquantes, historique, ton des mentions", () => {
  assert.equal(libelleCreneau("apres_midi"), "Après-midi");
  assert.equal(libelleCreneau("inconnu"), "inconnu");
  assert.equal(libelleManquantes(["test_entree", "test_sortie"]), "test d'entrée, test de sortie");
  assert.equal(libelleChampHistorique("presence:0123"), "Présence");
  assert.equal(libelleChampHistorique("test_coran"), "Test de Coran");
  assert.equal(tonMention("Excellent"), "success");
  assert.equal(tonMention("Passable"), "warning");
  assert.equal(tonMention("Insuffisant"), "danger");
  assert.equal(tonMention(null), "neutral");
});

test("taux de séance : arrondi, 0 sans attendus", () => {
  assert.equal(tauxSeance({ presents: 2, attendus: 3 }), 67);
  assert.equal(tauxSeance({ presents: 0, attendus: 0 }), 0);
  assert.equal(tauxSeance({ presents: 1, attendus: null }), 0);
});

test("feuille CSV : statuts, heure du scan, protection contre les formules", () => {
  const feuille = {
    id: "s1", edition: "ANNOUR26", libelle: "Cours de fiqh (fictif)", date: "2026-12-24T00:00:00Z", creneau: "matin",
    niveaux: [], statut: "cloturee", cree_par: "sci.fictif", cloturee_par: null, cloturee_le: null,
    presents: 1, justifies: 1, attendus: 3,
    liste_presents: [{ matricule: "ANNOUR26-F-001", nom: "Fictif", prenom: "Awa", niveau: null, scanne_le: "2026-12-24T08:31:00Z" }],
    liste_justifies: [{ matricule: "ANNOUR26-F-002", nom: "Exemple", prenom: "Ali", motif: "=HYPERLINK(\"x\")" }],
    liste_absents: [{ matricule: "ANNOUR26-F-003", nom: "Test; Nom", prenom: "Moussa" }],
  };
  const lignes = feuilleCsv(feuille).split("\r\n");
  assert.equal(lignes[0], "Matricule;Nom;Prénom;Niveau;Statut;Heure du scan;Motif");
  assert.equal(lignes[1], "ANNOUR26-F-001;Fictif;Awa;;Présent;08:31;");
  assert.match(lignes[2], /;Absence justifiée;;"'=HYPERLINK\(""x""\)"$/);
  assert.equal(lignes[3], "ANNOUR26-F-003;\"Test; Nom\";Moussa;;Absent;;");
  assert.equal(nomFichierFeuille(feuille), "presences_2026-12-24_matin_cours-de-fiqh-fictif.csv");
  assert.equal(nomFichierFeuille({ ...feuille, libelle: "!!!" }), "presences_2026-12-24_matin_seance.csv");
});

test("bulletins : complet si et seulement si les trois notes sont saisies", () => {
  assert.deepEqual(PARTIES_BULLETIN.map((p) => p.libelle), ["Entrée", "Conduite", "Sortie"]);
  assert.equal(bulletinComplet({ manquantes: [] }), true);
  assert.equal(bulletinComplet({ manquantes: ["test_sortie"] }), false);
  // Sans ligne d'évaluation : jamais complet, les trois notes manquent
  assert.equal(bulletinComplet(undefined), false);
  assert.deepEqual(notesManquantesBulletin(null), ["test_entree", "conduite", "test_sortie"]);
});

test("bulletins : onglets disjoints, la somme égale « Tous »", () => {
  const lignes = [{ manquantes: [] }, { manquantes: ["test_entree"] }, undefined, { manquantes: [] }];
  const n = compterOngletsBulletin(lignes);
  assert.deepEqual(n, { tous: 4, complets: 2, incomplets: 2 });
  assert.equal(lignes.filter((l) => dansOngletBulletin("complets", l)).length, n.complets);
  assert.equal(lignes.filter((l) => dansOngletBulletin("incomplets", l)).length, n.incomplets);
  assert.equal(lignes.filter((l) => dansOngletBulletin("tous", l)).length, n.tous);
});
