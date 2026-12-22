// Petits utilitaires de lib/ que rien d'autre ne chargeait (mesure de couverture, dette F-04).
import { test } from "node:test";
import assert from "node:assert/strict";

import { titrePage } from "../lib/titre-page.ts";
import { cn } from "../lib/utils.ts";

test("titre de page : suffixe An-Nour et page jamais indexée", () => {
  assert.deepEqual(titrePage("Finances"), {
    title: "Finances — An-Nour",
    robots: { index: false, follow: false },
  });
});

test("cn : classes conditionnelles, la dernière classe Tailwind en conflit l'emporte", () => {
  assert.equal(cn("px-2 py-1", false && "hidden", "px-4"), "py-1 px-4");
  assert.equal(cn(), "");
});
