// Registre des impressions de badges (2026-12-23) : statut, filtre, empreinte, partage de la sélection, motif.
// Données FICTIVES uniquement.
import "./helpers/resolution-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const I = await import("../lib/impressions.ts");
const D = await import("../lib/documents/donnees.ts");

const seminariste = {
  matricule: "ANNOUR26-NASSR-001", nom: "Fictif", prenom: "Awa", sexe: "F", dortoir: "NASSR",
  dortoir_code: "NASSR", niveau: "Universitaire", photo_url: "https://exemple.test/photo.jpg",
};
const etat = (cle, empreinte) => ({
  cle, profil: "sem", nombre: 1, derniere_at: "2026-12-23T10:00:00Z", derniere_par: "admin", empreinte, lot_id: "l1",
});

test("empreinte : 64 caractères hexadécimaux, stable pour les mêmes données", async () => {
  const b = D.badgeSeminariste(seminariste);
  const e = await I.empreinte(b);
  assert.match(e, /^[0-9a-f]{64}$/);
  assert.equal(await I.empreinte(D.badgeSeminariste({ ...seminariste })), e);
});

test("empreinte : change avec une donnée imprimée (dortoir, photo, nom), pas avec le groupe d'impression", async () => {
  const base = await I.empreinte(D.badgeSeminariste(seminariste));
  for (const modif of [{ dortoir: "FIRDAOUS" }, { photo_url: "https://exemple.test/autre.jpg" }, { nom: "Autre" }, { sexe: "M" }]) {
    assert.notEqual(await I.empreinte(D.badgeSeminariste({ ...seminariste, ...modif })), base, JSON.stringify(modif));
  }
  assert.equal(await I.empreinte({ ...D.badgeSeminariste(seminariste), groupe: "Autre groupe", manques: ["x"] }), base);
});

test("statut : non imprimé, imprimé, modifié depuis l'impression", () => {
  assert.equal(I.statutImpression(undefined, "a"), "non_imprime");
  assert.equal(I.statutImpression(etat("c", "a"), "a"), "imprime");
  assert.equal(I.statutImpression(etat("c", "a"), "b"), "modifie");
  // empreinte pas encore calculée : imprimé (jamais « non imprimé »)
  assert.equal(I.statutImpression(etat("c", "a"), undefined), "imprime");
});

test("filtre : « Non imprimés » par défaut, les modifiés comptent parmi les imprimés", () => {
  assert.equal(I.FILTRE_IMPRESSION_DEFAUT, "non_imprimes");
  const cas = {
    non_imprimes: ["non_imprime"], modifies: ["modifie"], imprimes: ["imprime", "modifie"],
    tous: ["non_imprime", "imprime", "modifie"],
  };
  for (const [filtre, attendus] of Object.entries(cas)) {
    for (const statut of ["non_imprime", "imprime", "modifie"]) {
      assert.equal(I.correspondFiltre(statut, filtre), attendus.includes(statut), `${filtre} / ${statut}`);
    }
  }
});

test("partager et nombreAImprimer : badges jamais imprimés d'un côté, déjà imprimés de l'autre", () => {
  const etats = new Map([["b", etat("b", "x")]]);
  const { nouveaux, deja } = I.partager([{ cle: "a" }, { cle: "b" }, { cle: "c" }], etats);
  assert.deepEqual(nouveaux.map((x) => x.cle), ["a", "c"]);
  assert.deepEqual(deja.map((x) => x.cle), ["b"]);
  assert.equal(I.nombreAImprimer(["a", "b", "c"], etats), 2);
  assert.equal(I.nombreAImprimer([], etats), 0);
});

test("motif : proposé, ou libre pour « Autre » (3 à 200 caractères)", () => {
  assert.equal(I.motifFinal("Badge perdu", ""), "Badge perdu");
  assert.equal(I.motifFinal(I.MOTIF_AUTRE, "  Photo floue "), "Photo floue");
  assert.equal(I.motifFinal(I.MOTIF_AUTRE, "ab"), null);
  assert.equal(I.motifFinal(I.MOTIF_AUTRE, "x".repeat(201)), null);
  for (const m of I.MOTIFS_REIMPRESSION) assert.ok(m.length >= I.MOTIF_LONGUEUR_MIN);
});

test("identifiant de lot : UUID différent à chaque lot (accepté par l'API)", () => {
  const a = I.nouvelIdLot();
  assert.match(a, /^[0-9a-f-]{36}$/);
  assert.notEqual(I.nouvelIdLot(), a);
});
