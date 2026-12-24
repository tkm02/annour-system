// Tests des listes de classes à afficher (lib/documents/listes-classes.ts) : classes proposées, titres, tri,
// noms de fichiers, ajustement du texte, pagination et génération réelle avec jsPDF. Données FICTIVES uniquement.
import "./helpers/resolution-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const L = await import("../lib/documents/listes-classes.ts");
const { NIVEAUX_SEMINAIRE } = await import("../lib/niveaux.ts");
const { POLICES, enregistrerPolices } = await import("../lib/documents/polices.ts");
const { jsPDF } = await import("jspdf");

const R = new URL("../public/documents/", import.meta.url);
const polices = Object.fromEntries(Object.keys(POLICES).map((f) => [f, fs.readFileSync(new URL(`fonts/${f}`, R)).toString("base64")]));
const TEXTES = { edition: "8ème édition · 23 au 29 décembre 2026", genereLe: new Date(2026, 11, 24, 8, 30) };
const SECONDAIRE_A = "Secondaire A - Rabioul Awal";

let n = 0;
const eleve = (champs = {}) => ({ matricule: `ANNOUR26-NASSR-${String(++n).padStart(3, "0")}`, nom: "Testeur", prenom: "Alpha", ...champs });
const classe = (nom, effectif, champs = {}) => {
  const seminaristes = Array.from({ length: effectif }, (_, i) => eleve({ nom: `Fictif${i}`, ...champs }));
  return { classe: nom, effectif, seminaristes };
};

const docAvecPolices = () => {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  enregistrerPolices(doc, polices);
  return doc;
};

// ---------- Données ----------

test("classes proposées : 6 niveaux du barème puis la Pépinière ; 4 classes de Coran", () => {
  const niveaux = L.classesDisponibles("niveau");
  assert.deepEqual(niveaux.map((c) => c.valeur), [...NIVEAUX_SEMINAIRE.map((x) => x.valeur), "Pépinière"]);
  assert.equal(niveaux[0].libelle, "Universitaire");
  assert.deepEqual(L.classesDisponibles("coran").map((c) => c.valeur), ["Débutant", "Intermédiaire", "Avancé", "Avancé Pro"]);
});

test("titre d'une classe : libellé court et nom du mois, Pépinière, Coran, valeur inconnue", () => {
  assert.deepEqual(L.titreClasse("niveau", SECONDAIRE_A), { titre: "Secondaire A", sousTitre: "Rabioul Awal", couleur: "#2A665C" });
  assert.equal(L.titreClasse("niveau", "Pépinière").titre, "Pépinière");
  assert.deepEqual(L.titreClasse("coran", "Avancé Pro"), { titre: "Avancé Pro", sousTitre: "Classe de Coran", couleur: "#2A665C" });
  assert.deepEqual(L.titreClasse("niveau", "Ancien niveau"), { titre: "Ancien niveau", sousTitre: "", couleur: "#004576" });
});

test("tri d'une classe : ordre alphabétique français (accents, casse), puis prénom et matricule ; effectif recalculé", () => {
  const triee = L.trierClasse({
    classe: SECONDAIRE_A, effectif: 99, seminaristes: [
      eleve({ nom: "Zadi" }), eleve({ nom: "Émile" }), eleve({ nom: "adou", prenom: "Yao" }), eleve({ nom: "Adou", prenom: "Awa" }),
    ],
  });
  assert.deepEqual(triee.seminaristes.map((s) => `${s.nom} ${s.prenom}`), ["Adou Awa", "adou Yao", "Émile Alpha", "Zadi Alpha"]);
  assert.equal(triee.effectif, 4);
});

test("effectif et noms de fichiers", () => {
  assert.equal(L.texteEffectif(0), "0 séminariste");
  assert.equal(L.texteEffectif(1), "1 séminariste");
  assert.equal(L.texteEffectif(32), "32 séminaristes");
  assert.equal(L.nomFichierListes("ANNOUR26", "niveau"), "listes_classes_niveaux_ANNOUR26.pdf");
  assert.equal(L.nomFichierListes("ANNOUR26", "coran"), "listes_classes_coran_ANNOUR26.pdf");
  assert.equal(L.nomFichierListes("ANNOUR26", "niveau", SECONDAIRE_A), "liste_classe_ANNOUR26_Secondaire_A_Rabioul_Awal.pdf");
  assert.equal(L.nomFichierListes(null, "coran", "Avancé Pro"), "liste_classe_Avance_Pro.pdf");
  assert.equal(L.nomFichierListes("ANNOUR26", "niveau", "§§"), "liste_classe_ANNOUR26_classe.pdf");
});

// ---------- Mise en page ----------

test("colonnes : largeur utile de la page A4 portrait ; pagination par tranche de LIGNES_PAR_PAGE", () => {
  assert.equal(L.COLONNES.reduce((s, c) => s + c.largeur, 0), L.PAGE.largeur - 2 * L.PAGE.marge);
  assert.ok(L.LIGNES_PAR_PAGE >= 20, "au moins 20 séminaristes par feuille");
  assert.equal(L.pagesClasse(0), 1);
  assert.equal(L.pagesClasse(L.LIGNES_PAR_PAGE), 1);
  assert.equal(L.pagesClasse(L.LIGNES_PAR_PAGE + 1), 2);
});

test("texte sur une ligne : taille gardée s'il tient, réduite puis tronqué par « … » sinon", () => {
  const doc = docAvecPolices();
  assert.equal(L.texteUneLigne(doc, "KONE", 50, "Jakarta", "bold", 4.2, 3.2, "#000000"), "KONE");
  assert.ok(Math.abs(doc.getFontSize() - 4.2 / 0.352778) < 0.01);

  const long = "KOUASSI-N'GUESSAN-BROU-YAPI-KOFFI-AMANI";
  const ajuste = L.texteUneLigne(doc, long, 54, "Jakarta", "bold", 4.2, 3.2, "#000000");
  assert.ok(Math.abs(doc.getFontSize() - 3.2 / 0.352778) < 0.01, "police réduite au minimum");
  assert.ok(ajuste.endsWith("…") && doc.getTextWidth(ajuste) <= 54);

  const moyen = "KOUASSI-N'GUESSAN BROU";
  assert.equal(L.texteUneLigne(doc, moyen, 54, "Jakarta", "bold", 4.2, 3.2, "#000000"), moyen, "réduit sans être tronqué");
  assert.ok(doc.getTextWidth(moyen) <= 54);
});

// ---------- Génération ----------

test("PDF : chaque classe commence sur une nouvelle page, une feuille par tranche", () => {
  const listes = [classe(SECONDAIRE_A, L.LIGNES_PAR_PAGE + 5), classe("Pépinière", 3)];
  const doc = L.listesClassesPDF("niveau", listes, { polices }, TEXTES);
  assert.equal(doc.getNumberOfPages(), 3);
  assert.ok(doc.output("arraybuffer").byteLength > 1000);
});

test("PDF : classe vide et aucune classe donnent une page avec une mention", () => {
  assert.equal(L.listesClassesPDF("coran", [classe("Débutant", 0)], { polices }, TEXTES).getNumberOfPages(), 1);
  assert.equal(L.listesClassesPDF("coran", [], { polices }, TEXTES).getNumberOfPages(), 1);
});

test("PDF : logo intégré une seule fois pour toutes les pages (alias)", () => {
  const png = "data:image/png;base64," + fs.readFileSync(new URL("../public/ANNOUR.png", import.meta.url)).toString("base64");
  const listes = [classe(SECONDAIRE_A, 4), classe("Primaire A - Mouharram", 4), classe("Ancien niveau", 1)];
  const images = (liste) => {
    const doc = L.listesClassesPDF("niveau", liste, { polices, logo: { data: png, ratio: 1 } }, TEXTES);
    const pdf = Buffer.from(doc.output("arraybuffer")).toString("latin1");
    return { pages: doc.getNumberOfPages(), images: (pdf.match(/\/Subtype \/Image/g) ?? []).length };
  };
  const une = images(listes.slice(0, 1));
  const trois = images(listes);
  assert.equal(trois.pages, 3);
  assert.ok(une.images >= 1);
  // PNG transparent : image + masque ; autant d'objets pour 3 pages que pour 1
  assert.equal(trois.images, une.images);
});

test("liste affichée : aucune donnée de santé, de contact, de paiement ni photo dans le générateur", () => {
  const source = fs.readFileSync(new URL("../lib/documents/listes-classes.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /allergie|antecedent|contact|telephone|payment|photo_url|date_naissance/);
});
