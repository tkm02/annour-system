// Tests de lib/stands.ts (réservations de stand, lot 6, offres du 2026-12-07) — données fictives
import "./helpers/resolution-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const {
  analyserNumerosStand, badgesPrevus, exposantsDe, formaterPrix, libelleExposant, libelleOffre, NUMEROS_PAR_RESERVATION,
  OFFRES_STAND, STATUTS_STAND, totauxStands,
} = await import("../lib/stands.ts");

const GRAND = { nom_prenoms: "Kone Awa", sexe: "F", exposant2_nom_prenoms: "Kone Mariam", exposant2_sexe: "F", badges_supplementaires: 0 };
const PETIT = { nom_prenoms: "Traore Ali", sexe: "M", exposant2_nom_prenoms: null, exposant2_sexe: null, badges_supplementaires: 0 };

test("numéros de stand : séparateurs, majuscules, bornes et doublons", () => {
  assert.deepEqual(analyserNumerosStand(" a12, A13 ;b-2 ", 3), { numeros: ["A12", "A13", "B-2"], erreur: null });
  assert.match(analyserNumerosStand("", 2).erreur, /au moins un/);
  assert.match(analyserNumerosStand("A1 a1", 2).erreur, /deux fois/);
  assert.match(analyserNumerosStand("A1 A2 A3", 2).erreur, /2 stands demandés au plus/);
  assert.match(analyserNumerosStand("=1", 2).erreur, /invalide/);
  assert.match(analyserNumerosStand("ABCDEFGHIJK", 2).erreur, /invalide/);
  // une offre = un stand
  assert.equal(NUMEROS_PAR_RESERVATION, 1);
  assert.match(analyserNumerosStand("A1, A2", NUMEROS_PAR_RESERVATION).erreur, /1 stand demandé au plus/);
});

test("offres : libellés et exposants inclus", () => {
  assert.deepEqual(OFFRES_STAND, { petit: { libelle: "Petit stand", nbExposants: 1 }, grand: { libelle: "Grand stand", nbExposants: 2 } });
  assert.equal(libelleOffre("grand"), "Grand stand");
  assert.equal(libelleOffre(null), "Offre non renseignée");
  assert.equal(formaterPrix(25000), "25\u00a0000\u00a0FCFA"); // jamais l'espace fine U+202F (absente de la police)
  assert.equal(formaterPrix(null), "—");
});

test("exposants : titulaire puis second exposant du grand stand", () => {
  assert.deepEqual(exposantsDe(GRAND).map(libelleExposant), ["Kone Awa (Femme)", "Kone Mariam (Femme)"]);
  assert.deepEqual(exposantsDe(PETIT).map((e) => e.titulaire), [true]);
  assert.equal(libelleExposant({ nom: "Sans Sexe", sexe: null, titulaire: true }), "Sans Sexe");
});

test("badges prévus : un par exposant + supplémentaires", () => {
  assert.equal(badgesPrevus(GRAND), 2);
  assert.equal(badgesPrevus({ ...PETIT, badges_supplementaires: 1 }), 2);
});

test("totaux : demandes, statuts, stands attribués et montant des validées", () => {
  const t = totauxStands([
    { statut: "en_attente", stands_attribues: [], prix: 15000 },
    { statut: "validee", stands_attribues: ["A1"], prix: 25000 },
    { statut: "validee", stands_attribues: ["A2"], prix: 15000 },
    { statut: "validee", stands_attribues: [], prix: null },
    { statut: "refusee", stands_attribues: [], prix: 25000 },
  ]);
  assert.deepEqual(t, { demandes: 5, enAttente: 1, validees: 3, standsAttribues: 2, montantValide: 40000 });
  assert.deepEqual(Object.keys(STATUTS_STAND), ["en_attente", "validee", "refusee"]);
});

test("onglets (décision D3) : groupes disjoints, la somme égale « Toutes »", async () => {
  const { compterOngletsStand, ongletStand } = await import("../lib/stands.ts");
  const lignes = [
    { statut: "en_attente", statut_paiement: null },
    { statut: "en_attente", statut_paiement: "non_paye" },
    { statut: "en_attente", statut_paiement: "paye" },
    { statut: "validee", statut_paiement: "paye" },
    { statut: "refusee", statut_paiement: "a_rembourser" },
    { statut: "refusee", statut_paiement: "rembourse" },
  ];
  assert.equal(ongletStand(lignes[0]), "attente_paiement");
  assert.equal(ongletStand(lignes[2]), "payees_a_valider");
  const n = compterOngletsStand(lignes);
  assert.deepEqual(n, { toutes: 6, attente_paiement: 2, payees_a_valider: 1, validees: 1, refusees: 2 });
  assert.equal(n.attente_paiement + n.payees_a_valider + n.validees + n.refusees, n.toutes);
});

test("tuiles Stands : validé, encaissé (« payé » seulement), en suspens, à rembourser", async () => {
  const { syntheseStands } = await import("../lib/stands.ts");
  const s = syntheseStands([
    { statut: "validee", statut_paiement: "paye", prix: 25000 },
    { statut: "en_attente", statut_paiement: "paye", prix: 15000 },
    { statut: "en_attente", statut_paiement: null, prix: 15000 },
    { statut: "refusee", statut_paiement: "a_rembourser", prix: 25000 },
    { statut: "refusee", statut_paiement: "rembourse", prix: 15000 },
  ]);
  assert.deepEqual(s, {
    montantValide: 25000, nbValidees: 1, montantEncaisse: 40000, nbPaiements: 2,
    nbAValider: 1, montantEnSuspens: 15000, nbARembourser: 1, montantARembourser: 25000,
  });
});
