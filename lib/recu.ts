// Lot 7 — reçu d'inscription v2 (maquette docs/taf/maquettes/07_recu_et_pwa.html du dossier parent) : règles pures,
// testées par tests/recu.test.mjs. Le reçu circule (imprimé, partagé) : aucune donnée de santé n'y figure.
// Le QR code contient seulement le matricule, comme avant : les reçus et badges déjà imprimés restent lisibles.

export type TonPaiement = "ok" | "attente" | "refus"

/** Statut de paiement imprimé : réel, jamais « validé » par défaut. */
export function paiementRecu(statut: string | null | undefined): { libelle: string; ton: TonPaiement } {
  switch (statut) {
    case "verifie":
    case "completed":
      return { libelle: "Paiement vérifié", ton: "ok" }
    case "rejete":
      return { libelle: "Paiement refusé : contactez l'organisation", ton: "refus" }
    default:
      return { libelle: "Paiement en attente de vérification", ton: "attente" }
  }
}

/** « Masculin » / « Féminin » ; valeur d'origine sinon. */
export const sexeRecu = (sexe: string | null | undefined) =>
  sexe === "M" ? "Masculin" : sexe === "F" ? "Féminin" : (sexe || "—")

/** « 04/03/2010 (16 ans) », « 16 ans » sans date, « — » sans rien. */
export function naissanceRecu(dateNaissance: string | null | undefined, age: number | string | null | undefined): string {
  const ageTexte = age !== null && age !== undefined && `${age}`.trim() !== "" ? `${age} ans` : ""
  const d = dateNaissance ? new Date(dateNaissance) : null
  if (d && !Number.isNaN(d.getTime())) {
    const date = d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" })
    return ageTexte ? `${date} (${ageTexte})` : date
  }
  return ageTexte || "—"
}

/** « Émis le 14/12/2026 à 10 h 42 » (heure locale). */
export function emissionRecu(maintenant: Date = new Date()): string {
  const date = maintenant.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" })
  const h = String(maintenant.getHours()).padStart(2, "0")
  const m = String(maintenant.getMinutes()).padStart(2, "0")
  return `Émis le ${date} à ${h} h ${m}`
}

/** Nom du fichier : Recu-AnNour-ANNOUR26-NASSR-001.pdf (caractères sûrs seulement). */
export const nomFichierRecu = (matricule: string) =>
  `Recu-AnNour-${(matricule || "inscription").replace(/[^A-Za-z0-9-]/g, "")}.pdf`

/** Champs « Participant » imprimés (les valeurs vides sont omises, sauf les champs toujours connus). */
export function champsParticipant(d: {
  sexe?: string | null
  dateNaissance?: string | null
  age?: number | string | null
  niveauAcademique?: string | null
  communeHabitation?: string | null
  dortoir?: string | null
  contactParent?: string | null
}): { libelle: string; valeur: string }[] {
  const champs = [
    { libelle: "Sexe", valeur: sexeRecu(d.sexe) },
    { libelle: d.dateNaissance ? "Date de naissance" : "Âge", valeur: naissanceRecu(d.dateNaissance, d.age) },
    { libelle: "Niveau scolaire", valeur: d.niveauAcademique?.trim() || "" },
    { libelle: "Commune", valeur: d.communeHabitation?.trim() || "" },
    { libelle: "Dortoir", valeur: d.dortoir?.trim() || "" },
    { libelle: "Contact parent", valeur: d.contactParent?.trim() || "" },
  ]
  return champs.filter((c) => c.valeur !== "")
}

export const ETAPES_RECU: readonly { titre: string; texte: string }[] = [
  { titre: "À l'accueil", texte: "Présentez ce reçu, imprimé ou sur votre téléphone." },
  { titre: "Pendant le séminaire", texte: "Le QR code sert aux tests, aux présences et à l'infirmerie." },
  { titre: "Gardez-le", texte: "En cas de perte, le matricule suffit pour vous retrouver." },
]

export const A_APPORTER = "effets personnels, vêtements, nécessaire de toilette, Coran, cahier et stylo."
