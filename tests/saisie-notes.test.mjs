// Saisie des notes par niveau (lib/saisie-notes.ts) : pas de doublon, aucun échec caché. Données fictives uniquement.
import "./helpers/resolution-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const S = await import("../lib/saisie-notes.ts");
const A = "ANNOUR26-TEST-001", B = "ANNOUR26-TEST-002";
const NOTES = [
  { id: "1", matricule: A, libelle: "note1", note: 12 },
  { id: "2", matricule: A, libelle: "note6", note: 9.5 },
  { id: "3", matricule: B, libelle: null, note: 10 },
];

test("toutes les colonnes existantes sont préremplies, décimales comprises", () => {
  const { index, doublons } = S.indexerNotes(NOTES);
  assert.equal(S.valeurCellule({}, index, A, "note1"), "12");
  assert.equal(S.valeurCellule({}, index, A, "note6"), "9,5");
  assert.equal(S.valeurCellule({}, index, B, "note1"), "");
  assert.equal(doublons, 0);
});

test("rouvrir et enregistrer sans rien changer n'envoie rien", () => {
  const { index } = S.indexerNotes(NOTES);
  assert.deepEqual(S.analyserSaisies({}, index), { changements: [], erreurs: [] });
  // Même valeur retapée : toujours rien
  assert.deepEqual(S.analyserSaisies({ [A]: { note1: "12,0", note6: "9.5" } }, index).changements, []);
});

test("note existante : modification ; note nouvelle : création", () => {
  const { index } = S.indexerNotes(NOTES);
  assert.deepEqual(S.analyserSaisies({ [A]: { note1: "14,25" }, [B]: { note1: "8", note2: "" } }, index), {
    changements: [{ matricule: A, libelle: "note1", note: 14.25, id: "1" }, { matricule: B, libelle: "note1", note: 8 }],
    erreurs: [],
  });
});

test("note hors échelle, illisible ou effacée : refusée avant l'envoi", () => {
  const { index } = S.indexerNotes(NOTES);
  const { changements, erreurs } = S.analyserSaisies({ [A]: { note1: "", note2: "21" }, [B]: { note1: "abc" } }, index);
  assert.deepEqual(changements, []);
  assert.deepEqual(erreurs.map((e) => `${e.matricule}/${e.libelle}`), [`${A}/note1`, `${A}/note2`, `${B}/note1`]);
});

test("notes déjà en double : comptées, la plus récente est affichée", () => {
  const { index, doublons } = S.indexerNotes([...NOTES, { id: "9", matricule: A, libelle: "note1", note: 15 }]);
  assert.equal(doublons, 1);
  assert.equal(index[A].note1.id, "9");
});

test("enregistrement : un refus n'arrête pas les autres et il est rapporté", async () => {
  const appels = [];
  const resultat = await S.enregistrerChangements(
    [{ matricule: A, libelle: "note1", note: 14, id: "1" }, { matricule: B, libelle: "note1", note: 8 }, { matricule: B, libelle: "note2", note: 9 }],
    {
      modifier: async (id, note) => { appels.push(["PUT", id, note]); return { id, matricule: A, libelle: "note1", note }; },
      creer: async (matricule, libelle, note) => {
        appels.push(["POST", matricule, libelle, note]);
        if (libelle === "note1") throw new Error("Cette note existe déjà");
        return { id: "n", matricule, libelle, note };
      },
    },
  );
  assert.deepEqual(appels, [["PUT", "1", 14], ["POST", B, "note1", 8], ["POST", B, "note2", 9]]);
  assert.equal(resultat.enregistrees.length, 2);
  assert.deepEqual(resultat.echecs, [{ matricule: B, libelle: "note1", message: "Cette note existe déjà" }]);
});
