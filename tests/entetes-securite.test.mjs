// Tests de lib/entetes-securite.mjs (en-têtes HTTP de next.config.mjs)
import { test } from "node:test";
import assert from "node:assert/strict";

import { entetesSecurite, origineApi, politiqueContenu } from "../lib/entetes-securite.mjs";

const directive = (csp, nom) => csp.split("; ").find((d) => d.startsWith(`${nom} `));

test("origine de l'API : chemin retiré, valeur absente ou invalide ignorée", () => {
  assert.equal(origineApi("https://api.example.invalid/api/v1"), "https://api.example.invalid");
  for (const url of [undefined, "", "pas une url", "data:text/plain,x"]) assert.equal(origineApi(url), null);
});

test("CSP : aucun script tiers ni eval, API autorisée, page non intégrable ailleurs", () => {
  const csp = politiqueContenu("https://api.example.invalid/api/v1");
  assert.equal(directive(csp, "script-src"), "script-src 'self' 'unsafe-inline'");
  assert.match(directive(csp, "connect-src"), / https:\/\/api\.example\.invalid$/);
  assert.equal(directive(csp, "frame-ancestors"), "frame-ancestors 'self'");
  assert.equal(directive(csp, "object-src"), "object-src 'none'");
  assert.doesNotMatch(politiqueContenu(undefined), /undefined|null/);
});

test("CSP en production seulement, autres en-têtes toujours présents", () => {
  const cles = (production) => entetesSecurite({ apiUrl: "https://api.example.invalid", production }).map((e) => e.key);
  assert.ok(cles(true).includes("Content-Security-Policy"));
  assert.ok(!cles(false).includes("Content-Security-Policy"));
  for (const cle of ["X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy"]) {
    assert.ok(cles(false).includes(cle), cle);
  }
});

test("CSP stricte des images en Report-Only (F-39) : Cloudinary seulement, politique appliquée inchangée", () => {
  const entetes = entetesSecurite({ apiUrl: "https://api.example.invalid", production: true });
  const valeur = (cle) => entetes.find((e) => e.key === cle)?.value ?? "";
  assert.equal(directive(valeur("Content-Security-Policy"), "img-src"), "img-src 'self' data: blob: https:");
  assert.equal(directive(valeur("Content-Security-Policy-Report-Only"), "img-src"),
    "img-src 'self' data: blob: https://res.cloudinary.com");
  assert.equal(directive(valeur("Content-Security-Policy-Report-Only"), "script-src"), "script-src 'self' 'unsafe-inline'");
  assert.ok(!entetesSecurite({ apiUrl: "", production: false }).some((e) => e.key.startsWith("Content-Security")));
});
