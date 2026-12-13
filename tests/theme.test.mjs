// Tests du thème clair / sombre (ADR 0003) : choix proposés et complétude des jetons sombres
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { THEME_DEFAULT, THEME_OPTIONS, THEME_STORAGE_KEY, themeChoice } from "../lib/theme.ts";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

/** Noms des variables déclarées dans le premier bloc `sélecteur { … }` du fichier. */
function declared(selector) {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `bloc ${selector} absent`);
  const body = css.slice(start, css.indexOf("}", start));
  return new Set([...body.matchAll(/^\s*(--[\w-]+)\s*:/gm)].map((m) => m[1]));
}

test("thème : clair, sombre et système, système par défaut", () => {
  assert.deepEqual(THEME_OPTIONS.map((o) => o.value), ["light", "dark", "system"]);
  assert.deepEqual(THEME_OPTIONS.map((o) => o.label), ["Clair", "Sombre", "Système"]);
  assert.equal(THEME_DEFAULT, "system");
  assert.equal(THEME_STORAGE_KEY, "annour-theme");
});

test("thème : une valeur inconnue du stockage local revient au système", () => {
  assert.equal(themeChoice("dark"), "dark");
  assert.equal(themeChoice("light"), "light");
  assert.equal(themeChoice("system"), "system");
  for (const v of [undefined, null, "", "sepia", "DARK", 1, {}]) assert.equal(themeChoice(v), "system", String(v));
});

test("mode sombre : chaque rôle de :root est redéfini dans .dark", () => {
  const root = declared(":root");
  const dark = declared(".dark");
  // Les jetons de marque --an-* sont des constantes de palette, pas des rôles : non redéfinis
  const roles = [...root].filter((name) => !name.startsWith("--an-") && name !== "--radius");
  assert.ok(roles.length > 50, "lecture des rôles de :root");
  assert.deepEqual(roles.filter((name) => !dark.has(name)), [], "rôles sans valeur sombre");
});

test("mode sombre : color-scheme déclaré pour les contrôles natifs", () => {
  assert.match(css, /:root \{\s*color-scheme: light;/);
  assert.match(css, /\.dark \{\s*color-scheme: dark;/);
});
