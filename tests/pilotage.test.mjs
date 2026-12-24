// Tests de lib/pilotage.ts : indicateurs du comité managérial (page /pilotage, 2026-12-24) ; données fictives.
import { test } from "node:test";
import assert from "node:assert/strict";

import { lignesDortoirs, lignesEntrees, lignesStatuts, part, totalDortoirs } from "../lib/pilotage.ts";

test("statuts : vérifiées réunies (dont historique), vérifiées et en attente toujours présentes", () => {
  const lignes = lignesStatuts({ en_attente: 0, verifie: 40, verifie_historique: 2, rejete: 3, erreur: 0,
    rembourse: 0, expiree: 5 });
  assert.deepEqual(lignes.map((l) => [l.cle, l.nombre]), [["verifiees", 42], ["en_attente", 0], ["rejete", 3],
    ["expiree", 5]]);
  assert.equal(lignes[0].libelle, "Vérifiées");
  assert.equal(lignes[0].ton, "success");
});

test("statuts : réponse absente ou statut inconnu de l'interface", () => {
  assert.deepEqual(lignesStatuts(undefined).map((l) => l.nombre), [0, 0]);
  const inconnu = lignesStatuts({ verifie: 1, nouveau_statut: 2 }).at(-1);
  assert.deepEqual(inconnu, { cle: "nouveau_statut", libelle: "nouveau_statut", nombre: 2, ton: "neutral" });
});

test("dortoirs : taux et état (90 % presque complet, 100 % complet), capacité nulle sans division", () => {
  const lignes = lignesDortoirs([
    { code: "A", nom: "A", sexe: "M", occupees: 10, capacite: 10 },
    { code: "B", nom: "B", sexe: "F", occupees: 9, capacite: 10 },
    { code: "C", nom: "C", sexe: "M", occupees: 2, capacite: 10 },
    { code: "D", nom: "D", sexe: "F", occupees: 0, capacite: 0 },
  ]);
  assert.deepEqual(lignes.map((d) => d.etat), ["complet", "presque", "disponible", "disponible"]);
  assert.equal(lignes[1].taux, 0.9);
  assert.equal(lignes[3].taux, 0);
  assert.deepEqual(totalDortoirs(lignes), { occupees: 21, capacite: 30, taux: 0.7 });
  assert.deepEqual(totalDortoirs(lignesDortoirs(null)), { occupees: 0, capacite: 0, taux: 0 });
});

test("part d'un effectif", () => {
  assert.equal(part(1, 4), 0.25);
  assert.equal(part(3, 0), 0);
});

test("entrées par catégorie : ordre du tableau Finances, catégories vides omises, inconnue conservée", () => {
  const lignes = lignesEntrees({
    inscriptions: { nombre: 2, montant: 10000 }, dons: { nombre: 0, montant: 0 }, ventes: { nombre: 1, montant: 1500 },
    stands: { nombre: 0, montant: 0 }, autres: { nombre: 1, montant: 7000 }, nouvelle: { nombre: 1, montant: 300 },
  });
  assert.deepEqual(lignes.map((l) => [l.libelle, l.montant]), [["Inscriptions", 10000], ["Ventes", 1500],
    ["Autres entrées", 7000], ["nouvelle", 300]]);
  assert.deepEqual(lignesEntrees(undefined), []);
});
