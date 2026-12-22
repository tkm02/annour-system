// TAF lot 3 : règles de mot de passe, jeton des liens, client comptesApi et erreurs structurées de l'API
import "./helpers/resolution-ts.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  contientInfoPersonnelle, jetonDepuisLien, reglesMotDePasse, reglesRespectees, sansJeton,
} from "../lib/mot-de-passe.ts";
import { libelleEvenement, libelleFormulaire, tonEvenement } from "../lib/comptes.ts";

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.window = { location: { pathname: "/activer", href: "/activer" } };

const calls = [];
let responder = () => new Response("{}", { status: 200 });
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), method: init.method ?? "GET", body: init.body, headers: Object.fromEntries(new Headers(init.headers)) });
  return responder(String(url));
};
const api = await import("../lib/api.ts");
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const path = (i = 0) => calls[i].url.replace(/^.*\/api\/v1/, "");
const JETON = "Jeton_Fictif-0123456789abcdefghijklmnop";

beforeEach(() => {
  store.clear();
  calls.length = 0;
  responder = () => json({});
});

// ---------------------------------------------------------------------------
// Règles de mot de passe (affichage ; l'API reste seule juge)
// ---------------------------------------------------------------------------

test("journal : événements d'administration des comptes libellés, changements d'accès signalés", () => {
  for (const type of ["role_modifie", "email_modifie", "mot_de_passe_admin", "compte_active", "compte_desactive",
    "compte_modifie", "sessions_fermees"]) {
    assert.notEqual(libelleEvenement(type), type, type);
  }
  assert.equal(tonEvenement("role_modifie"), "warning");
  assert.equal(tonEvenement("compte_active"), "success");
  assert.equal(tonEvenement("sessions_fermees"), "neutral");
});

test("règles : longueur 10, informations personnelles, confirmation", () => {
  const etat = (mot, conf = mot) => Object.fromEntries(reglesMotDePasse(mot, conf, ["kawa", "Awa Fatou"]).map((r) => [r.id, r.ok]));
  assert.deepEqual(etat("Court-1"), { longueur: false, personnel: true, identique: true });
  assert.deepEqual(etat("Tamarin-Bleu-48"), { longueur: true, personnel: true, identique: true });
  assert.deepEqual(etat("Tamarin-Bleu-48", "autre"), { longueur: true, personnel: true, identique: false });
  assert.equal(etat("Ma-cle-KAWA-2026").personnel, false);
  assert.equal(etat("fatou-et-moi-77").personnel, false);
  assert.equal(etat("").personnel, false);
  assert.equal(reglesRespectees(reglesMotDePasse("Tamarin-Bleu-48", "Tamarin-Bleu-48", ["kawa"])), true);
  assert.equal(reglesRespectees(reglesMotDePasse("x".repeat(129), "x".repeat(129))), false);
});

test("informations personnelles : accents et morceaux courts ignorés", () => {
  assert.equal(contientInfoPersonnelle("ma-cle-kone-2026", ["KONÉ"]), true);
  assert.equal(contientInfoPersonnelle("Tamarin-Bleu-48", ["Al", "Bo"]), false);   // moins de 3 caractères
  assert.equal(contientInfoPersonnelle("Tamarin-Bleu-48", [null, undefined, ""]), false);
});

test("jeton : lu dans #jeton= (B-50) puis ?jeton= (anciens liens), refusé s'il est malformé", () => {
  assert.equal(jetonDepuisLien(`#jeton=${JETON}`, ""), JETON);
  assert.equal(jetonDepuisLien("", `?jeton=${JETON}`), JETON);
  assert.equal(jetonDepuisLien(`#jeton=${JETON}`, "?jeton=autre-jeton-fictif-0123456789"), JETON);   // fragment d'abord
  assert.equal(jetonDepuisLien("#jeton=court", `?jeton=${JETON}`), JETON);
  assert.equal(jetonDepuisLien("", "?jeton=court"), null);
  assert.equal(jetonDepuisLien("#jeton=<script>alert(1)</script>xxxxxxxxxxxxxxx", ""), null);
  assert.equal(jetonDepuisLien("#section", ""), null);
  assert.equal(jetonDepuisLien("", ""), null);
});

test("jeton retiré des adresses, dans la requête comme dans le fragment", () => {
  assert.equal(sansJeton(`https://backoffice.annour.ci/activer?jeton=${JETON}`), "https://backoffice.annour.ci/activer");
  assert.equal(sansJeton(`https://backoffice.annour.ci/activer#jeton=${JETON}`), "https://backoffice.annour.ci/activer");
  assert.equal(sansJeton(`/reinitialiser?jeton=${JETON}&x=1#h`), "/reinitialiser?x=1#h");
  assert.equal(sansJeton(`/reinitialiser?x=1#jeton=${JETON}`), "/reinitialiser?x=1");
  assert.equal(sansJeton("/dashboard?page=2#onglet"), "/dashboard?page=2#onglet");
});

// ---------------------------------------------------------------------------
// Client comptesApi
// ---------------------------------------------------------------------------

test("parcours publics : routes POST et corps", async () => {
  await api.comptesApi.verifierLien(JETON, "activation");
  await api.comptesApi.activer(JETON, "Tamarin-Bleu-48");
  await api.comptesApi.motDePasseOublie("kawa");
  await api.comptesApi.reinitialiser(JETON, "Tamarin-Bleu-48");
  assert.deepEqual(calls.map((c) => [c.method, path(calls.indexOf(c))]), [
    ["POST", "/admin/auth/jeton/verifier"], ["POST", "/admin/auth/activation"],
    ["POST", "/admin/auth/mot-de-passe-oublie"], ["POST", "/admin/auth/reinitialisation"],
  ]);
  assert.deepEqual(JSON.parse(calls[0].body), { jeton: JETON, usage: "activation" });
  assert.deepEqual(JSON.parse(calls[2].body), { identifier: "kawa" });
  assert.equal(calls[0].headers.authorization, undefined);   // hors session : aucun token envoyé
});

test("gestion des accès : aperçu, génération (sélection facultative), lien, journal paginé", async () => {
  store.set("authToken", "tok-fictif");
  await api.comptesApi.apercuComptesCO();
  await api.comptesApi.genererComptesCO();
  await api.comptesApi.genererComptesCO(["a".repeat(24)]);
  await api.comptesApi.envoyerLien("b".repeat(24));
  responder = () => json([], 200, { "X-Total-Count": "120" });
  const page = await api.comptesApi.journal(3, 50, { type: "login_echec" });
  assert.equal(path(0), "/admin/comptes-co/apercu");
  assert.equal(path(1), "/admin/comptes-co/generer");
  assert.deepEqual(JSON.parse(calls[1].body), {});
  assert.deepEqual(JSON.parse(calls[2].body), { participation_ids: ["a".repeat(24)] });
  assert.equal(path(3), `/admin/comptes/${"b".repeat(24)}/envoyer-lien`);
  assert.equal(path(4), "/admin/comptes/journal?skip=100&limit=50&type=login_echec");
  assert.equal(page.total, 120);
  assert.ok(calls.every((c) => c.headers.authorization === "Bearer tok-fictif"));
});

test("journal des accès santé (lot 4) : filtres et pagination", async () => {
  store.set("authToken", "tok-fictif");
  responder = () => json([], 200, { "X-Total-Count": "7" });
  const page = await api.comptesApi.journalSante(2, 50, { action: "LIST_INSCRIPTIONS", role: "admin", cible: "" });
  assert.equal(path(0), "/admin/comptes/journal-sante?skip=50&limit=50&action=LIST_INSCRIPTIONS&role=admin");
  assert.equal(page.total, 7);
  assert.equal(calls[0].headers.authorization, "Bearer tok-fictif");
});

test("création d'un compte sans mot de passe : champ absent du corps", async () => {
  store.set("authToken", "tok-fictif");
  await api.usersApi.createUser({ email: "n@an-nour-fictif.org", username: "nfatou", nom: "NDIAYE", prenom: "Fatou", role: "sante" });
  assert.equal("password" in JSON.parse(calls[0].body), false);
});

test("lien refusé : message et code lus dans le détail structuré de l'API", async () => {
  responder = () => json({ detail: { code: "expire", message: "Ce lien a expiré. Demandez un nouveau lien." } }, 400);
  await assert.rejects(api.comptesApi.activer(JETON, "Tamarin-Bleu-48"), (err) => {
    assert.equal(err.status, 400);
    assert.equal(err.message, "Ce lien a expiré. Demandez un nouveau lien.");
    assert.equal(api.etatLien(err), "expire");
    return true;
  });
  responder = () => json({ detail: "Le mot de passe doit contenir au moins 10 caractères" }, 422);
  await assert.rejects(api.comptesApi.activer(JETON, "court"), (err) => {
    assert.equal(api.etatLien(err), null);
    assert.match(err.message, /10 caractères/);
    return true;
  });
  assert.equal(api.etatLien(new Error("x")), null);
  assert.equal(api.buildApiError(400, JSON.stringify({ detail: { code: "autre" } })).message, "Requête invalide.");
});

test("parcours publics : jamais le jeton de session d'un compte déjà connecté, pas de déconnexion sur erreur", async () => {
  store.set("authToken", "tok-autre-compte");
  await api.comptesApi.verifierLien(JETON, "activation");
  await api.comptesApi.activer(JETON, "Tamarin-Bleu-48");
  await api.comptesApi.motDePasseOublie("kawa");
  await api.comptesApi.reinitialiser(JETON, "Tamarin-Bleu-48");
  assert.ok(calls.every((c) => c.headers.authorization === undefined));
  responder = () => json({ detail: "x" }, 401);
  await assert.rejects(api.comptesApi.activer(JETON, "Tamarin-Bleu-48"));
  assert.equal(store.get("authToken"), "tok-autre-compte");
  // Les appels authentifiés gardent le jeton
  responder = () => json({});
  await api.comptesApi.apercuComptesCO();
  assert.equal(calls.at(-1).headers.authorization, "Bearer tok-autre-compte");
});

test("verrouillages des formulaires publics (B-33) : route super_admin et libellés", async () => {
  store.set("authToken", "tok-fictif");
  await api.comptesApi.verrouillages();
  assert.equal(path(calls.length - 1), "/admin/comptes/verrouillages");
  assert.equal(libelleFormulaire("recensement_co"), "Recensement CO");
  assert.equal(libelleFormulaire("reinscription"), "Réinscription");
  assert.equal(libelleFormulaire("inconnu"), "inconnu");
});
