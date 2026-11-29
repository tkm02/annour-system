// F-42 : champs santé d'un séminariste — `null` (masqué par l'API) distinct de « RAS », PUT limité aux champs modifiés
import { test } from "node:test";
import assert from "node:assert/strict";

const { santeFormulaire, santeAffichee, corpsModification, SANTE_NON_COMMUNIQUE } = await import("../lib/seminariste-sante.ts");

const fiche = (sante) => ({ nom: "Fictif", prenom: "Test", age: 15, allergie: "RAS", antecedent_medical: "Néant", ...sante });

test("formulaire : valeur réelle conservée, défaut si vide, champ vide si masqué (null)", () => {
  assert.equal(santeFormulaire("Arachide (fictive)", "allergie"), "Arachide (fictive)");
  assert.equal(santeFormulaire("", "allergie"), "RAS");
  assert.equal(santeFormulaire(undefined, "antecedent_medical"), "Néant");
  assert.equal(santeFormulaire(null, "allergie"), "");
  assert.equal(santeFormulaire(null, "antecedent_medical"), "");
});

test("reçu : une donnée masquée n'est jamais imprimée « RAS » / « Néant »", () => {
  assert.equal(santeAffichee(null, "allergie"), SANTE_NON_COMMUNIQUE);
  assert.equal(santeAffichee(null, "antecedent_medical"), SANTE_NON_COMMUNIQUE);
  assert.equal(santeAffichee("", "allergie"), "RAS");
  assert.equal(santeAffichee("Asthme (fictif)", "antecedent_medical"), "Asthme (fictif)");
});

test("PUT : champs santé non modifiés absents du corps (pas d'écrasement d'une valeur masquée)", () => {
  const initial = fiche({ allergie: santeFormulaire(null, "allergie"), antecedent_medical: santeFormulaire(null, "antecedent_medical") });
  const saisie = { ...initial, nom: "Fictif-Modifié" };
  const corps = corpsModification(initial, saisie);
  assert.equal(corps.nom, "Fictif-Modifié");
  assert.equal("allergie" in corps, false);
  assert.equal("antecedent_medical" in corps, false);
});

test("PUT : champ santé modifié envoyé, l'autre non", () => {
  const initial = fiche({});
  const corps = corpsModification(initial, { ...initial, allergie: "Pollen (fictif)" });
  assert.equal(corps.allergie, "Pollen (fictif)");
  assert.equal("antecedent_medical" in corps, false);
  assert.equal(corps.nom, "Fictif");
});

test("PUT : la saisie d'origine n'est pas modifiée", () => {
  const initial = fiche({});
  const saisie = { ...initial };
  corpsModification(initial, saisie);
  assert.equal(saisie.allergie, "RAS");
});
