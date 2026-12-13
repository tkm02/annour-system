// Tests de l'export PDF des fiches du recensement CO (lib/documents/fiches-co.ts) : regroupement par commission,
// noms de fichiers, découpage du texte dans les colonnes, pagination et génération réelle avec jsPDF.
// Données FICTIVES uniquement.
import "./helpers/resolution-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const F = await import("../lib/documents/fiches-co.ts");
const { POLICES } = await import("../lib/documents/polices.ts");
const { urlPhotoOptimisee, PHOTO } = await import("../lib/documents/images.ts");
const { jsPDF } = await import("jspdf");
const { enregistrerPolices } = await import("../lib/documents/polices.ts");

const R = new URL("../public/documents/", import.meta.url);
const polices = Object.fromEntries(Object.keys(POLICES).map((f) => [f, fs.readFileSync(new URL(`fonts/${f}`, R)).toString("base64")]));
const TEXTES = { edition: "An-Nour 8ème édition · 23 au 29 décembre 2026", genereLe: new Date(2026, 11, 13, 9, 5) };

let n = 0;
const fiche = (champs = {}) => ({
  id: `id-${++n}`, nom: "TESTEUR", prenoms: "Alpha", sexe: "M", telephone: "0700000000", email: null, photo_url: null,
  commission: "Accueil", qualite: "membre", type: "nouveau", statut_fiche: "soumise", ...champs,
});

const docAvecPolices = () => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  enregistrerPolices(doc, polices);
  doc.setFont("Jakarta", "normal");
  doc.setFontSize(3 / 0.352778);
  return doc;
};

// ---------- Données ----------

test("regroupement : commissions par ordre alphabétique, direction d'abord puis nom et prénoms", () => {
  const groupes = F.grouperParCommission([
    fiche({ commission: "Sécurité", nom: "ZED" }),
    fiche({ commission: "Accueil", nom: "BETA", qualite: "membre" }),
    fiche({ commission: "Accueil", nom: "ALPHA", qualite: "membre", prenoms: "Zoé" }),
    fiche({ commission: "Accueil", nom: "ALPHA", qualite: "membre", prenoms: "Ali" }),
    fiche({ commission: "Accueil", nom: "OMEGA", qualite: "responsable" }),
    fiche({ commission: "Accueil", nom: "DELTA", qualite: "responsable_adjoint" }),
    fiche({ commission: "Communication", nom: "SANS", qualite: null }),
    fiche({ commission: "Communication", nom: "MGR", qualite: "manager_general" }),
    fiche({ commission: "  ", nom: "VIDE" }),
  ]);
  assert.deepEqual(groupes.map((g) => g.commission), ["Accueil", "Communication", "Sans commission", "Sécurité"]);
  assert.deepEqual(groupes[0].fiches.map((f) => `${f.nom} ${f.prenoms}`),
    ["OMEGA Alpha", "DELTA Alpha", "ALPHA Ali", "ALPHA Zoé", "BETA Alpha"]);
  assert.deepEqual(groupes[1].fiches.map((f) => f.nom), ["MGR", "SANS"]);
});

test("effectifs et résumé : anciens, nouveaux, validées, accords au pluriel", () => {
  const liste = [fiche({ type: "ancien", statut_fiche: "validee" }), fiche({ type: "nouveau" }), fiche({ type: "nouveau" })];
  assert.deepEqual(F.effectifs(liste), { total: 3, anciens: 1, nouveaux: 2, validees: 1 });
  assert.equal(F.resumeEffectifs(liste), "3 membres · 1 ancien · 2 nouveaux");
  assert.equal(F.resumeEffectifs([]), "0 membre · 0 ancien · 0 nouveau");
});

test("nom de fichier : édition et commission sans accents ni caractères spéciaux", () => {
  assert.equal(F.nomFichierFichesCO("ANNOUR26", "Santé & Hygiène"), "fiches_co_ANNOUR26_Sante_Hygiene.pdf");
  assert.equal(F.nomFichierFichesCO("ANNOUR26"), "fiches_co_ANNOUR26_toutes_commissions.pdf");
  assert.equal(F.nomFichierFichesCO(null, "Accueil"), "fiches_co_Accueil.pdf");
  assert.equal(F.nomFichierFichesCO("ANNOUR26", "../../"), "fiches_co_ANNOUR26_commission.pdf");
  assert.ok(F.segmentFichier("A".repeat(80)).length <= 40);
});

// ---------- Mise en page ----------

test("colonnes : largeurs fixes dont la somme est exactement la largeur utile de la page", () => {
  const somme = F.COLONNES.reduce((s, c) => s + c.largeur, 0);
  assert.equal(somme, F.PAGE.largeur - 2 * F.PAGE.marge);
  assert.deepEqual(F.COLONNES.map((c) => c.cle),
    ["numero", "photo", "nom", "prenoms", "qualite", "type", "telephone", "email", "statut", "verifie"]);
});

test("pagination : 10 fiches par page, au moins une page par commission", () => {
  assert.equal(F.LIGNES_PAR_PAGE, 10);
  assert.equal(F.pagesSection(0), 1);
  assert.equal(F.pagesSection(10), 1);
  assert.equal(F.pagesSection(11), 2);
  assert.equal(F.pagesRecapitulatif(0), 1);
  assert.equal(F.pagesRecapitulatif(F.RECAP_PAR_PAGE), 1);
  assert.equal(F.pagesRecapitulatif(F.RECAP_PAR_PAGE + 1), 2);
});

test("texte ajusté : jamais plus large que la colonne, coupé par « … » au-delà du nombre de lignes", () => {
  const doc = docAvecPolices();
  const long = "Responsable adjoint de la commission logistique et des transports interurbains";
  const lignes = F.lignesAjustees(doc, long, 30, 2);
  assert.equal(lignes.length, 2);
  assert.ok(lignes[1].endsWith("…"));
  for (const l of lignes) assert.ok(doc.getTextWidth(l) <= 30, l);
  // mot sans espace plus long que la colonne : coupé par caractères
  const mot = F.lignesAjustees(doc, "X".repeat(60), 20, 3);
  for (const l of mot) assert.ok(doc.getTextWidth(l) <= 20, l);
  assert.deepEqual(F.lignesAjustees(doc, "Court", 30, 2), ["Court"]);
  assert.deepEqual(F.lignesAjustees(doc, "   ", 30, 2), []);
});

test("email : une ligne s'il tient, sinon coupé avant « @ » (deux lignes au plus, dans la colonne)", () => {
  const doc = docAvecPolices();
  assert.deepEqual(F.lignesEmail(doc, "a@b.ci", 50), ["a@b.ci"]);
  const lignes = F.lignesEmail(doc, "prenom.nom.tres.long.adresse@exemple-de-domaine.example", 40);
  assert.equal(lignes.length, 2);
  assert.ok(lignes[1].startsWith("@"));
  for (const l of lignes) assert.ok(doc.getTextWidth(l) <= 40, l);
  assert.deepEqual(F.lignesEmail(doc, "", 40), []);
});

test("date de génération au format français", () => {
  assert.equal(F.dateGeneration(new Date(2026, 0, 5, 7, 3)), "05/01/2026 à 07:03");
});

test("vignettes : même ratio que la photo des badges, URL Cloudinary à la taille demandée", () => {
  assert.ok(Math.abs(F.VIGNETTE.largeur / F.VIGNETTE.hauteur - PHOTO.largeur / PHOTO.hauteur) < 0.01);
  const url = "https://res.cloudinary.com/demo/image/upload/v1/co/photo.webp";
  assert.match(urlPhotoOptimisee(url, F.VIGNETTE), /w_180,h_236/);
  assert.match(urlPhotoOptimisee(url), new RegExp(`w_${PHOTO.largeur},h_${PHOTO.hauteur}`));
});

// ---------- Génération ----------

test("PDF par commission : une page par tranche de 10 fiches, sans récapitulatif", () => {
  const liste = Array.from({ length: 23 }, (_, i) => fiche({ nom: `NOM${i}`, email: `membre${i}@exemple.example` }));
  const doc = F.fichesCoPDF(F.grouperParCommission(liste), { polices }, TEXTES);
  assert.equal(doc.getNumberOfPages(), 3);
  assert.ok(doc.output("arraybuffer").byteLength > 1000);
});

test("PDF toutes commissions : récapitulatif en tête puis chaque commission sur une nouvelle page", () => {
  const liste = [
    ...Array.from({ length: 12 }, () => fiche({ commission: "Accueil" })),
    fiche({ commission: "Communication", sexe: "F" }),
    fiche({ commission: "Logistique", sexe: null, qualite: null, statut_fiche: "inconnu" }),
  ];
  const doc = F.fichesCoPDF(F.grouperParCommission(liste), { polices }, TEXTES, { recapitulatif: true });
  // 1 récapitulatif + Accueil (2) + Communication (1) + Logistique (1)
  assert.equal(doc.getNumberOfPages(), 5);
});

test("PDF : photos et avatars intégrés une seule fois par image (alias)", () => {
  const jpeg = "data:image/jpeg;base64," + fs.readFileSync(new URL("fonds/badge_sem_verso.jpg", R)).toString("base64");
  const liste = [fiche({ id: "p1" }), fiche({ id: "p2", sexe: "F" }), fiche({ id: "p3", sexe: "F" }), fiche({ id: "p4", sexe: null })];
  const doc = F.fichesCoPDF(F.grouperParCommission(liste), {
    polices, photos: new Map([["p1", jpeg]]), avatars: { femme: jpeg },
  }, TEXTES);
  const pdf = Buffer.from(doc.output("arraybuffer")).toString("latin1");
  // p1 (photo) + avatar femme partagé par p2 et p3 ; p4 sans sexe : silhouette dessinée
  assert.equal((pdf.match(/\/Subtype \/Image/g) ?? []).length, 2);
});

test("PDF : aucune donnée médicale (le type des fiches n'en porte pas)", () => {
  const source = fs.readFileSync(new URL("../lib/documents/fiches-co.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /allergies|antecedents/);
});
