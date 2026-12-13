// Tests de lib/notes.ts : filtrage du tableau des notes (Scientifique). Données fictives uniquement.
import "./helpers/resolution-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { TOUTES_EVALUATIONS, filtrerNotes } = await import("../lib/notes.ts");

const NOTES = [
  { id: "1", matricule: "ANNOUR26-NASSR-001", nom_seminariste: "KOUADIO", prenom_seminariste: "Aïcha", libelle: "note1" },
  { id: "2", matricule: "ANNOUR26-NASSR-002", nom_seminariste: "TRAORE", prenom_seminariste: "Awa", libelle: "note2" },
  { id: "3", matricule: "ANNOUR26-HILM-003", nom_seminariste: null, prenom_seminariste: null, libelle: null },
];
const ids = (liste) => liste.map((n) => n.id);

test("notes : chaque mot, ordre, casse et accents ignorés", () => {
  assert.deepEqual(ids(filtrerNotes(NOTES, "aicha kouadio", TOUTES_EVALUATIONS)), ["1"]);
  assert.deepEqual(ids(filtrerNotes(NOTES, "KOUADIO Aïcha", TOUTES_EVALUATIONS)), ["1"]);
  assert.deepEqual(ids(filtrerNotes(NOTES, "awa kouadio", TOUTES_EVALUATIONS)), []);
  assert.deepEqual(ids(filtrerNotes(NOTES, "hilm", TOUTES_EVALUATIONS)), ["3"]);   // matricule, nom absent
  assert.deepEqual(ids(filtrerNotes(NOTES, "  ", TOUTES_EVALUATIONS)), ["1", "2", "3"]);
});

test("notes : filtre d'évaluation combiné à la recherche", () => {
  assert.deepEqual(ids(filtrerNotes(NOTES, "", "note2")), ["2"]);
  assert.deepEqual(ids(filtrerNotes(NOTES, "kouadio", "note2")), []);
  assert.deepEqual(ids(filtrerNotes(NOTES, "nassr", "note1")), ["1"]);
});
