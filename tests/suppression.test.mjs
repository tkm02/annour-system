// Dette B-25 : motifs de suppression d'un séminariste, mêmes valeurs que l'API (MotifSuppression)
import { test } from "node:test";
import assert from "node:assert/strict";

import { MOTIFS_SUPPRESSION } from "../lib/suppression.ts";

test("motifs identiques à ceux acceptés par l'API", () => {
  assert.deepEqual(MOTIFS_SUPPRESSION.map((m) => m.value), ["doublon", "erreur_saisie", "desistement", "autre"]);
});

test("chaque motif a un libellé lisible", () => {
  for (const m of MOTIFS_SUPPRESSION) assert.ok(m.label.length > 2, m.value);
});
