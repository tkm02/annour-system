// Tests de lib/nav-ui.ts (coque du back-office : entrée active, groupes, fil d'Ariane, initiales)
import { test } from "node:test";
import assert from "node:assert/strict";

import { NAVIGATION, canAccess, navigationFor } from "../lib/navigation.ts";
import { activeHref, breadcrumbFor, groupBySection, initials, SUB_PAGE_LABELS } from "../lib/nav-ui.ts";
import { ROLES } from "../lib/roles.ts";

test("entrée active : correspondance exacte, sous-page, entrée la plus précise", () => {
  const admin = navigationFor("admin");
  assert.equal(activeHref(admin, "/dashboard"), "/dashboard");
  assert.equal(activeHref(admin, "/seminaristes/ajouter"), "/seminaristes");
  assert.equal(activeHref(admin, "/finance/paiements"), "/finance/paiements");
  // F-46 : Sorties a sa propre entrée dans le menu de l'administration
  assert.equal(activeHref(admin, "/finance/sorties"), "/finance/sorties");
  assert.equal(activeHref(navigationFor("scientifique"), "/seminaristes/ajouter"), "/seminaristes");
  assert.equal(activeHref(admin, "/notesx"), null);
  assert.equal(activeHref(admin, "/"), null);
});

test("groupes : ordre conservé, entrées d'une section contiguës dans chaque menu", () => {
  for (const role of ROLES) {
    const items = navigationFor(role);
    const sections = groupBySection(items);
    assert.deepEqual(sections.flatMap((s) => s.items), items, role);
    const order = items.map((i) => i.section).filter((s, i, a) => i === 0 || a[i - 1] !== s);
    assert.equal(new Set(order).size, order.length, `${role} : section non contiguë`);
  }
  // TAF lot 3 : la section « Administration » (Gérer les accès) n'apparaît que pour le super_admin
  const sectionsAdmin = ["Pilotage", "Séminaristes", "Comité d'organisation", "Accueil", "Pédagogie", "Finances", "Santé"];
  assert.deepEqual(groupBySection(navigationFor("admin")).map((s) => s.title), sectionsAdmin);
  assert.deepEqual(groupBySection(navigationFor("super_admin")).map((s) => s.title), [...sectionsAdmin, "Administration"]);
});

test("chaque entrée a une section et un lien unique par rôle", () => {
  for (const [role, items] of Object.entries(NAVIGATION)) {
    for (const item of items) assert.ok(item.section && item.section.trim(), `${role} → ${item.href}`);
    assert.equal(new Set(items.map((i) => i.href)).size, items.length, role);
  }
});

test("fil d'Ariane", () => {
  const admin = navigationFor("admin");
  assert.deepEqual(breadcrumbFor(admin, "/seminaristes"), [{ label: "Séminaristes" }]);
  assert.deepEqual(breadcrumbFor(admin, "/badges"), [{ label: "Séminaristes" }, { label: "Badges" }]);
  assert.deepEqual(breadcrumbFor(admin, "/seminaristes/ajouter", SUB_PAGE_LABELS), [
    { label: "Séminaristes", href: "/seminaristes" },
    { label: "Ajouter un séminariste" },
  ]);
  assert.deepEqual(breadcrumbFor(admin, "/finance/sorties", SUB_PAGE_LABELS), [{ label: "Finances" }, { label: "Sorties" }]);
  assert.deepEqual(breadcrumbFor(admin, "/inconnu"), []);
});

test("initiales", () => {
  assert.equal(initials("admin"), "AD");
  assert.equal(initials("jean.dupont"), "JD");
  assert.equal(initials("  "), "?");
  assert.equal(initials(undefined), "?");
});

test("F-46 : menu de l'administration — toutes les pages Finances et Santé autorisées, rien de plus", () => {
  for (const role of ["admin", "super_admin"]) {
    const hrefs = navigationFor(role).map((i) => i.href);
    for (const href of ["/finance", "/finance/entrees", "/finance/sorties", "/finance/paiements", "/finance/rapports",
      "/sante", "/sante/seminaristes", "/sante/consultations"]) assert.ok(hrefs.includes(href), `${role} → ${href}`);
  }
  // Aucun lien de menu vers une page que le rôle ne peut pas ouvrir
  for (const [role, items] of Object.entries(NAVIGATION)) {
    for (const item of items) assert.ok(canAccess(role, item.href), `${role} → ${item.href}`);
  }
  assert.ok(!navigationFor("admin").some((i) => i.href === "/acces"));
});
