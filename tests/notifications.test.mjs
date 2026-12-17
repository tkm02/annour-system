// Tests de lib/notifications.ts — compteur, libellé accessible, dates relatives, liens (refonte, partie 6)
import { test } from "node:test";
import assert from "node:assert/strict";

import { libelleCloche, lienInterne, quand, texteCompteur } from "../lib/notifications.ts";

test("compteur masqué à 0, nombre jusqu'à 9, puis 9+", () => {
  assert.deepEqual([0, 1, 9, 10, 42].map(texteCompteur), ["", "1", "9", "9+", "9+"]);
});

test("aria-label du bouton avec le nombre de non lues", () => {
  assert.equal(libelleCloche(0), "Notifications");
  assert.equal(libelleCloche(1), "Notifications — 1 non lue");
  assert.equal(libelleCloche(3), "Notifications — 3 non lues");
});

test("dates relatives", () => {
  const maintenant = new Date("2026-12-17T15:00:00");
  assert.equal(quand("2026-12-17T14:59:30", maintenant), "à l'instant");
  assert.equal(quand("2026-12-17T14:35:00", maintenant), "il y a 25 min");
  assert.equal(quand("2026-12-17T11:00:00", maintenant), "il y a 4 h");
  assert.match(quand("2026-12-16T09:05:00", maintenant), /^hier à 09:05$/);
  assert.match(quand("2026-12-02T09:05:00", maintenant), /^2 déc\.?$/);
});

test("seuls les liens internes sont suivis", () => {
  assert.equal(lienInterne("/finance/paiements"), "/finance/paiements");
  for (const lien of ["https://exemple.test", "//exemple.test", "javascript:alert(1)", "", null, undefined]) {
    assert.equal(lienInterne(lien), null);
  }
});
