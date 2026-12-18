// Tests de lib/evolution.ts — ligne d'évolution des cartes indicateurs (refonte, partie 6) ; données fictives
import { test } from "node:test";
import assert from "node:assert/strict";

import { ligneEvolution } from "../lib/evolution.ts";

const api = (actuel, precedent, extra = {}) => ({
  disponible: true, raison: null, date_reference: "2025-12-14",
  edition_precedente: { code: "ANNOUR25", numero: "7.0", libelle: "l'édition 7.0" },
  indicateurs: { total: { actuel, precedent }, garcons: { actuel: 0, precedent: 0 },
    filles: { actuel: 3, precedent: 4 }, pepiniere: { actuel: 1, precedent: 1 } },
  ...extra,
});

test("hausse arrondie, flèche, référence et règle en infobulle", () => {
  const ligne = ligneEvolution(api(1248, 1112), "total");
  assert.equal(ligne.sens, "hausse");
  assert.equal(ligne.valeur, "↑ +12 %");
  assert.equal(ligne.reference, "par rapport à l'édition 7.0");
  assert.equal(ligne.aria, "en hausse de 12 % par rapport à l'édition 7.0");
  assert.match(ligne.infobulle, /même nombre de jours avant son ouverture \(14 décembre 2025\)/);
  assert.match(ligne.infobulle, /1\s112 à cette date/);
});

test("baisse en rouge (sens), stabilité sans signe", () => {
  const baisse = ligneEvolution(api(10, 10), "filles");
  assert.deepEqual([baisse.sens, baisse.valeur, baisse.aria],
    ["baisse", "↓ -25 %", "en baisse de 25 % par rapport à l'édition 7.0"]);
  const stable = ligneEvolution(api(10, 10), "pepiniere");
  assert.deepEqual([stable.sens, stable.valeur, stable.aria], ["stable", "= 0 %", "stable par rapport à l'édition 7.0"]);
});

test("pas de ligne sans valeur précédente, sans évolution ou en archive", () => {
  assert.equal(ligneEvolution(api(5, 0), "garcons"), null);
  assert.equal(ligneEvolution(api(5, 0), "total"), null);
  assert.equal(ligneEvolution({ ...api(5, 3), disponible: false, raison: "dates_non_fiables" }, "total"), null);
  assert.equal(ligneEvolution(null, "total"), null);
  assert.equal(ligneEvolution(undefined, "total"), null);
});
