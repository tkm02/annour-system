// Contrat des clients API des lots 2 à 5 : routes, méthodes, pagination X-Total-Count, téléchargement authentifié
import "./helpers/resolution-ts.mjs";
import { test, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.window = { location: { pathname: "/finance", href: "/finance" } };

const calls = [];
let responder = () => new Response("{}", { status: 200 });
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), method: init.method ?? "GET", body: init.body, headers: Object.fromEntries(new Headers(init.headers)) });
  return responder(String(url));
};

const api = await import("../lib/api.ts");
const json = (body, headers = {}) => new Response(JSON.stringify(body), { status: 200, headers });

beforeEach(() => {
  store.clear();
  calls.length = 0;
  responder = () => json({});
  store.set("authToken", "tok-fictif");
});

const path = (i = 0) => calls[i].url.replace(/^.*\/api\/v1/, "");

test("paiements : liste finances, détail et décision PATCH avec motif", async () => {
  await api.paymentsApi.list({ statut: "rejete", search: "Fictif", page: 2 });
  await api.paymentsApi.get("ANNOUR26-A-001");
  await api.paymentsApi.decide("ANNOUR26-A-001", { decision: "verifie", transaction_id: "TX", motif: "Relevé contrôlé" });
  assert.equal(path(0), "/finances/paiements?statut=rejete&search=Fictif&page=2&limit=20");
  assert.equal(path(1), "/registrations/ANNOUR26-A-001/paiement");
  assert.equal(calls[2].method, "PATCH");
  assert.deepEqual(JSON.parse(calls[2].body), { decision: "verifie", transaction_id: "TX", motif: "Relevé contrôlé" });
  assert.equal(calls[2].headers.authorization, "Bearer tok-fictif");
});

test("finances : routes et corps (suppression avec motif, restauration, rapports paginés)", async () => {
  await api.financeApi.getSorties({ categorie: "Transport", date_debut: "2026-10-01T00:00:00" });
  await api.financeApi.deleteSortie("SOR-1", "Saisie en double");
  await api.financeApi.restoreSortie("SOR-1");
  responder = () => json([], { "X-Total-Count": "45" });
  const rapports = await api.financeApi.getRapports({ page: 3, limit: 20 });
  assert.equal(path(0), "/finances/sorties?categorie=Transport&date_debut=2026-10-01T00%3A00%3A00&page=1&limit=20");
  assert.equal(calls[1].method, "DELETE");
  assert.deepEqual(JSON.parse(calls[1].body), { deleted_reason: "Saisie en double" });
  assert.equal(calls[2].method, "POST");
  assert.match(path(2), /^\/finances\/sorties\/SOR-1\/restore$/);
  assert.equal(path(3), "/finances/rapports?skip=40&limit=20");
  assert.equal(rapports.total, 45);
});

test("synchronisation : lecture de l'état seulement, jamais de montant_inscription", async () => {
  await api.financeApi.getSyncStatus();
  assert.equal(path(0), "/finances/sync/status");
  assert.equal(calls[0].method, "GET");
  assert.equal(Object.keys(api.financeApi).some((k) => /sync/i.test(k) && k !== "getSyncStatus"), false);
});

test("santé : consultations globales, création, export tracé, médecins actifs de rôle sante", async () => {
  await api.santeApi.getConsultations({ search: "Fictif" });
  await api.santeApi.createConsultation("M 1", { date_consultation: "2026-10-27T09:30:00Z", motif_consultation: "m",
    observations_diagnostic: "o", traitement_prescrit: "t" });
  await api.santeApi.exportConsultation("c1");
  responder = () => json([], { "X-Total-Count": "0" });
  await api.santeApi.getMedecins();
  assert.equal(path(0), "/sante/consultations?page=1&limit=20&search=Fictif");
  assert.equal(path(1), "/sante/patients/M%201/consultations");
  assert.equal(path(2), "/sante/consultations/c1/export");
  assert.equal(path(3), "/admin/users?skip=0&limit=1000&role=sante&is_active=true");
});

test("utilisateurs : pagination skip/limit et total X-Total-Count (F-A6), fermeture des sessions (F-A3)", async () => {
  responder = () => json([{ id: "u1" }], { "X-Total-Count": "27" });
  const res = await api.usersApi.getUsers(3, 10);
  assert.equal(path(0), "/admin/users?skip=20&limit=10");
  assert.equal(res.total, 27);
  responder = () => json({ message: "ok" });
  await api.usersApi.revokeSessions("u1");
  assert.equal(path(1), "/admin/users/u1/revoke-sessions");
  assert.equal(calls[1].method, "POST");
});

test("déconnexion de tous les appareils : session locale effacée même si l'appel échoue", async () => {
  responder = () => new Response('{"detail":"x"}', { status: 500 });
  await assert.rejects(api.authApi.logoutAll(), { name: "ApiError", status: 500 });
  assert.equal(path(0), "/admin/auth/logout-all");
  assert.equal(store.has("authToken"), false);
});

test("déconnexion : le cache des séminaristes (santé comprise) est vidé (F-43)", async (t) => {
  // Minuteur d'expiration du cache (5 min) simulé : le test ne dépend pas de l'heure et ne bloque pas le processus
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => { api.scientificApi.invalidateCache(); mock.timers.reset(); });
  responder = () => json({ data: [{ matricule: "ANNOUR26-T-001", allergie: "Fictive" }], total: 10000 });
  await api.scientificApi.getSeminaristes(1, 10000);
  const parChargement = calls.length;
  assert.equal(parChargement, 100);
  await api.scientificApi.getSeminaristes(1, 10000);
  assert.equal(calls.length, parChargement, "second appel servi par le cache");
  api.authApi.logout();
  await api.scientificApi.getSeminaristes(1, 10000);
  assert.equal(calls.length, 2 * parChargement, "après déconnexion, rechargement depuis l'API");
});

test("liste sans santé (B-57) : paramètre envoyé, cache de la liste complète ni lu ni rempli", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => { api.scientificApi.invalidateCache(); mock.timers.reset(); });
  responder = () => json({ data: [{ matricule: "ANNOUR26-T-001", allergie: null }], total: 1 });
  await api.scientificApi.getSeminaristesSansSante();
  // Badges et certificats : inscriptions vérifiées seulement (décision du 2026-12-22)
  assert.match(calls[0].url, /\/scientific\/seminaristes\?page=1&limit=100&sans_sante=true&inscription=verifiees$/);
  await api.scientificApi.getSeminaristes(1, 10000);
  assert.equal(calls.length, 2, "la liste complète ne reprend pas la liste sans santé");
  assert.doesNotMatch(calls[1].url, /sans_sante/);
  await api.scientificApi.getSeminaristesSansSante();
  assert.equal(calls.length, 3, "la liste sans santé ne reprend pas le cache de la liste complète");
});

test("notes : toutes les pages au-delà de 1 000 éléments", async () => {
  let n = 0;
  responder = (url) => {
    n += 1;
    const skip = Number(new URL(url).searchParams.get("skip"));
    const size = skip === 0 ? 1000 : 500;
    return json(Array.from({ length: size }, (_, i) => ({ id: `${skip + i}` })), { "X-Total-Count": "1500" });
  };
  const notes = await api.scientificApi.getNotes();
  assert.equal(notes.length, 1500);
  assert.equal(n, 2);
  assert.match(path(1), /skip=1000&limit=1000$/);
});

test("export Excel : fetch authentifié et nom de fichier de Content-Disposition", async () => {
  responder = () => new Response(new Blob(["xlsx"]), {
    status: 200, headers: { "Content-Disposition": 'attachment; filename="seminaristes_20261027_0930.xlsx"' },
  });
  const { blob, filename } = await api.adminApi.exportSeminaristesXlsx();
  assert.equal(calls[0].headers.authorization, "Bearer tok-fictif");
  assert.equal(filename, "seminaristes_20261027_0930.xlsx");
  assert.equal(await blob.text(), "xlsx");
  assert.equal(api.filenameFromContentDisposition("attachment; filename*=UTF-8''s%C3%A9minaristes.xlsx"), "séminaristes.xlsx");
  assert.equal(api.filenameFromContentDisposition(null), null);
});

test("bulletins : recalcul de l'année et formateurs / visiteurs / membres CO", async () => {
  await api.bulletinsApi.recalculer("AnNour25");
  await api.formateursApi.delete("f1");
  await api.visiteursApi.list(2, 20, "Fictif");
  await api.coApi.updateMembreCO("co1", { statut: "Responsable" });
  assert.equal(path(0), "/scientific/bulletins/recalculer?annee_scolaire=AnNour25");
  assert.equal(calls[0].method, "POST");
  assert.equal(path(1), "/scientific/formateurs/f1"); // lot 6 : nouvelle adresse (l'ancienne reste acceptée par l'API)
  assert.equal(calls[1].method, "DELETE");
  assert.equal(path(2), "/visiteurs?skip=20&limit=20&search=Fictif");
  assert.equal(calls[3].method, "PUT");
});

test("code mort retiré (routes inexistantes)", () => {
  assert.equal("getStats" in api.scientificApi, false);
  assert.equal("updateSeminaristeNiveau" in api.scientificApi, false);
});

test("ancien modèle de notes en lecture seule (onglet Notes retiré le 2026-12-18)", () => {
  for (const ecriture of ["createNote", "updateNote", "deleteNote", "deleteNotesByLibelle", "getNotesByLibelle"]) {
    assert.equal(ecriture in api.scientificApi, false, ecriture);
  }
  assert.equal(typeof api.scientificApi.getNotes, "function");
});

test("sortie de la Pépinière : route, méthode et corps du contrat", async () => {
  const corps = { dortoir_code: "NASSR", motif: "Motif fictif" };
  await api.scientificApi.sortirDeLaPepiniere("M/1", corps);
  assert.equal(`${calls[0].method} ${path(0)}`, "POST /admin/seminaristes/M%2F1/sortie-pepiniere");
  assert.deepEqual(JSON.parse(calls[0].body), corps);
});

test("paramètres de chemin encodés : scientifique, utilisateurs, avis (F-23)", async () => {
  const id = "a/../b?x=1#c"; // identifiant fictif contenant des caractères réservés
  const enc = "a%2F..%2Fb%3Fx%3D1%23c";
  await api.scientificApi.updateSeminariste(id, {});
  await api.scientificApi.deleteSeminariste(id, "doublon");
  await api.scientificApi.getBulletinByNumero(id);
  await api.scientificApi.getBulletins("M&statut=x");
  await api.usersApi.updateUser(id, {});
  await api.usersApi.toggleUserStatus(id, false);
  await api.feedbackApi.getOne(id);
  await api.feedbackApi.delete(id);
  assert.deepEqual(calls.map((c, i) => `${c.method} ${path(i)}`), [
    `PUT /admin/seminaristes/${enc}`,
    `DELETE /admin/seminaristes/${enc}?motif=doublon`,
    `GET /scientific/bulletins/${enc}`,
    "GET /scientific/bulletins?matricule=M%26statut%3Dx",
    `PUT /admin/users/${enc}`,
    `PATCH /admin/users/${enc}`,
    `GET /admin/feedback/${enc}`,
    `DELETE /admin/feedback/${enc}`,
  ]);
});

test("recensement CO : routes /admin/co/*, méthodes, corps, X-Total-Count et export authentifié", async () => {
  responder = () => json({ total: 0, data: [] });
  await api.recensementCoApi.getStats();
  await api.recensementCoApi.list({ commission: "Santé", statut: "a_verifier", q: "Fictif", skip: 20, limit: 20 });
  await api.recensementCoApi.get("p/1");
  await api.recensementCoApi.update("p1", { telephone: "0700000000", allergies: "" });
  await api.recensementCoApi.validate("p1");
  await api.recensementCoApi.reject("p1", "Fiche en double");
  await api.recensementCoApi.resolve("c1", { decision: "fusion", personne_id: "pers1" });
  await api.recensementCoApi.resolve("c1", { decision: "nouveau" });
  assert.equal(path(0), "/admin/co/stats");
  assert.equal(path(1), "/admin/co/participations?commission=Sant%C3%A9&statut=a_verifier&q=Fictif&skip=20&limit=20");
  assert.equal(path(2), "/admin/co/participations/p%2F1");
  assert.equal(calls[3].method, "PATCH");
  assert.deepEqual(JSON.parse(calls[3].body), { telephone: "0700000000", allergies: "" });
  assert.equal(path(4), "/admin/co/participations/p1/valider");
  assert.equal(calls[4].method, "POST");
  assert.equal(path(5), "/admin/co/participations/p1/rejeter");
  assert.deepEqual(JSON.parse(calls[5].body), { motif: "Fiche en double" });
  assert.equal(path(6), "/admin/co/correspondances/c1/resoudre");
  assert.deepEqual(JSON.parse(calls[6].body), { decision: "fusion", personne_id: "pers1" });
  assert.deepEqual(JSON.parse(calls[7].body), { decision: "nouveau" });
  for (const call of calls) assert.equal(call.headers.authorization, "Bearer tok-fictif");

  calls.length = 0;
  responder = () => json([{ id: "c1" }], { "X-Total-Count": "41" });
  const cas = await api.recensementCoApi.listCorrespondances({ skip: 20, limit: 20 });
  assert.equal(path(0), "/admin/co/correspondances?statut=ouverte&skip=20&limit=20");
  assert.equal(cas.total, 41);

  // Export PDF : route dédiée, journalisée par l'API, filtres transmis, authentifiée
  calls.length = 0;
  responder = () => json({ total: 1, data: [{ id: "p1" }] });
  const pdf = await api.recensementCoApi.exportFiches({ commission: "Santé", statut: "validee" });
  assert.equal(path(0), "/admin/co/export/fiches?commission=Sant%C3%A9&statut=validee");
  assert.equal(calls[0].method, "GET");
  assert.equal(calls[0].headers.authorization, "Bearer tok-fictif");
  assert.equal(pdf.total, 1);

  calls.length = 0;
  responder = () => new Response("csv", { status: 200, headers: { "Content-Disposition": 'attachment; filename="membres_co_ANNOUR26.csv"' } });
  const fichier = await api.recensementCoApi.export({ format: "csv", sexe: "F" });
  assert.equal(path(0), "/admin/co/export?format=csv&sexe=F");
  assert.equal(calls[0].headers.authorization, "Bearer tok-fictif");
  assert.equal(fichier.filename, "membres_co_ANNOUR26.csv");
});

test("recensement CO : 409 « cas à vérifier » remonté avec le message du serveur", async () => {
  responder = () => new Response(JSON.stringify({ detail: "Résolvez d'abord le cas à vérifier associé à cette fiche" }), { status: 409 });
  await assert.rejects(api.recensementCoApi.validate("p1"), (err) => {
    assert.equal(err.status, 409);
    assert.equal(err.message, "Résolvez d'abord le cas à vérifier associé à cette fiche");
    return true;
  });
});

test("réinscription (admin) : PATCH lier / délier, matricule encodé, token, erreur 409 remontée", async () => {
  await api.adminApi.setReinscription("FICT26-D01-004", "FICT25-D01-001");
  await api.adminApi.setReinscription("FICT26/D01", null);
  assert.equal(path(0), "/admin/seminaristes/FICT26-D01-004/reinscription");
  assert.equal(calls[0].method, "PATCH");
  assert.deepEqual(JSON.parse(calls[0].body), { matricule_precedent: "FICT25-D01-001" });
  assert.equal(calls[0].headers.authorization, "Bearer tok-fictif");
  assert.equal(path(1), "/admin/seminaristes/FICT26%2FD01/reinscription");
  assert.deepEqual(JSON.parse(calls[1].body), { matricule_precedent: null });
  responder = () => new Response(JSON.stringify({ detail: "Inscription déjà liée" }), { status: 409 });
  await assert.rejects(api.adminApi.setReinscription("FICT26-D01-004", "FICT25-D01-001"), (err) => {
    assert.equal(err.status, 409);
    assert.equal(err.detail, "Inscription déjà liée");
    return true;
  });
});

test("impressions des badges : état, lots, enregistrement et annulation (POST avec motif) ; 409 codé", async () => {
  await api.impressionsApi.etats();
  await api.impressionsApi.lots({ profil: "sem", limit: 20 });
  const lot = { id_client: "00000000-0000-4000-8000-000000000001", profil: "sem", mode: "telechargement", reimpression: false,
    badges: [{ cle: "ANNOUR26-NASSR-001", empreinte: "a".repeat(64) }] };
  await api.impressionsApi.enregistrer(lot);
  await api.impressionsApi.annuler("abc/1", "Bourrage papier");
  assert.equal(path(0), "/admin/impressions");
  assert.equal(path(1), "/admin/impressions/lots?profil=sem&limit=20");
  assert.equal(calls[2].method, "POST");
  assert.deepEqual(JSON.parse(calls[2].body), lot);
  assert.equal(path(3), "/admin/impressions/lots/abc%2F1/annuler");
  assert.deepEqual(JSON.parse(calls[3].body), { motif: "Bourrage papier" });
  assert.equal(calls[3].headers.authorization, "Bearer tok-fictif");

  responder = () => new Response(JSON.stringify({ detail: "1 badge déjà imprimé", code: "deja_imprimes", deja_imprimes: ["X"] }), { status: 409 });
  await assert.rejects(api.impressionsApi.enregistrer(lot), (e) => e instanceof api.ApiError && e.status === 409 && e.code === "deja_imprimes");
});

test("photo d'un séminariste (back-office, 2026-12-23) : envoi multipart puis retrait", async () => {
  const photo = new File([new Uint8Array([1, 2, 3])], "photo-fictive.png", { type: "image/png" });
  responder = () => json({ matricule: "ANNOUR26-A-001", photo_url: "https://exemple.test/p.jpg", validated: true, message: "ok" });
  const envoi = await api.scientificApi.replacePhotoSeminariste("ANNOUR26-A-001", photo);
  responder = () => json({ matricule: "ANNOUR26-A-001", photo_url: null, message: "Photo retirée" });
  const retrait = await api.scientificApi.deletePhotoSeminariste("ANNOUR26-A-001");
  assert.equal(path(0), "/registrations/ANNOUR26-A-001/photo");
  assert.equal(calls[0].method, "POST");
  assert.ok(calls[0].body instanceof FormData && calls[0].body.get("photo").name === "photo-fictive.png");
  assert.equal(calls[0].headers["content-type"], undefined);   // frontière multipart posée par le navigateur
  assert.equal(calls[0].headers.authorization, "Bearer tok-fictif");
  assert.equal(path(1), "/registrations/ANNOUR26-A-001/photo");
  assert.equal(calls[1].method, "DELETE");
  assert.equal(envoi.photo_url, "https://exemple.test/p.jpg");
  assert.equal(retrait.photo_url, null);
});
