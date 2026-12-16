// Dossier de santé (lot 6 du plan UI 2026-12) : numéros à appeler, saisie modifiée, contrôle du contact.
import { test } from "node:test"
import assert from "node:assert/strict"

import { diffInformations } from "../lib/consultation-form.ts"
import { operationWave } from "../lib/paiement-wave.ts"
import { saisieModifiee } from "../lib/saisie.ts"
import { numerosTelephone } from "../lib/telephone.ts"

test("parent à prévenir : un lien d'appel par numéro reconnu", () => {
  assert.deepEqual(numerosTelephone("07 00 00 00 01 / 0500000002"), [
    { affiche: "07 00 00 00 01", lien: "tel:0700000001" },
    { affiche: "0500000002", lien: "tel:0500000002" },
  ])
  assert.equal(numerosTelephone("+225 07 00 00 00 01")[0].lien, "tel:+2250700000001")
  for (const vide of [null, undefined, "", "Non communiqué", "123"]) assert.deepEqual(numerosTelephone(vide), [])
})

test("saisie modifiée : compare chaque champ à sa valeur de départ", () => {
  const depart = { motif: "", notes: "Fictif" }
  assert.equal(saisieModifiee(depart, { ...depart }), false)
  assert.equal(saisieModifiee(depart, { ...depart, motif: "Fièvre (fictif)" }), true)
})

test("informations médicales : contact vide signalé sur son champ", () => {
  const original = { contact_parent: "0700000001", allergies: null, antecedents_medicaux: null, date_naissance: null }
  const r = diffInformations(original, { contact_parent: " ", allergies: "", antecedents_medicaux: "", date_naissance: "" })
  assert.equal(r.champ, "contact_parent")
  assert.deepEqual(r.update, {})
})

test("relevé Wave : types d'opération en français, code inconnu montré tel quel", () => {
  assert.equal(operationWave("api_checkout"), "Paiements en ligne")
  assert.equal(operationWave("type_futur"), "type_futur")
})
