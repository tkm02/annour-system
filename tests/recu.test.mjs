// Tests de lib/recu.ts (reçu d'inscription v2, lot 7) — données fictives
import "./helpers/resolution-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { champsParticipant, emissionRecu, naissanceRecu, nomFichierRecu, paiementRecu, sexeRecu } = await import("../lib/recu.ts");

test("paiement : statut réel, jamais « vérifié » par défaut", () => {
  assert.deepEqual(paiementRecu("verifie"), { libelle: "Paiement vérifié", ton: "ok" });
  assert.equal(paiementRecu("completed").ton, "ok");
  assert.equal(paiementRecu("rejete").ton, "refus");
  for (const s of ["en_attente", "erreur", undefined, null, "inconnu"]) assert.equal(paiementRecu(s).ton, "attente", String(s));
});

test("participant : sexe, naissance et âge, champs vides omis", () => {
  assert.equal(sexeRecu("F"), "Féminin");
  assert.equal(sexeRecu(""), "—");
  assert.equal(naissanceRecu("2010-03-04T00:00:00Z", 16), "04/03/2010 (16 ans)");
  assert.equal(naissanceRecu(null, 15), "15 ans");
  assert.equal(naissanceRecu("pas une date", ""), "—");
  const champs = champsParticipant({ sexe: "M", age: 15, niveauAcademique: "Seconde", communeHabitation: " ", dortoir: "Nassr" });
  assert.deepEqual(champs.map((c) => c.libelle), ["Sexe", "Âge", "Niveau scolaire", "Dortoir"]);
});

test("émission et nom de fichier", () => {
  assert.equal(emissionRecu(new Date(2026, 11, 14, 9, 5)), "Émis le 14/12/2026 à 09 h 05");
  assert.equal(nomFichierRecu("ANNOUR26-NASSR-001"), "Recu-AnNour-ANNOUR26-NASSR-001.pdf");
  assert.equal(nomFichierRecu("../x y"), "Recu-AnNour-xy.pdf");
});

test("aucune donnée de santé ni service QR extérieur dans le générateur du reçu", () => {
  const source = readFileSync(new URL("../lib/pdf-generator.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /allergie|antecedent|healthInfo/i);
  assert.doesNotMatch(source, /qrserver|chart\.googleapis/i);
});
