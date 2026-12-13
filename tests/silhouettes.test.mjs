// Tests de lib/silhouettes.ts et du dessin PDF des silhouettes (lib/documents/dessin.ts) : lecture du sexe,
// géométrie commune écran / PDF, couleurs d'impression. Données fictives uniquement.
import "./helpers/resolution-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const S = await import("../lib/silhouettes.ts");
const { silhouette } = await import("../lib/documents/dessin.ts");
const { jsPDF } = await import("jspdf");

test("sexe : M/F (toute casse) et variantes en toutes lettres, neutre sinon", () => {
  for (const v of ["M", "m", " M ", "H", "Homme", "masculin", "Garçon"]) assert.equal(S.silhouetteFor(v), "homme", v);
  for (const v of ["F", "f", "Femme", "FÉMININ", "feminin", "Fille"]) assert.equal(S.silhouetteFor(v), "femme", v);
  for (const v of [null, undefined, "", "inconnu", "X", "MF"]) assert.equal(S.silhouetteFor(v), "neutre", String(v));
});

test("chemins : commandes absolues/relatives, répétitions implicites, S réfléchi, Q en cubique", () => {
  assert.deepEqual(S.segmentsChemin("M0 0h10v5z"), [
    { op: "M", x: 0, y: 0 }, { op: "L", x: 10, y: 0 }, { op: "L", x: 10, y: 5 }, { op: "Z" }]);
  const cou = S.segmentsChemin("M50 76h20v14l-10 14-10-14z").filter((s) => s.op !== "Z").map((s) => [s.x, s.y]);
  assert.deepEqual(cou, [[50, 76], [70, 76], [70, 90], [60, 104], [50, 90]]);
  const [, , s] = S.segmentsChemin("M0 0c0 10 10 10 10 0s10-10 10 0");
  assert.deepEqual(s, { op: "C", x1: 10, y1: -10, x2: 20, y2: -10, x: 20, y: 0 });
  const [, q] = S.segmentsChemin("M0 0q3 3 6 0");
  assert.deepEqual(q, { op: "C", x1: 2, y1: 2, x2: 4, y2: 2, x: 6, y: 0 });
});

test("chemins : commande non prise en charge ou coordonnée orpheline → erreur", () => {
  assert.throws(() => S.segmentsChemin("M0 0a1 1 0 0 1 2 2"), /non prise en charge : a/);
  assert.throws(() => S.segmentsChemin("0 0"), /invalide/);
  assert.throws(() => S.segmentsChemin("M0 0z 5 5"), /invalide/);
});

test("géométrie : trois silhouettes distinctes, toutes les formes lisibles et dans le cadre 120 × 150", () => {
  const kinds = ["homme", "femme", "neutre"];
  assert.deepEqual(Object.keys(S.SILHOUETTES).sort(), [...kinds].sort());
  assert.equal(new Set(kinds.map((k) => JSON.stringify(S.SILHOUETTES[k]))).size, 3);
  for (const k of kinds) {
    for (const { geometrie: g } of S.SILHOUETTES[k]) {
      const points = g.type === "chemin"
        ? S.segmentsChemin(g.d).flatMap((s) => (s.op === "Z" ? [] : s.op === "C" ? [[s.x1, s.y1], [s.x2, s.y2], [s.x, s.y]] : [[s.x, s.y]]))
        : g.type === "cercle" ? [[g.cx - g.r, g.cy - g.r], [g.cx + g.r, g.cy + g.r]]
          : [[g.cx - g.rx, g.cy - g.ry], [g.cx + g.rx, g.cy + g.ry]];
      for (const [x, y] of points) {
        assert.ok(x >= 0 && x <= S.CADRE.largeur && y >= 0 && y <= S.CADRE.hauteur, `${k} : (${x}, ${y}) hors cadre`);
      }
    }
  }
});

const luminance = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contraste = (a, b) => {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

test("couleurs d'impression : figure, figure atténuée et voile/visage lisibles (contraste ≥ 3:1)", () => {
  const P = S.PALETTE_IMPRESSION;
  for (const c of Object.values(P)) assert.match(c, /^#[0-9A-F]{6}$/);
  assert.ok(contraste(P.figure, P.fond) >= 4.5, "figure / fond");
  assert.ok(contraste(P.attenue, P.fond) >= 3, "figure atténuée / fond");
  assert.ok(contraste(P.figure, P.visage) >= 3, "voile / visage");
  assert.equal(S.melangeSur("#000000", "#FFFFFF", 0.5), "#808080");
});

test("avatars gris : M → homme, F → femme voilée, sexe inconnu → aucun (silhouette neutre)", () => {
  assert.deepEqual(Object.keys(S.AVATARS).sort(), ["femme", "homme"]);
  for (const v of ["M", "m", "Homme"]) assert.equal(S.avatarFor(v), "/avatars/avatar-homme-gris.png", v);
  for (const v of ["F", "f", "Féminin"]) assert.equal(S.avatarFor(v), "/avatars/avatar-femme-gris.png", v);
  for (const v of [null, undefined, "", "X"]) assert.equal(S.avatarFor(v), null, String(v));
});

test("avatars gris servis par le back-office : PNG carrés 600 px, niveaux de gris avec transparence, légers", () => {
  for (const url of Object.values(S.AVATARS)) {
    const fichier = new URL(`../public${url}`, import.meta.url);
    assert.ok(fs.existsSync(fichier), url);
    const png = fs.readFileSync(fichier);
    assert.equal(png.subarray(1, 4).toString("latin1"), "PNG", url);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [600, 600], `${url} : dimensions`);
    assert.equal(png[25], 4, `${url} : gris + alpha (pas d'avatar bleu au back-office)`);
    assert.ok(png.length < 150_000, `${url} : ${png.length} octets`);
  }
});

test("composant écran : avatars et géométrie lus depuis lib/silhouettes.ts, aucune couleur en dur", () => {
  const source = fs.readFileSync(new URL("../components/common/id-photo-placeholder.tsx", import.meta.url), "utf8");
  assert.ok(source.includes("SILHOUETTES[kind]"));
  assert.ok(source.includes("AVATARS[kind]"), "avatars lus depuis lib/silhouettes.ts");
  assert.doesNotMatch(source, /\sd="/);
  assert.doesNotMatch(source, /#[0-9a-fA-F]{6}\b/);
});

/** Document jsPDF qui enregistre les couleurs de remplissage et de trait utilisées. */
function docEspion() {
  const doc = new jsPDF({ unit: "mm", format: [40, 50] });
  const couleurs = new Set();
  for (const m of ["setFillColor", "setDrawColor"]) {
    const original = doc[m].bind(doc);
    doc[m] = (c, ...rest) => { couleurs.add(String(c).toUpperCase()); return original(c, ...rest); };
  }
  return { doc, couleurs };
}
const contenu = (doc) => doc.internal.pages[1].join("\n");

test("PDF : chaque silhouette se dessine avec les seules couleurs d'impression, tracés différents", () => {
  const traces = new Set();
  const palette = new Set(Object.values(S.PALETTE_IMPRESSION));
  for (const kind of ["homme", "femme", "neutre"]) {
    const { doc, couleurs } = docEspion();
    silhouette(doc, kind, 4, 4, 30.8, 40.8, 3.6);
    for (const c of couleurs) assert.ok(palette.has(c), `${kind} : couleur ${c} hors palette d'impression`);
    traces.add(contenu(doc));
  }
  assert.equal(traces.size, 3);
});
