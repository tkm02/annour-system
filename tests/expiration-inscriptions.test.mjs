// Échéances de paiement des inscriptions (lib/expiration-inscriptions.ts) — données fictives
import assert from "node:assert/strict";
import { test } from "node:test";

import { echeancePaiement, listesExpiration, sansExpirees } from "../lib/expiration-inscriptions.ts";
import { PAYMENT_STATUS_FILTERS, isPaymentVerified, paymentStatusInfo } from "../lib/payment-status.ts";

const MAINTENANT = new Date("2026-12-20T12:00:00Z");
const suivi = (champs = {}) => ({
  actif: true, depuis: null, simulation: false, delai_jours: 5, total_echues: 0, total_bientot: 0, total_sans_place: 0,
  echues: [], bientot: [], sans_place: [], ...champs,
});

test("statut « Expirée » : libellé, filtre, jamais considéré comme payé", () => {
  assert.deepEqual(paymentStatusInfo("expiree"), { label: "Expirée", tone: "neutral" });
  assert.ok(PAYMENT_STATUS_FILTERS.includes("expiree"));
  assert.equal(isPaymentVerified("expiree"), false);
});

test("sansExpirees : seules les expirées sont retirées, statut absent compris dans la liste", () => {
  const lignes = [{ payment_status: "expiree" }, { payment_status: "en_attente" }, { payment_status: null }, {}];
  assert.deepEqual(sansExpirees(lignes), lignes.slice(1));
});

test("échéance : jours, heures, dépassée, absente", () => {
  assert.deepEqual(echeancePaiement("2026-12-24T13:00:00Z", MAINTENANT), { texte: "Expire dans 4 j", urgent: false });
  assert.deepEqual(echeancePaiement("2026-12-22T12:00:00Z", MAINTENANT), { texte: "Expire dans 2 j", urgent: true });
  assert.deepEqual(echeancePaiement("2026-12-20T16:30:00Z", MAINTENANT), { texte: "Expire dans 5 h", urgent: true });
  assert.deepEqual(echeancePaiement("2026-12-20T11:59:00Z", MAINTENANT), { texte: "Délai dépassé", urgent: true });
  for (const v of [null, undefined, "", "pas une date"]) assert.equal(echeancePaiement(v, MAINTENANT), null);
});

test("listes : vides omises, payées sans place en premier, textes selon la simulation", () => {
  assert.deepEqual(listesExpiration(suivi()), []);
  const reel = listesExpiration(suivi({ total_echues: 1, total_bientot: 2, total_sans_place: 1 }));
  assert.deepEqual(reel.map((l) => l.titre), [
    "1 inscription payée sans place de dortoir", "2 inscriptions impayées expirent dans moins de 48 h",
    "1 inscription impayée au délai dépassé",
  ]);
  const simulation = listesExpiration(suivi({ simulation: true, total_echues: 3, total_bientot: 1 }));
  assert.deepEqual(simulation.map((l) => l.titre), [
    "1 inscription impayée à moins de 48 h de l'échéance", "3 inscriptions impayées depuis plus de 5 jours",
  ]);
  assert.match(simulation[1].aide, /^Simulation/);
});
