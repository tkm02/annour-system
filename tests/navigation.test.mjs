// Tests de lib/navigation.ts (F-Q1 : pages et menus par rôle, alignés sur les droits de l'API)
import { test } from "node:test";
import assert from "node:assert/strict";

import { NAVIGATION, allowedRolesFor, canAccess, homeFor, navigationFor } from "../lib/navigation.ts";
import { ROLES } from "../lib/roles.ts";

test("matrice : préfixe le plus précis, pages publiques hors matrice", () => {
  assert.deepEqual(allowedRolesFor("/seminaristes/ajouter"), ["super_admin", "admin"]);
  assert.deepEqual(allowedRolesFor("/seminaristes"), ["super_admin", "admin", "scientifique"]);
  assert.deepEqual(allowedRolesFor("/finance/sorties"), ["super_admin", "admin", "finances"]);
  assert.deepEqual(allowedRolesFor("/sante/consultations"), ["super_admin", "admin", "sante"]);
  assert.equal(allowedRolesFor("/inscription"), null);
  assert.equal(allowedRolesFor("/"), null);
  // « /notes-x » ne doit pas hériter d'un préfixe voisin
  assert.equal(allowedRolesFor("/notesx"), null);
});

test("onglet Notes retiré (2026-12-18) : plus de page ni d'entrée de menu, Évaluations reste au menu", () => {
  assert.equal(allowedRolesFor("/notes"), null);
  for (const role of ROLES) {
    const hrefs = navigationFor(role).map((i) => i.href);
    assert.ok(!hrefs.includes("/notes"), role);
    if (["super_admin", "admin", "scientifique"].includes(role)) assert.ok(hrefs.includes("/attributions"), role);
  }
});

test("accès refusé aux rôles non prévus (ex. finances sur la liste des séminaristes, santé sur les finances)", () => {
  assert.equal(canAccess("finances", "/seminaristes"), false); // 403 côté API
  assert.equal(canAccess("finances", "/dashboard"), false);
  assert.equal(canAccess("scientifique", "/sante"), false);
  assert.equal(canAccess("finances", "/sante/seminaristes"), false);
  assert.equal(canAccess("sante", "/finance/paiements"), false);
  assert.equal(canAccess("scientifique", "/finance"), false);
  assert.equal(canAccess("admin", "/finance/paiements"), true);
  assert.equal(canAccess(null, "/acces"), false);
  assert.equal(canAccess(undefined, "/inscription"), true);
});

test("TAF lot 3 : gestion des accès réservée au super_admin, qui garde toutes les pages de l'administration", () => {
  assert.deepEqual(allowedRolesFor("/acces"), ["super_admin"]);
  for (const role of ["admin", "scientifique", "finances", "sante"]) assert.equal(canAccess(role, "/acces"), false, role);
  assert.ok(navigationFor("super_admin").some((i) => i.href === "/acces"));
  assert.ok(!navigationFor("admin").some((i) => i.href === "/acces"));
  const admin = navigationFor("admin").map((i) => i.href);
  // Le super_admin a en plus le compte Wave (2026-12-14) et l'archive des membres CO 2025 (2026-12-15)
  const enPlus = ["/acces", "/finance/wave", "/membres-co", "/parametres-edition"];
  assert.deepEqual(navigationFor("super_admin").map((i) => i.href).filter((h) => !enPlus.includes(h)), admin);
  for (const href of enPlus) assert.ok(!admin.includes(href), href);
  for (const [prefix] of [["/dashboard"], ["/finance"], ["/sante"], ["/scientifique"], ["/badges"]]) {
    assert.equal(canAccess("super_admin", prefix), true, prefix);
  }
  assert.equal(homeFor("super_admin"), "/dashboard");
});

test("aucun lien de menu vers une page interdite au rôle", () => {
  for (const role of ROLES) {
    const items = navigationFor(role);
    assert.ok(items.length > 0, role);
    for (const item of items) assert.ok(canAccess(role, item.href), `${role} → ${item.href}`);
  }
});

test("menus cibles : liens morts retirés, tableau de bord par rôle", () => {
  const hrefs = Object.values(NAVIGATION).flat().map((i) => i.href);
  assert.ok(!hrefs.includes("/finance/tickets") && !hrefs.includes("/finance/payments"));
  assert.deepEqual(navigationFor("finances").map((i) => i.href),
    ["/finance", "/finance/entrees", "/finance/sorties", "/finance/paiements", "/finance/wave", "/finance/rapports"]);
  assert.equal(homeFor("finances"), "/finance");
  assert.equal(homeFor("sante"), "/sante");
  assert.equal(homeFor("admin"), "/dashboard");
  assert.equal(homeFor("scientifique"), "/dashboard");
  assert.deepEqual(navigationFor("inconnu"), []);
});

test("recensement CO : page et menu réservés à l'administration, archive 2025 au super_admin", () => {
  assert.deepEqual(allowedRolesFor("/recensement-co"), ["super_admin", "admin"]);
  for (const role of ["scientifique", "finances", "sante"]) assert.equal(canAccess(role, "/recensement-co"), false, role);
  assert.equal(canAccess(null, "/recensement-co"), false);
  const hrefs = navigationFor("admin").map((i) => i.href);
  assert.ok(hrefs.includes("/recensement-co") && !hrefs.includes("/membres-co"));
  assert.deepEqual(allowedRolesFor("/membres-co"), ["super_admin"]);
  assert.equal(canAccess("admin", "/membres-co"), false);
  const menuSuper = navigationFor("super_admin");
  const index = menuSuper.findIndex((i) => i.href === "/recensement-co");
  assert.equal(menuSuper[index + 1].name, "Membres CO 2025 (archives)");
  for (const role of ["scientifique", "finances", "sante"]) {
    assert.ok(!navigationFor(role).some((i) => i.href === "/recensement-co"), role);
  }
});

test("compte Wave (2026-12-14) : finances et super_admin seulement, comme l'API", () => {
  assert.deepEqual(allowedRolesFor("/finance/wave"), ["super_admin", "finances"]);
  for (const role of ["admin", "scientifique", "sante"]) assert.equal(canAccess(role, "/finance/wave"), false, role);
  assert.ok(navigationFor("super_admin").some((i) => i.href === "/finance/wave"));
  assert.ok(!navigationFor("admin").some((i) => i.href === "/finance/wave"));
  // Sections contiguës : l'entrée suit « Paiements » dans le groupe Finances
  const hrefs = navigationFor("super_admin").map((i) => i.href);
  assert.equal(hrefs[hrefs.indexOf("/finance/paiements") + 1], "/finance/wave");
});

test("comité managérial (2026-12-24) : la seule page des indicateurs, qui est sa page d'accueil", () => {
  assert.equal(homeFor("manager"), "/pilotage");
  assert.deepEqual(navigationFor("manager").map((i) => i.href), ["/pilotage"]);
  assert.deepEqual(allowedRolesFor("/pilotage"), ["super_admin", "manager"]);
  assert.equal(canAccess("super_admin", "/pilotage"), true);
  for (const role of ["admin", "scientifique", "finances", "sante"]) assert.equal(canAccess(role, "/pilotage"), false, role);
  // Aucune autre page protégée : séminaristes, finances, santé, accès, tableau de bord nominatif
  for (const page of ["/dashboard", "/seminaristes", "/finance", "/sante", "/acces", "/recensement-co", "/badges",
    "/scientifique", "/presences", "/bulletins", "/parametres-edition", "/visiteurs", "/stands", "/feedback"]) {
    assert.equal(canAccess("manager", page), false, page);
  }
});
