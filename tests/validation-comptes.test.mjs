// F-47 : erreurs par champ des formulaires Connexion et Accès (données fictives)
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  ORDRE_CHAMPS_COMPTE, erreursCompte, erreursConnexion, premierChampEnErreur,
} from "../lib/validation-comptes.ts";

const VALIDE = { email: "fictif@exemple.ci", username: "fictif.un", password: "", nom: "Fictif", prenom: "Un" };
const OPTIONS = { motDePasseObligatoire: false, motDePasseMin: 10 };

test("connexion : chaque champ vide a son message, espaces seuls compris", () => {
  assert.deepEqual(erreursConnexion({ identifiant: "  ", motDePasse: "" }), {
    identifiant: "Saisissez votre nom d'utilisateur ou votre email.", motDePasse: "Saisissez votre mot de passe.",
  });
  assert.deepEqual(erreursConnexion({ identifiant: "fictif", motDePasse: "x" }), {});
});

test("compte : formulaire valide sans mot de passe (lien d'activation)", () => {
  assert.deepEqual(erreursCompte(VALIDE, OPTIONS), {});
});

test("compte : champs obligatoires et email mal formé", () => {
  const erreurs = erreursCompte({ email: "pas-un-email", username: " ", password: "", nom: "", prenom: "" }, OPTIONS);
  assert.deepEqual(Object.keys(erreurs).sort(), ["email", "nom", "prenom", "username"]);
  assert.match(erreurs.email, /invalide/);
  assert.equal(erreursCompte({ ...VALIDE, email: "" }, OPTIONS).email, "L'email est obligatoire.");
});

test("compte : mot de passe obligatoire si l'administrateur le définit, longueur minimale sinon facultatif", () => {
  assert.equal(erreursCompte(VALIDE, { ...OPTIONS, motDePasseObligatoire: true }).password, "Le mot de passe est obligatoire.");
  assert.match(erreursCompte({ ...VALIDE, password: "court" }, OPTIONS).password, /au moins 10 caractères/);
  assert.equal(erreursCompte({ ...VALIDE, password: "assez-long-1" }, OPTIONS).password, undefined);
});

test("focus : premier champ en erreur dans l'ordre du formulaire", () => {
  assert.equal(premierChampEnErreur({ nom: "x", username: "y" }, ORDRE_CHAMPS_COMPTE), "username");
  assert.equal(premierChampEnErreur({}, ORDRE_CHAMPS_COMPTE), null);
  assert.equal(premierChampEnErreur({ motDePasse: "x" }, ["identifiant", "motDePasse"]), "motDePasse");
});
