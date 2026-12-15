// Tests de lib/paiement-wave.ts (paiement Wave, 2026-12-14) — données fictives
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  STATUTS_SESSION_FILTRES, casEcartWave, estRemboursable, estVerifiable, lienPaiementPossible, messageStatutWave,
  methodePaiement, standPaye, standValidable,
  montantSigne, paiementStand, periodeParDefaut, statutSessionWave, tauxEncaissement, tonEcart,
  validerMotifRemboursement, validerPeriodeImport,
} from "../lib/paiement-wave.ts";

const TODAY = new Date(Date.UTC(2026, 11, 14, 10)); // 14/12/2026
const fcfa = (n) => `${n} F`;

test("statuts de session : libellés connus, valeur inconnue affichée telle quelle", () => {
  for (const s of STATUTS_SESSION_FILTRES) assert.notEqual(statutSessionWave(s).label, s);
  assert.equal(statutSessionWave("paye").tone, "success");
  assert.deepEqual(statutSessionWave("bizarre"), { label: "bizarre", tone: "neutral" });
  assert.equal(statutSessionWave(null).label, "Inconnu");
});

test("actions : remboursement des paiements encaissés seulement, vérification des sessions non closes", () => {
  for (const s of ["paye", "doublon", "anomalie"]) assert.equal(estRemboursable(s), true, s);
  for (const s of ["ouvert", "echec", "expire", "rembourse"]) assert.equal(estRemboursable(s), false, s);
  for (const s of ["ouvert", "echec", "expire", "paye"]) assert.equal(estVerifiable(s), true, s);
  for (const s of ["rembourse", "doublon"]) assert.equal(estVerifiable(s), false, s);
});

test("méthode de paiement d'une inscription", () => {
  assert.equal(methodePaiement("wave"), "Wave en ligne");
  assert.equal(methodePaiement("ocr"), "Reçu (lecture automatique)");
  assert.equal(methodePaiement("manuel"), "Validation manuelle");
  assert.equal(methodePaiement(null), "—");
  assert.equal(methodePaiement("autre"), "autre");
});

test("écarts : libellé et action, cas inconnu conservé", () => {
  assert.match(casEcartWave("paye_chez_wave_non_confirme").action, /Vérifier/);
  assert.match(casEcartWave("paye_non_applique").action, /Vérifier/);
  assert.deepEqual(casEcartWave("nouveau_cas"), { label: "nouveau_cas", action: "" });
  assert.equal(tonEcart(0), "success");
  assert.equal(tonEcart(-300), "warning");
  assert.equal(tonEcart(null), "neutral");
});

test("montant signé et taux d'encaissement", () => {
  assert.equal(montantSigne(1500, fcfa), "+ 1500 F");
  assert.equal(montantSigne(-300, fcfa), "− 300 F");
  assert.equal(montantSigne(0, fcfa), "0 F");
  assert.equal(montantSigne(null, fcfa), "—");
  assert.equal(tauxEncaissement(3000, 6000), 50);
  assert.equal(tauxEncaissement(0, 0), 0);
});

test("période d'import : 7 jours par défaut, bornes contrôlées", () => {
  assert.deepEqual(periodeParDefaut(TODAY), { du: "2026-12-08", au: "2026-12-14" });
  assert.equal(validerPeriodeImport("2026-12-08", "2026-12-14", TODAY), null);
  assert.match(validerPeriodeImport("", "2026-12-14", TODAY), /obligatoires/);
  assert.match(validerPeriodeImport("2026-12-10", "2026-12-09", TODAY), /précède/);
  assert.match(validerPeriodeImport("2026-12-10", "2026-12-15", TODAY), /aujourd'hui/);
  assert.equal(validerPeriodeImport("2026-11-14", "2026-12-14", TODAY), null); // 31 jours
  assert.match(validerPeriodeImport("2026-11-13", "2026-12-14", TODAY), /31 jours/);
});

test("motif de remboursement : 5 à 500 caractères", () => {
  assert.match(validerMotifRemboursement("  abc "), /5 caractères/);
  assert.equal(validerMotifRemboursement("Double paiement"), null);
  assert.match(validerMotifRemboursement("x".repeat(501)), /500/);
});

test("paiement d'un stand et messages du statut Wave", () => {
  assert.equal(paiementStand("paye").label, "Payé");
  assert.equal(paiementStand("rembourse").label, "Remboursé");
  assert.equal(paiementStand(null).label, "Non payé");
  assert.equal(paiementStand("non_paye").tone, "warning");
  assert.equal(messageStatutWave("echec", "Solde Wave insuffisant"), "Solde Wave insuffisant");
  assert.match(messageStatutWave("expire"), /expiré/);
  assert.match(messageStatutWave("en_attente"), /attente/);
});

test("stands (2026-12-14) : paiement avant validation, refus payé à rembourser, lien de paiement", () => {
  assert.equal(paiementStand("a_rembourser").label, "Payé — à rembourser");
  assert.equal(standPaye("a_rembourser"), true);
  assert.equal(standPaye("rembourse"), false);
  assert.equal(standValidable("en_attente", "non_paye"), false);
  assert.equal(standValidable("en_attente", null), false);
  assert.equal(standValidable("en_attente", "paye"), true);
  assert.equal(standValidable("refusee", "a_rembourser"), true);
  assert.equal(standValidable("validee", "non_paye"), true); // ancienne demande validée : changement de numéro
  assert.equal(lienPaiementPossible("en_attente", "non_paye"), true);
  assert.equal(lienPaiementPossible("refusee", "non_paye"), false);
  assert.equal(lienPaiementPossible("en_attente", "paye"), false);
});
