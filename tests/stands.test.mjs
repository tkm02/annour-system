// Tests de lib/stands.ts (réservations de stand, lot 6) — données fictives
import "./helpers/resolution-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { analyserNumerosStand, badgesPrevus, STATUTS_STAND, totauxStands } = await import("../lib/stands.ts");

test("numéros de stand : séparateurs, majuscules, bornes et doublons", () => {
  assert.deepEqual(analyserNumerosStand(" a12, A13 ;b-2 ", 3), { numeros: ["A12", "A13", "B-2"], erreur: null });
  assert.match(analyserNumerosStand("", 2).erreur, /au moins un/);
  assert.match(analyserNumerosStand("A1 a1", 2).erreur, /deux fois/);
  assert.match(analyserNumerosStand("A1 A2 A3", 2).erreur, /2 stands demandés au plus/);
  assert.match(analyserNumerosStand("=1", 2).erreur, /invalide/);
  assert.match(analyserNumerosStand("ABCDEFGHIJK", 2).erreur, /invalide/);
});

test("badges prévus : titulaire + accompagnants + supplémentaires", () => {
  assert.equal(badgesPrevus({ nb_accompagnants: 3, badges_supplementaires: 2 }), 6);
  assert.equal(badgesPrevus({ nb_accompagnants: 0, badges_supplementaires: 0 }), 1);
});

test("totaux : demandes, statuts, stands demandés (hors refus) et attribués", () => {
  const t = totauxStands([
    { statut: "en_attente", nb_stands: 2, stands_attribues: [] },
    { statut: "validee", nb_stands: 2, stands_attribues: ["A1"] },
    { statut: "refusee", nb_stands: 3, stands_attribues: [] },
  ]);
  assert.deepEqual(t, { demandes: 3, enAttente: 1, validees: 1, standsDemandes: 4, standsAttribues: 1 });
  assert.deepEqual(Object.keys(STATUTS_STAND), ["en_attente", "validee", "refusee"]);
});
