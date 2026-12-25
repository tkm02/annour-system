// TAF lot 3 : logique de l'écran « Gestion des accès » (lib/comptes.ts), alignée sur l'API
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  LIBELLES_EVENEMENTS, actionLien, apresBascule, basculePossible, champCsv, csvComptes, estCompteCourant, libelleEvenement, navigateurCourt,
  peutBasculer, statutCompte, tonEvenement,
} from "../lib/comptes.ts";
import { ROLES_ATTRIBUABLES } from "../lib/roles.ts";

const enAttente = { is_active: false, en_attente_activation: true };
const actif = { is_active: true, en_attente_activation: false };
const desactive = { is_active: false, en_attente_activation: false };
const ancien = { is_active: true };   // compte antérieur au lot 3 (champ absent)

test("statut d'un compte", () => {
  assert.equal(statutCompte(enAttente), "en_attente");
  assert.equal(statutCompte(actif), "actif");
  assert.equal(statutCompte(desactive), "desactive");
  assert.equal(statutCompte(ancien), "actif");
});

test("lien proposé : activation si jamais activé, réinitialisation si actif, rien si désactivé (409 côté API)", () => {
  assert.equal(actionLien(enAttente).usage, "activation");
  assert.match(actionLien(enAttente).confirmation, /72 h/);
  assert.equal(actionLien(actif).usage, "reset");
  assert.match(actionLien(actif).confirmation, /1 h/);
  assert.equal(actionLien(desactive), null);
});

test("bascule activé / désactivé indisponible pour un compte en attente d'activation", () => {
  assert.equal(basculePossible(enAttente), false);
  assert.equal(basculePossible(actif), true);
  assert.equal(basculePossible(desactive), true);
});

test("compte courant : comparaison par id, sinon par nom d'utilisateur", () => {
  const moi = { id: "u-1", username: "kawa" };
  assert.equal(estCompteCourant({ id: "u-1", username: "kawa" }, moi), true);
  assert.equal(estCompteCourant({ id: "u-2", username: "kawa" }, moi), false, "id prioritaire");
  assert.equal(estCompteCourant({ id: "u-2", username: "kawa" }, { username: "kawa" }), true, "repli sur le nom");
  assert.equal(estCompteCourant({ id: "u-2", username: "awa" }, { username: "kawa" }), false);
  assert.equal(estCompteCourant({ id: "u-1", username: "kawa" }, null), false);
  assert.equal(estCompteCourant({ id: "u-1", username: "" }, { username: "" }), false, "nom vide jamais égal");
});

test("bascule par ligne (F-19) : jamais sur son propre compte ni sur un compte en attente", () => {
  const moi = { id: "u-1", username: "kawa" };
  assert.deepEqual(peutBasculer({ ...actif, id: "u-2", username: "awa" }, moi), { possible: true, raison: null });
  assert.deepEqual(peutBasculer({ ...desactive, id: "u-2", username: "awa" }, moi), { possible: true, raison: null });
  const soi = peutBasculer({ ...actif, id: "u-1", username: "kawa" }, moi);
  assert.equal(soi.possible, false);
  assert.match(soi.raison, /propre compte/);
  const attente = peutBasculer({ ...enAttente, id: "u-3", username: "fatou" }, moi);
  assert.equal(attente.possible, false);
  assert.match(attente.raison, /lien envoyé par email/);
  // Utilisateur connecté inconnu (session en cours de chargement) : la règle d'attente reste seule appliquée
  assert.equal(peutBasculer({ ...actif, id: "u-1", username: "kawa" }, null).possible, true);
});

test("journal : libellé et ton de chaque type de l'API", () => {
  const typesApi = ["login_ok", "login_echec", "login_bloque", "login_inactif", "activation", "reset_demande",
    "reset_ok", "lien_envoye", "lien_renvoye", "email_echec", "compte_genere", "compte_cree",
    "role_modifie", "email_modifie", "mot_de_passe_admin", "compte_active", "compte_desactive", "compte_modifie",
    "sessions_fermees"];
  assert.deepEqual(Object.keys(LIBELLES_EVENEMENTS).sort(), [...typesApi].sort());
  assert.equal(libelleEvenement("type_futur"), "type_futur");
  assert.equal(tonEvenement("login_echec"), "danger");
  assert.equal(tonEvenement("login_ok"), "success");
  assert.equal(tonEvenement("compte_genere"), "neutral");
});

test("navigateur résumé", () => {
  assert.equal(navigateurCourt(null), "—");
  assert.equal(navigateurCourt("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"),
    "Chrome (mobile)");
  assert.equal(navigateurCourt("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0"),
    "Edge (ordinateur)");
  assert.equal(navigateurCourt("Mozilla/5.0 (Macintosh) Gecko/20100101 Firefox/133.0"), "Firefox (ordinateur)");
});

test("export CSV : formules neutralisées, guillemets et séparateurs échappés", () => {
  assert.equal(champCsv('=HYPERLINK("http://x","Ouvrir")'), `"'=HYPERLINK(""http://x"",""Ouvrir"")"`);
  for (const debut of ["+", "-", "@", "\t", "\r"]) assert.ok(champCsv(`${debut}1+1`).replace(/^"/, "").startsWith("'"), debut);
  assert.equal(champCsv("KONÉ, Awa"), '"KONÉ, Awa"');
  assert.equal(champCsv("kawa"), "kawa");
  assert.equal(champCsv(null), "");
  assert.equal(champCsv("Jean-Marc"), "Jean-Marc");   // tiret au milieu : inchangé
});

test("super_admin non attribuable depuis l'interface (décision du 2026-11-28)", () => {
  // manager (comité managérial, 2026-12-24) : attribuable à la main, comme les autres comités
  assert.deepEqual(ROLES_ATTRIBUABLES, ["admin", "scientifique", "finances", "sante", "manager"]);
});

test("bascule (B-55) : un compte bloqué jamais activé redevient en attente, pas actif", () => {
  const bloque = { is_active: false, en_attente_activation: false };
  const apres = apresBascule(bloque, { message: "Compte débloqué", is_active: false });
  assert.equal(statutCompte(apres), "en_attente");
  assert.equal(statutCompte(apresBascule(actif, { is_active: false })), "desactive");
  assert.equal(statutCompte(apresBascule({ is_active: false, en_attente_activation: false }, { is_active: true })), "actif");
  // Réponse inattendue : bascule supposée réussie
  assert.equal(apresBascule(actif, null).is_active, false);
});

test("export CSV des comptes (F-22) : en-tête, BOM, statut et rôle, formules neutralisées", () => {
  const csv = csvComptes([
    { username: "fictif.un", email: "un@exemple.ci", nom: "dupont", prenom: "Awa", role: "admin", ...actif },
    { username: "=cmd", email: "deux@exemple.ci", nom: null, prenom: "Nom, Prénom", role: "sante", ...enAttente },
  ], (role) => `R:${role}`);
  assert.ok(csv.startsWith("\uFEFF"));
  const lignes = csv.slice(1).split("\n");
  assert.equal(lignes[0], "Nom d'utilisateur,Email,Nom,Prénom,Rôle,Statut");
  assert.equal(lignes[1], "fictif.un,un@exemple.ci,DUPONT,Awa,R:admin,Activé");
  assert.equal(lignes[2].split(",")[0], "'=cmd");
  assert.ok(lignes[2].includes('"Nom, Prénom"'));
  assert.equal(lignes.length, 3);
});
