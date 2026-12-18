// Vue d'ensemble Finances (guide § 13.2) : la somme des sources égale le total, barres et parts, solde négatif.
import { test } from "node:test";
import assert from "node:assert/strict";

import { comparaison, ecartSoldeNegatif, entreesParSource, sortiesParCategorie } from "../lib/finance-synthese.ts";

const DONNEES = {
  inscriptions: { count: 3, montant: 18000 }, dons: { count: 0, montant: 0 }, ventes: { count: 2, montant: 7000 },
  stands: { count: 1, montant: 25000 }, autres_entrees: { count: 1, montant: 500 }, total_entrees: 50500,
};

test("entrées par source : somme = total, sources à 0 gardées, barre relative à la plus grosse", () => {
  const l = entreesParSource(DONNEES);
  assert.deepEqual(l.map((x) => x.cle), ["inscriptions", "stands", "dons", "ventes", "autres_entrees"]);
  assert.equal(l.reduce((s, x) => s + x.montant, 0), DONNEES.total_entrees);
  assert.equal(l.find((x) => x.cle === "stands").barre, 1);
  assert.equal(l.find((x) => x.cle === "dons").montant, 0);
  assert.ok(Math.abs(l.find((x) => x.cle === "inscriptions").part - 18000 / 50500) < 1e-9);
});

test("entrées par source : API sans stands, total nul", () => {
  const l = entreesParSource({ ...DONNEES, stands: undefined, total_entrees: 0 });
  assert.equal(l.find((x) => x.cle === "stands").montant, 0);
  assert.ok(l.every((x) => x.part === 0));
});

test("sorties par catégorie : triées, nombre d'opérations si l'API le donne", () => {
  const avec = sortiesParCategorie({ repartition_sorties: {}, total_sorties: 8000,
    sorties_par_categorie: { Transport: { count: 2, montant: 3000 }, Nourriture: { count: 1, montant: 5000 } } });
  assert.deepEqual(avec.map((x) => [x.libelle, x.count, x.barre]), [["Nourriture", 1, 1], ["Transport", 2, 0.6]]);
  assert.ok(avec[0].countConnu);
  const sans = sortiesParCategorie({ repartition_sorties: { Transport: 3000 }, total_sorties: 3000 });
  assert.equal(sans[0].countConnu, false);
  assert.equal(sans[0].part, 1);
});

test("comparaison en barres et solde négatif", () => {
  assert.deepEqual(comparaison(50000, 25000), { entrees: 1, sorties: 0.5 });
  assert.deepEqual(comparaison(0, 0), { entrees: 0, sorties: 0 });
  assert.equal(ecartSoldeNegatif(-14000), 14000);
  assert.equal(ecartSoldeNegatif(0), null);
  assert.equal(ecartSoldeNegatif(5000), null);
});
