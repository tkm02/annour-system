// Tests de l'édition consultée (lib/api.ts, correctif du 2026-11-29) : ?edition= ajouté aux seules lectures
// concernées, seulement pour le super_admin ayant choisi une archive ; l'API reste seule juge (403 sinon).
import "./helpers/resolution-ts.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const local = new Map();
const session = new Map();
const fauxStockage = (map) => ({
  getItem: (k) => map.get(k) ?? null,
  setItem: (k, v) => map.set(k, String(v)),
  removeItem: (k) => map.delete(k),
});
globalThis.localStorage = fauxStockage(local);
globalThis.sessionStorage = fauxStockage(session);
globalThis.window = { location: { pathname: "/dashboard", href: "/dashboard" } };

const calls = [];
globalThis.fetch = async (url, init) => {
  calls.push({ url, method: init.method ?? "GET" });
  return new Response("{}", { status: 200 });
};

const {
  EDITION_COURANTE, EDITIONS_ARCHIVES, anneeEdition, apiRequest, authApi, editionConsultee, withEdition,
} = await import("../lib/api.ts");

const ARCHIVE = EDITIONS_ARCHIVES[0];
const connecter = (role) => {
  local.set("authToken", "jeton-fictif");
  local.set("user", JSON.stringify({ id: "1", username: "fictif", role }));
};

beforeEach(() => {
  local.clear();
  session.clear();
  calls.length = 0;
});

test("codes d'édition dérivés de l'année de l'édition", () => {
  assert.equal(EDITION_COURANTE, "ANNOUR26");
  assert.deepEqual([...EDITIONS_ARCHIVES], ["ANNOUR25"]);
  assert.equal(anneeEdition("ANNOUR25"), "2025");
});

test("sans archive choisie : adresses inchangées", () => {
  connecter("super_admin");
  assert.equal(withEdition("/registrations/stats/global"), "/registrations/stats/global");
});

test("super_admin en archive : ?edition= ajouté aux lectures concernées, paramètres conservés", () => {
  connecter("super_admin");
  editionConsultee.set(ARCHIVE);
  assert.equal(withEdition("/finances/dashboard"), `/finances/dashboard?edition=${ARCHIVE}`);
  assert.equal(withEdition("/scientific/seminaristes?page=2&limit=100"),
    `/scientific/seminaristes?page=2&limit=100&edition=${ARCHIVE}`);
  assert.equal(withEdition("/registrations?edition=X"), "/registrations?edition=X");   // déjà précisé
  assert.equal(withEdition("/admin/feedback?skip=0&limit=20"), `/admin/feedback?skip=0&limit=20&edition=${ARCHIVE}`);
  assert.equal(withEdition("/admin/feedback/analytics"), `/admin/feedback/analytics?edition=${ARCHIVE}`);
});

test("archive : écritures, fiches et autres routes inchangées (le recensement CO a son propre filtre)", () => {
  connecter("super_admin");
  editionConsultee.set(ARCHIVE);
  assert.equal(withEdition("/finances/sorties", "POST"), "/finances/sorties");
  assert.equal(withEdition("/registrations/ANNOUR25-NASSR-001"), "/registrations/ANNOUR25-NASSR-001");
  assert.equal(withEdition("/admin/co/stats"), "/admin/co/stats");
  assert.equal(withEdition("/admin/feedback/0123", "DELETE"), "/admin/feedback/0123");
});

test("autre rôle : l'archive mémorisée est ignorée", () => {
  connecter("super_admin");
  editionConsultee.set(ARCHIVE);
  connecter("admin");   // même onglet, autre compte
  assert.equal(editionConsultee.get(), null);
  assert.equal(withEdition("/registrations"), "/registrations");
});

test("code inconnu refusé ; retour à l'édition courante", () => {
  connecter("super_admin");
  editionConsultee.set("ANNOUR10");
  assert.equal(editionConsultee.get(), null);
  editionConsultee.set(ARCHIVE);
  editionConsultee.set(null);
  assert.equal(editionConsultee.get(), null);
});

test("la déconnexion oublie l'archive choisie", () => {
  connecter("super_admin");
  editionConsultee.set(ARCHIVE);
  authApi.logout();
  assert.equal(session.size, 0);
});

test("la requête envoyée porte le paramètre", async () => {
  connecter("super_admin");
  editionConsultee.set(ARCHIVE);
  await apiRequest("/sante/statistiques");
  assert.match(calls[0].url, new RegExp(`/sante/statistiques\\?edition=${ARCHIVE}$`));
});
