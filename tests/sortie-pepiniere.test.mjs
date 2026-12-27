import assert from "node:assert/strict"
import { test } from "node:test"

import { PAR_LES_TESTS, corpsSortie, erreursSortie } from "../lib/sortie-pepiniere.ts"

const saisie = { dortoir: "NASSR", niveau: PAR_LES_TESTS, coran: PAR_LES_TESTS, motif: "  Niveau du primaire " }

test("dortoir et motif obligatoires", () => {
  assert.deepEqual(erreursSortie(saisie), {})
  assert.deepEqual(Object.keys(erreursSortie({ ...saisie, dortoir: "", motif: " a  " })), ["dortoir", "motif"])
})

test("corps : niveaux envoyés seulement s'ils sont fixés à la main", () => {
  assert.deepEqual(corpsSortie(saisie), { dortoir_code: "NASSR", motif: "Niveau du primaire" })
  assert.deepEqual(corpsSortie({ ...saisie, niveau: "Primaire B - Sofar", coran: "Débutant" }), {
    dortoir_code: "NASSR", motif: "Niveau du primaire", niveau: "Primaire B - Sofar", coran_niveau: "Débutant",
  })
})
