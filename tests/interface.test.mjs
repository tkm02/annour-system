// Règles d'interface communes (lot 5 du plan de correction UI 2026-12) : contrôles sur le code source, pour qu'un nouvel
// écran ne réintroduise pas un défaut déjà corrigé.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const RACINE = fileURLToPath(new URL("../", import.meta.url))
const fichiers = (dossier) => readdirSync(join(RACINE, dossier), { recursive: true })
  .filter((f) => f.endsWith(".tsx")).map((f) => join(dossier, f))
const ecrans = [...fichiers("app"), ...fichiers("components")].map((f) => ({ f, code: readFileSync(join(RACINE, f), "utf8") }))

test("fenêtres : largeur maximale toujours préfixée (sm:…), sinon la marge du téléphone disparaît", () => {
  // max-w-full : plein écran voulu sur téléphone (fiche CO)
  const ecarts = ecrans.flatMap(({ f, code }) =>
    [...code.matchAll(/<(?:Alert)?DialogContent[^>]*className="([^"]*)"/g)]
      .filter((m) => /(^|\s)max-w-(?!full)/.test(m[1])).map((m) => `${f} : ${m[1]}`))
  assert.deepEqual(ecarts, [])
})

test("étiquettes (Badge) : élément en ligne, utilisable dans un paragraphe", () => {
  const badge = readFileSync(join(RACINE, "components/ui/badge.tsx"), "utf8")
  assert.match(badge, /<span/)
  assert.doesNotMatch(badge, /<div/)
})

test("pages : pas de rendu vide selon la session (erreur d'hydratation) ; DashboardLayout contrôle l'accès", () => {
  const ecarts = ecrans.filter(({ f, code }) => /[\\/]page\.tsx$/.test(f) && /if \(!user[^)]*\)+\s*\{?\s*return null/.test(code))
  assert.deepEqual(ecarts.map((e) => e.f), [])
})

test("pages connectées : titre d'onglet propre à chaque page (lib/titre-page.ts)", () => {
  const HORS_SESSION = ["app/page.tsx", "app/inscription/page.tsx"]
  const pages = ecrans.map((e) => e.f.replaceAll("\\", "/")).filter((f) => f.endsWith("/page.tsx") && !HORS_SESSION.includes(f))
  const titres = new Map()
  for (const page of pages) {
    const code = readFileSync(join(RACINE, page.replace("page.tsx", "layout.tsx")), "utf8")
    const titre = /titrePage\("([^"]+)"\)|title: "([^"]+)"/.exec(code)
    assert.ok(titre, `${page} : titre absent de son layout.tsx`)
    const texte = titre[1] ?? titre[2]
    assert.ok(!titres.has(texte), `« ${texte} » : même titre pour ${page} et ${titres.get(texte)}`)
    titres.set(texte, page)
  }
  assert.ok(pages.length > 25)
})

test("dossier de santé : allergies rappelées dans la fiche, l'ajout et le détail d'une consultation", () => {
  for (const f of ["health-seminarist-modal", "add-consultation-modal", "consultation-modal"]) {
    const code = readFileSync(join(RACINE, `components/health/${f}.tsx`), "utf8")
    assert.match(code, /<BandeauVital/, f)
    assert.match(code, /<AbandonConfirm/, `${f} : saisie perdue sans confirmation`)
  }
})

test("montants : toujours par formatMontant (« FCFA », espaces insécables)", () => {
  const ecarts = ecrans.filter(({ code }) => /toLocaleString\([^)]*\)\}?\s*(F|FCFA)\b/.test(code))
  assert.deepEqual(ecarts.map((e) => e.f), [])
})

test("dossier de santé : boutons du pied identifiés (key), sinon « Modifier » envoie le formulaire qu'il ouvre", () => {
  for (const f of ["health-seminarist-modal", "consultation-modal"]) {
    const code = readFileSync(join(RACINE, `components/health/${f}.tsx`), "utf8")
    const pied = code.slice(code.indexOf("const pied ="), code.indexOf("return (", code.indexOf("const pied =")))
    const sansCle = [...pied.matchAll(/<Button(?! key=)/g)]
    assert.equal(sansCle.length, 0, f)
  }
})
