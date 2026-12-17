// Période de dates (guide des écrans métier, § 4.4) : durée, libellé, limite de 31 jours, raccourcis.
import { test } from "node:test";
import assert from "node:assert/strict";

import { dureeJours, erreurPeriode, libellePeriode, raccourcisPeriode, versJour } from "../lib/periode.ts";

test("période : durée bornes comprises, 0 si inversée ou invalide", () => {
  assert.equal(dureeJours({ debut: "2026-12-11", fin: "2026-12-17" }), 7);
  assert.equal(dureeJours({ debut: "2026-12-17", fin: "2026-12-17" }), 1);
  assert.equal(dureeJours({ debut: "2026-12-18", fin: "2026-12-17" }), 0);
  assert.equal(dureeJours({ debut: "", fin: "2026-12-17" }), 0);
  assert.equal(dureeJours({ debut: "2026-03-01", fin: "2026-03-31" }), 31); // passage à l'heure d'été compris
});

test("période : libellé « 11/12/2026 → 17/12/2026 », « 7 jours »", () => {
  assert.deepEqual(libellePeriode({ debut: "2026-12-11", fin: "2026-12-17" }), { dates: "11/12/2026 → 17/12/2026", duree: "7 jours" });
  assert.equal(libellePeriode({ debut: "2026-12-11", fin: "2026-12-11" }).duree, "1 jour");
});

test("période : erreurs, dont 31 jours au plus par import", () => {
  assert.equal(erreurPeriode({ debut: "2026-12-01", fin: "2026-12-31" }, 31), null);
  assert.equal(erreurPeriode({ debut: "2026-12-01", fin: "2027-01-01" }, 31), "31 jours au plus par import.");
  assert.equal(erreurPeriode({ debut: "2026-12-10", fin: "2026-12-01" }), "La date de fin précède la date de début.");
  assert.equal(erreurPeriode({ debut: "", fin: "" }), "Choisissez les deux dates.");
});

test("période : raccourcis 7 derniers jours et mois en cours", () => {
  const [sept, mois] = raccourcisPeriode(new Date(2026, 11, 17));
  assert.deepEqual(sept.periode, { debut: "2026-12-11", fin: "2026-12-17" });
  assert.deepEqual(mois.periode, { debut: "2026-12-01", fin: "2026-12-17" });
  assert.equal(versJour(new Date(2026, 0, 5)), "2026-01-05");
});
