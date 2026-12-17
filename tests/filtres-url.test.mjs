// Filtres dans l'adresse (guide des écrans métier § 5.3, décision D1) : jamais la recherche, valeurs contrôlées.
import { test } from "node:test";
import assert from "node:assert/strict";

import { ecrireFiltres, ecrireTri, filtresActifs, lireFiltres, lirePage, lireTri } from "../lib/filtres-url.ts";

const DEFAUTS = { onglet: "toutes", offre: "tous", paiement: "tous", tri: "", page: "1" };

test("lecture : valeurs de l'adresse, défauts sinon, liste fermée respectée", () => {
  const p = new URLSearchParams("onglet=validees&offre=grand&paiement=pirate&page=3");
  const v = lireFiltres(p, DEFAUTS, { paiement: ["paye", "non_paye"] });
  assert.deepEqual(v, { onglet: "validees", offre: "grand", paiement: "tous", tri: "", page: "3" });
  assert.deepEqual(lireFiltres(null, DEFAUTS), DEFAUTS);
  assert.equal(lireFiltres(new URLSearchParams(`offre=${"x".repeat(80)}`), DEFAUTS).offre, "tous");
});

test("D1 : la recherche n'est jamais lue ni écrite dans l'adresse", () => {
  const defauts = { q: "", statut: "tous" };
  assert.equal(lireFiltres(new URLSearchParams("q=Koffi"), defauts).q, "");
  assert.equal(ecrireFiltres("statut=x", { q: "Koffi" }, defauts), "statut=x");
  assert.equal(ecrireFiltres("q=Koffi&statut=x", { statut: "y" }, defauts), "statut=y");
});

test("écriture : défauts retirés, retour en page 1 sauf changement de page, autres paramètres gardés", () => {
  assert.equal(ecrireFiltres("page=4&autre=1", { offre: "grand" }, DEFAUTS), "autre=1&offre=grand");
  assert.equal(ecrireFiltres("offre=grand", { offre: "tous" }, DEFAUTS), "");
  assert.equal(ecrireFiltres("offre=grand", { page: "2" }, DEFAUTS), "offre=grand&page=2");
});

test("filtres actifs : hors onglet, tri et page", () => {
  assert.deepEqual(filtresActifs({ ...DEFAUTS, onglet: "validees", offre: "grand", page: "2" }, DEFAUTS), ["offre"]);
});

test("tri et page dans l'adresse", () => {
  assert.deepEqual(lireTri("-exposant", ["exposant", "offre"]), { id: "exposant", direction: "desc" });
  assert.deepEqual(lireTri("offre", ["exposant", "offre"]), { id: "offre", direction: "asc" });
  assert.equal(lireTri("inconnue", ["exposant"]), null);
  assert.equal(ecrireTri({ id: "offre", direction: "desc" }), "-offre");
  assert.equal(ecrireTri(null), "");
  assert.equal(lirePage("3"), 3);
  for (const v of [undefined, "0", "-2", "abc", "1.5"]) assert.equal(lirePage(v), 1);
});
