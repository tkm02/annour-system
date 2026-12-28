// Bulletin, fiche médicale, rapport financier, noms longs (plan UI 2026-12, lot 4) — données FICTIVES uniquement.
import "./helpers/resolution-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { jsPDF } from "jspdf";

const B = await import("../lib/documents/bulletin.ts");
const D = await import("../lib/documents/dessin.ts");
const { ficheMedicalePDF } = await import("../lib/fiche-medicale-pdf.ts");
const { rapportPDF } = await import("../lib/rapport-pdf.ts");
const { etatSante } = await import("../lib/seminariste-sante.ts");
const { toutesLesEvaluations } = await import("../lib/evaluations.ts");
const { EDITION } = await import("../lib/edition.ts");
const { POLICES, enregistrerPolices } = await import("../lib/documents/polices.ts");

const R = new URL("../public/documents/fonts/", import.meta.url);
const polices = Object.fromEntries(Object.keys(POLICES).map((f) => [f, fs.readFileSync(new URL(f, R)).toString("base64")]));

const bulletin = {
  id: "1", numero: "BUL-TEST", matricule: "ANNOUR26-TEST-001", nom_seminariste: null, prenom_seminariste: null, niveau: "Secondaire A",
  niveau_academique: null, annee_scolaire: "AnNour26", moyenne_generale: 13, total_coefficient: 4, rang: 1, effectif_classe: 42,
  mention: "Bien", observations: null, generated_at: "2026-12-29T10:00:00Z", generated_by: "x", a_recalculer: false,
  notes_retenues: [{ cle: "test_entree", libelle: "Test d'entrée", note: 14, coefficient: 1 },
    { cle: "conduite", libelle: "Conduite", note: 14, coefficient: 1 }, { cle: "test_sortie", libelle: "Test de sortie", note: 12, coefficient: 2 }],
};
const identite = { matricule: "ANNOUR26-TEST-001", nom: "Fictif", prenom: "Test", sexe: "M", niveau: null, contact_parent: null };

test("rang avec effectif : 1er, 1re au féminin, 2e ; tiret si non classé", () => {
  assert.equal(B.rangTexte(1, 42, "M"), "1er / 42");
  assert.equal(B.rangTexte(1, 42, "F"), "1re / 42");
  assert.equal(B.rangTexte(2, 42, "F"), "2e / 42");
  assert.equal(B.rangTexte(3, null), "3e");
  assert.equal(B.rangTexte(null, 42), "–");
  assert.equal(B.noteTexte(12.5), "12,50");
  assert.equal(B.noteTexte(null), "–");
});

test("bulletins : A5, deux par feuille A4 paysage, moins de 1 Mo, sans année scolaire dans le code source", () => {
  const res = { polices, logo: null, logoAeemci: null };
  const doc = B.bulletinsPDF([{ bulletin, identite }, { bulletin, identite }], res, EDITION);
  assert.equal(doc.getNumberOfPages(), 1);
  const [largeur, hauteur] = [doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight()];
  assert.ok(Math.abs(largeur - 297) < 0.5 && Math.abs(hauteur - 210) < 0.5, `${largeur} × ${hauteur}`);
  for (const n of [1, 3, 4, 5]) {
    const pages = Array.from({ length: n }, () => ({ bulletin, identite }));
    assert.equal(B.bulletinsPDF(pages, res, EDITION).getNumberOfPages(), B.feuillesBulletins(n), `${n} bulletins`);
  }
  assert.equal(B.feuillesBulletins(5), 3);
  assert.deepEqual([B.FORMAT_BULLETIN.largeur * 2, B.FORMAT_BULLETIN.hauteur], [297, 210]);
  assert.ok(doc.output("arraybuffer").byteLength < 1024 * 1024);
  for (const f of ["../lib/documents/bulletin.ts", "../app/bulletins/page.tsx", "../components/documents/apercu-bulletin.tsx"]) {
    const source = fs.readFileSync(new URL(f, import.meta.url), "utf8");
    assert.doesNotMatch(source, /#008080|anneeScolaireLibelle|année scolaire/i, f);
    assert.doesNotMatch(source, /getMentionForNote/, f);
  }
});

test("nom long : toujours contenu dans la largeur, sur deux lignes au plus", () => {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  enregistrerPolices(doc, polices);
  const poses = [];
  const original = doc.text.bind(doc);
  doc.text = (t, x, y, o) => { poses.push({ x, l: doc.getTextWidth(t) }); return original(t, x, y, o); };
  for (const nom of ["KONÉ", "KOUASSI-TRAORÉ OUATTARA DIARRASSOUBA DE LA CÔTE", "X".repeat(100), "Abdoul Rahmane ".repeat(10)]) {
    poses.length = 0;
    D.police(doc, "Jakarta", "extrabold", 7.2);
    D.centreNom(doc, nom, 50, 77, { maxL: 88, taille: 7.2 });
    assert.ok(poses.length >= 1 && poses.length <= 2, nom);
    for (const p of poses) assert.ok(p.l <= 88.01 && p.x >= 5.9, `${nom} : ${p.l}`);
  }
});

test("état d'une information de santé : alerte, néant déclaré, inconnu", () => {
  for (const v of ["RAS", " néant ", "Aucune", "non"]) assert.equal(etatSante(v), "neant", v);
  for (const v of [null, undefined, "", " ", "-"]) assert.equal(etatSante(v), "inconnu", String(v));
  assert.equal(etatSante("Pénicilline"), "alerte");
});

const patient = { matricule: "ANNOUR26-TEST-001", nom_prenoms: "FICTIF Test", niveau: null, sexe: "F", date_naissance: null, age: 15,
  dortoir: null, dortoir_code: "TEST", niveau_scolaire: "3e", photo_url: null };
const consultation = (n) => ({ id: `c${n}`, matricule: patient.matricule, date_consultation: "2026-12-24T09:30:00Z", medecin_responsable: null,
  medecin_responsable_id: "u", motif_consultation: "Motif fictif", observations_diagnostic: "Observation fictive. ".repeat(60),
  traitement_prescrit: "Repos", notes_medicales_supplementaires: null, created_by: "u", created_at: "2026-12-24T09:30:00Z", updated_at: "2026-12-24T09:30:00Z" });

test("fiche médicale : toutes les consultations, une allergie inconnue n'est pas « aucune »", () => {
  const fiche = { patient, informations_medicales: { contact_parent: "0700000000", allergies: null, antecedents_medicaux: "RAS" }, nombre_consultations: 12 };
  const doc = ficheMedicalePDF({ fiche, consultations: Array.from({ length: 12 }, (_, i) => consultation(i)) }, { polices, logo: null });
  assert.ok(doc.getNumberOfPages() >= 4);
  assert.equal(ficheMedicalePDF({ fiche, consultations: [] }, { polices, logo: null }).getNumberOfPages(), 1);
  const source = fs.readFileSync(new URL("../lib/fiche-medicale-pdf.ts", import.meta.url), "utf8");
  assert.match(source, /Non renseigné : à demander au parent/);
});

test("fiche médicale : le PDF part de l'export tracé, jamais des données de l'écran", () => {
  const source = fs.readFileSync(new URL("../components/health/health-seminarist-modal.tsx", import.meta.url), "utf8");
  assert.match(source, /exportFicheMedicalePdf\(await santeApi\.exportFiche\(matricule\)\)/);
});

test("rapport financier : plusieurs pages, rapport vide accepté", () => {
  const rapport = { id: "1", numero: "RAP-TEST", titre: "Rapport fictif", periode_debut: "2026-12-01", periode_fin: "2026-12-31", type_rapport: "mensuel",
    total_entrees: 0, total_sorties: 0, solde: 0, nb_transactions: 0, pdf_url: null, generated_by: "x", generated_at: "2026-12-30T10:00:00Z", commentaires: null };
  const t = { date_transaction: "2026-12-20T10:00:00Z", categorie: "Contribution exceptionnelle des anciens", libelle: "Libellé fictif assez long pour deux lignes au moins dans la cellule", montant: 7000 };
  assert.equal(rapportPDF({ rapport, transactions_entrees: [], transactions_sorties: [], repartition_categories: {} }, { polices, logo: null }).getNumberOfPages(), 1);
  assert.ok(rapportPDF({ rapport, transactions_entrees: Array(80).fill(t), transactions_sorties: [t], repartition_categories: {} }, { polices, logo: null }).getNumberOfPages() >= 4);
});

test("évaluations : toutes les pages du serveur sont lues, sans boucle infinie", async () => {
  const appels = [];
  const lignes = await toutesLesEvaluations(async ({ page, limit }) => { appels.push([page, limit]); return { total: 3, data: page === 1 ? [{}, {}] : [{}] }; });
  assert.equal(lignes.length, 3);
  assert.deepEqual(appels, [[1, 500], [2, 500]]);
  assert.equal((await toutesLesEvaluations(async () => ({ total: 5, data: [] }))).length, 0);
});

// Image FICTIVE (1 × 1 px) : la vraie signature n'entre jamais dans ce dépôt public
const SIGNATURE_FICTIVE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

test("bulletins : signature posée sur chaque bulletin quand elle est fournie, intégrée une seule fois", () => {
  const res = { polices, logo: null, logoAeemci: null };
  const pages = [{ bulletin, identite }, { bulletin, identite }, { bulletin, identite }];
  const poses = (doc) => doc.internal.pages.flat().filter((l) => /\/I\d+ Do/.test(String(l))).length;
  const sans = B.bulletinsPDF(pages, res, EDITION);
  const avec = B.bulletinsPDF(pages, { ...res, signature: SIGNATURE_FICTIVE }, EDITION);
  assert.equal(poses(avec) - poses(sans), 3);
});

test("bulletins : signature lue par l'API avant toute génération, absente de l'aperçu et des fichiers publics", () => {
  const lire = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8");
  const page = lire("../app/bulletins/page.tsx");
  const lecture = page.indexOf("scientificApi.getSignatureBulletins()");
  assert.ok(lecture > 0 && lecture < page.indexOf("scientificApi.generateBulletin("));
  assert.match(lire("../lib/api.ts"), /apiBlob\('\/scientific\/bulletins\/signature'\)/);
  assert.doesNotMatch(lire("../components/documents/apercu-bulletin.tsx"), /getSignatureBulletins|SIGNATURE/);
  const publics = fs.readdirSync(new URL("../public/", import.meta.url), { recursive: true });
  assert.deepEqual(publics.filter((f) => /signature/i.test(String(f))), []);
});
