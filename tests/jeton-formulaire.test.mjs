// Tests de lib/jeton-formulaire.ts (anti-robot du formulaire public d'inscription) — données fictives
import { test } from "node:test";
import assert from "node:assert/strict";

import { creerJetonFormulaire, formulaireExpire } from "../lib/jeton-formulaire.ts";

const serveur = (...jetons) => {
  let appels = 0;
  const charger = async () => {
    const jeton = jetons[Math.min(appels++, jetons.length - 1)];
    if (jeton instanceof Error) throw jeton;
    return { jeton_formulaire: jeton };
  };
  return { charger, appels: () => appels };
};

test("jeton préchargé réutilisé, renouvelé à la demande", async () => {
  const s = serveur("a", "b");
  const j = creerJetonFormulaire(s.charger, 0);
  await j.precharger();
  assert.equal(await j.obtenir(), "a");
  assert.equal(s.appels(), 1);
  assert.equal(await j.obtenir({ renouveler: true }), "b");
  assert.equal(await j.obtenir(), "b");
});

test("délai minimal respecté depuis la réception du jeton", async () => {
  const j = creerJetonFormulaire(serveur("a").charger, 120);
  const debut = Date.now();
  await j.obtenir();
  assert.ok(Date.now() - debut >= 110);
});

test("API injoignable : nouvel essai puis null, sans exception", async () => {
  const panne = serveur(new Error("réseau"));
  const j = creerJetonFormulaire(panne.charger, 0);
  await j.precharger();
  assert.equal(await j.obtenir(), null);
  assert.equal(panne.appels(), 2);
  const reprise = serveur(new Error("réseau"), "b");
  const k = creerJetonFormulaire(reprise.charger, 0);
  await k.precharger();
  assert.equal(await k.obtenir(), "b");
});

test("jeton refusé reconnu par le statut et le message", () => {
  const message = "Formulaire expiré ou envoyé trop vite, veuillez réessayer";
  assert.equal(formulaireExpire({ status: 400, message }), true);
  assert.equal(formulaireExpire({ status: 409, message }), false);
  assert.equal(formulaireExpire({ status: 400, message: "Requête invalide" }), false);
  assert.equal(formulaireExpire(null), false);
});
