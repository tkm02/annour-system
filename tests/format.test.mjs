// Formatage des nombres (guide des écrans métier, § 3) : séparateur insécable partout, signe moins réel, pluriel.
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  formatMontant, formatMontantSigne, formatNombre, formatPourcentage, formatSigne, pluriel,
} from "../lib/format.ts";

const NBSP = " ";

test("nombres : espace insécable U+00A0, jamais l'espace fine U+202F", () => {
  assert.equal(formatNombre(65000), `65${NBSP}000`);
  assert.equal(formatNombre(1234567), `1${NBSP}234${NBSP}567`);
  assert.equal(formatNombre(0), "0");
  assert.equal(formatNombre(null), "0");
  assert.equal(formatNombre(Number.NaN), "0");
  for (const s of [formatNombre(65000), formatMontant(141000), formatPourcentage(0.62), pluriel(1200, "a", "b")]) {
    assert.ok(!s.includes(" "), s);
  }
});

test("montants : unité FCFA, signe moins réel U+2212", () => {
  assert.equal(formatMontant(65000), `65${NBSP}000${NBSP}FCFA`);
  assert.equal(formatMontant(-14000), `−14${NBSP}000${NBSP}FCFA`);
  assert.equal(formatMontant(12.6), `13${NBSP}FCFA`);
  assert.equal(formatSigne(25000), `+25${NBSP}000`);
  assert.equal(formatSigne(-14000), `−14${NBSP}000`);
  assert.equal(formatSigne(0), "0");
  assert.equal(formatMontantSigne(-500), `−500${NBSP}FCFA`);
});

test("pourcentages : entier, espace insécable avant %", () => {
  assert.equal(formatPourcentage(0.62), `62${NBSP}%`);
  assert.equal(formatPourcentage(1), `100${NBSP}%`);
  assert.equal(formatPourcentage(null), `0${NBSP}%`);
});

test("pluriel : 0 et 1 au singulier", () => {
  assert.equal(pluriel(0, "opération", "opérations"), `0${NBSP}opération`);
  assert.equal(pluriel(1, "opération", "opérations"), `1${NBSP}opération`);
  assert.equal(pluriel(3, "opération", "opérations"), `3${NBSP}opérations`);
});
