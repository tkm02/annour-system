// Référence courte (guide des écrans métier, § 8.3) : « STAND-ANNOUR26-JNZ4WM » → « #JNZ4WM ». La référence
// complète reste dans l'infobulle et le presse-papiers. Logique pure, testée par tests/reference.test.mjs.
export function referenceCourte(reference: string | null | undefined): string {
  const r = String(reference ?? "").trim()
  if (!r) return "—"
  const fin = r.split("-").filter(Boolean).pop() ?? r
  return `#${fin}`
}
