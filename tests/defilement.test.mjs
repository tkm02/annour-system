// Tests des barres de défilement discrètes (refonte 2026-12-17) : marque posée au défilement, retirée après le délai
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { ATTRIBUT_DEFILEMENT, DELAI_DEFILEMENT_MS, installerDefilementDiscret } from "../lib/defilement.ts";

function element() {
  const attrs = new Map();
  let ecritures = 0;
  return {
    setAttribute(n, v) { ecritures += 1; attrs.set(n, v); },
    removeAttribute(n) { attrs.delete(n); },
    marque: () => attrs.has(ATTRIBUT_DEFILEMENT),
    ecritures: () => ecritures,
  };
}

function documentFactice() {
  const ecouteurs = [];
  const doc = {
    documentElement: element(),
    body: element(),
    addEventListener(type, fn, opts) { ecouteurs.push({ type, fn, opts }); },
    removeEventListener(type, fn) {
      const i = ecouteurs.findIndex((e) => e.type === type && e.fn === fn);
      if (i >= 0) ecouteurs.splice(i, 1);
    },
    defiler(target) { for (const e of ecouteurs) e.fn({ target }); },
    ecouteurs,
  };
  return doc;
}

test("défilement : écoute en capture et passive (le défilement d'un élément ne remonte pas)", () => {
  const doc = documentFactice();
  installerDefilementDiscret(doc);
  assert.equal(doc.ecouteurs.length, 1);
  assert.equal(doc.ecouteurs[0].type, "scroll");
  assert.deepEqual(doc.ecouteurs[0].opts, { capture: true, passive: true });
});

test("défilement : la zone qui défile est marquée puis démarquée après le délai", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const doc = documentFactice();
    const zone = element();
    installerDefilementDiscret(doc);
    doc.defiler(zone);
    assert.ok(zone.marque());
    mock.timers.tick(DELAI_DEFILEMENT_MS - 1);
    doc.defiler(zone); // un nouveau mouvement repousse l'effacement
    mock.timers.tick(DELAI_DEFILEMENT_MS - 1);
    assert.ok(zone.marque());
    assert.equal(zone.ecritures(), 1, "attribut posé une seule fois pendant un défilement continu");
    mock.timers.tick(1);
    assert.ok(!zone.marque());
  } finally {
    mock.timers.reset();
  }
});

test("défilement : le défilement de la page marque html", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const doc = documentFactice();
    installerDefilementDiscret(doc);
    doc.defiler(doc);
    assert.ok(doc.documentElement.marque());
    assert.ok(!doc.body.marque());
  } finally {
    mock.timers.reset();
  }
});

test("défilement : le nettoyage retire l'écoute et les marques", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const doc = documentFactice();
    const zone = element();
    const retirer = installerDefilementDiscret(doc);
    doc.defiler(zone);
    retirer();
    assert.equal(doc.ecouteurs.length, 0);
    assert.ok(!zone.marque());
    doc.defiler(null); // cible inattendue : ignorée sans erreur
  } finally {
    mock.timers.reset();
  }
});

test("défilement : la feuille de style masque les barres au repos et les montre sur la marque ou au focus", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\*\s*\{\s*scrollbar-width: thin;\s*scrollbar-color: transparent transparent;/);
  assert.match(css, /\[data-defile\],\s*:focus-visible\s*\{\s*scrollbar-color: var\(--scrollbar-thumb\) transparent;/);
});
