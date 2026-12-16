// Gabarit commun des documents (lib/documents/gabarit.ts) et fiche de consultation (lib/consultation-pdf.ts).
// Données FICTIVES uniquement.
import "./helpers/resolution-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const G = await import("../lib/documents/gabarit.ts");
const { POLICES } = await import("../lib/documents/polices.ts");
const { consultationPDF, MENTION_SANTE } = await import("../lib/consultation-pdf.ts");

const R = new URL("../public/documents/fonts/", import.meta.url);
const polices = Object.fromEntries(Object.keys(POLICES).map((f) => [f, fs.readFileSync(new URL(f, R)).toString("base64")]));
const ressources = { polices, logo: null };
const OPTIONS = { titre: "Essai", sousTitre: "Sous-titre", edition: "Édition", mention: "Mention.", genereLe: new Date(2026, 11, 24, 9, 5) };

/** Textes réellement demandés à jsPDF (chaque appel à doc.text), avec leur page et leur ordonnée. */
function espion(doc, textes) {
  const original = doc.text.bind(doc);
  doc.text = (t, x, y, o) => {
    for (const ligne of [].concat(t)) textes.push({ texte: ligne, page: doc.getCurrentPageInfo().pageNumber, x, y });
    return original(t, x, y, o);
  };
}

const nouveau = () => {
  const d = G.creerDocument(OPTIONS, ressources);
  const textes = [];
  espion(d.doc, textes);
  return { d, textes };
};

const patient = {
  matricule: "ANNOUR26-TEST-001", nom_prenoms: "KOUASSI-TRAORE Abdoul Rahmane Mouhamed Lamine", niveau: "Secondaire B",
  sexe: "M", date_naissance: "2010-03-04", age: 16, dortoir: "Nassr", dortoir_code: "NASSR", niveau_scolaire: "Seconde", photo_url: null,
};
const donnees = (consultation = {}, infos = {}) => ({
  fiche: { patient, informations_medicales: { contact_parent: "0700000000", allergies: "Pénicilline", antecedents_medicaux: null, ...infos }, nombre_consultations: 1 },
  consultation: {
    id: "c1", matricule: patient.matricule, date_consultation: "2026-12-24T09:30:00Z", medecin_responsable: "Dr Test",
    medecin_responsable_id: "u1", motif_consultation: "Fièvre", observations_diagnostic: "RAS", traitement_prescrit: "Repos",
    notes_medicales_supplementaires: null, created_by: "u1", created_at: "2026-12-24T09:30:00Z", updated_at: "2026-12-24T09:30:00Z", ...consultation,
  },
});

test("symboles médicaux conservés tels quels", () => {
  const { d } = nouveau();
  d.doc.setFont("Jakarta", "normal");
  for (const t of ["≥ 38,5 °C", "≤ 3 g/jour", "SpO₂ 92 %", "500 µg", "± 2", "10 → 12", "½ comprimé", "l’œil"]) {
    assert.equal(G.imprimable(d.doc, t), t);
  }
});

test("signe absent de la police : équivalent lisible ou « [?] », jamais supprimé en silence", () => {
  const { d } = nouveau();
  d.doc.setFont("Jakarta", "normal");
  assert.equal(G.imprimable(d.doc, "β-bloquant"), "bêta-bloquant");
  assert.equal(G.imprimable(d.doc, "38 °C"), "38 °C");
  assert.equal(G.imprimable(d.doc, "dose 漢 mg"), "dose [?] mg");
  assert.equal(G.imprimable(d.doc, "a\r\nb"), "a\nb");
});

test("champ : une valeur longue est imprimée en entier sur plusieurs lignes", () => {
  const { d, textes } = nouveau();
  const long = "Médecin responsable au nom particulièrement long de la Commission Santé de Bingerville et environs";
  d.champs([["Médecin", long], ["Vide", "  "]]);
  const lignes = textes.filter((t) => t.x === G.A4.marge).map((t) => t.texte);
  assert.equal(lignes.slice(1).join(" "), long);
  assert.ok(textes.some((t) => t.texte === G.NON_RENSEIGNE));
});

test("texte long : rien ne manque, aucune ligne sous la limite basse, « (suite) » à chaque nouvelle page", () => {
  const { d, textes } = nouveau();
  const mots = Array.from({ length: 1500 }, (_, i) => `mot${i}`);
  d.texte("Observations", mots.join(" "));
  const pages = d.doc.getNumberOfPages();
  assert.ok(pages >= 3, `${pages} pages`);
  const corps = textes.map((t) => t.texte).join(" ");
  for (const m of mots) assert.ok(corps.includes(m), m);
  assert.equal(textes.filter((t) => t.texte === "Observations (suite)").length, pages - 1);
  assert.ok(textes.every((t) => t.y <= G.A4.bas), "ligne dans le pied de page");
});

test("tableau : en-tête répété à chaque page", () => {
  const { d, textes } = nouveau();
  const colonnes = [{ titre: "Date", largeur: 40 }, { titre: "Montant", largeur: 142, aDroite: true }];
  d.tableau(colonnes, Array.from({ length: 90 }, (_, i) => [`ligne ${i}`, "1 000 FCFA"]));
  assert.equal(textes.filter((t) => t.texte === "Montant").length, d.doc.getNumberOfPages());
  assert.equal(textes.filter((t) => /^ligne \d+$/.test(t.texte)).length, 90);
});

test("pied de page : mention et « Page p / n » sur toutes les pages", () => {
  const { d, textes } = nouveau();
  d.texte("Long", "texte ".repeat(3000));
  d.terminer();
  const n = d.doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) assert.ok(textes.some((t) => t.page === p && t.texte === `Page ${p} / ${n}`));
  assert.equal(textes.filter((t) => t.texte === "Mention. Édité le 24/12/2026 à 09:05.").length, n);
});

test("fiche de consultation : une page pour un cas simple, plusieurs pour un texte long, poids limité", () => {
  const simple = consultationPDF(donnees(), ressources);
  assert.equal(simple.getNumberOfPages(), 1);
  assert.ok(simple.output("arraybuffer").byteLength < 1_000_000);
  const long = consultationPDF(donnees({ observations_diagnostic: "Évolution favorable, constantes stables. ".repeat(260) }), ressources);
  assert.ok(long.getNumberOfPages() >= 3);
  assert.match(MENTION_SANTE, /confidentiel/);
});
