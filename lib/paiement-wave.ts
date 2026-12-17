// Paiement Wave (2026-12-14) : libellés, contrôles et calculs d'affichage du back-office (page Compte Wave,
// paiements, stands, ajout d'un séminariste). Aucun import d'exécution : module testé directement par `npm test`.
// Contrat de l'API : dépôt Backend, docs/features/PAIEMENT_WAVE.md.

export type Ton = "neutral" | "info" | "warning" | "success" | "danger"

export interface Libelle {
  label: string
  tone: Ton
}

/** Statut d'une session de paiement Wave (table paiements_wave). */
export const STATUT_SESSION_WAVE: Record<string, Libelle> = {
  ouvert: { label: "Ouverte", tone: "info" },
  paye: { label: "Payée", tone: "success" },
  echec: { label: "Échec", tone: "danger" },
  expire: { label: "Expirée", tone: "neutral" },
  rembourse: { label: "Remboursée", tone: "neutral" },
  doublon: { label: "Doublon (à rembourser)", tone: "warning" },
  anomalie: { label: "Anomalie", tone: "danger" },
}

export const STATUTS_SESSION_FILTRES = ["ouvert", "paye", "echec", "expire", "rembourse", "doublon", "anomalie"] as const

export const statutSessionWave = (statut: string | null | undefined): Libelle =>
  (statut && STATUT_SESSION_WAVE[statut]) || { label: statut || "Inconnu", tone: "neutral" }

/** Un paiement encaissé peut être remboursé (super_admin) : payé, doublon ou anomalie (règle de l'API). */
export const estRemboursable = (statut: string | null | undefined) =>
  statut === "paye" || statut === "doublon" || statut === "anomalie"

/** « Vérifier chez Wave » : session pas définitivement close, ou payée (termine une confirmation interrompue ; sans
 * effet si tout est déjà enregistré). */
export const estVerifiable = (statut: string | null | undefined) =>
  statut === "ouvert" || statut === "echec" || statut === "expire" || statut === "paye"

/** Méthode de paiement d'une inscription (registrations.payment_method). */
export function methodePaiement(methode: string | null | undefined): string {
  switch ((methode ?? "").toLowerCase()) {
    case "wave":
      return "Wave en ligne"
    case "ocr":
      return "Reçu (lecture automatique)"
    case "manuel":
      return "Validation manuelle"
    case "":
      return "—"
    default:
      return methode as string
  }
}

/** Type d'opération du relevé (code de Wave) en français ; un code inconnu est montré tel quel. */
const OPERATIONS_WAVE: Record<string, string> = {
  api_checkout: "Paiements en ligne",
  api_checkout_refund: "Remboursements",
  merchant_payment: "Paiements au comptoir",
  merchant_payment_refund: "Remboursements au comptoir",
  api_payout: "Versements envoyés",
  bulk_payment: "Paiements groupés",
  user_transfer: "Transferts",
}
export const operationWave = (type: string) => OPERATIONS_WAVE[type] ?? type

/** Cas d'écart du rapprochement sessions ↔ relevé, avec l'action attendue. */
export const CAS_ECART_WAVE: Record<string, { label: string; action: string }> = {
  montant_different: {
    label: "Montant différent",
    action: "Comparer le montant encaissé chez Wave et le tarif ; corriger ou rembourser.",
  },
  absent_du_releve: {
    label: "Payé en base, absent du relevé",
    action: "Réimporter le relevé du jour ; si l'écart persiste, contrôler la session chez Wave.",
  },
  paye_chez_wave_non_confirme: {
    label: "Payé chez Wave, non confirmé",
    action: "Notification Wave manquée : utiliser « Vérifier » sur la session.",
  },
  paye_non_applique: {
    label: "Payé, inscription ou stand pas à jour",
    action: "Confirmation interrompue : utiliser « Vérifier » sur la session pour la terminer.",
  },
  inconnu_en_base: {
    label: "Encaissement inconnu",
    action: "Paiement en ligne sans session An-Nour (autre usage du compte ?) : à identifier.",
  },
  doublon: { label: "Doublon", action: "Second paiement d'un objet déjà payé : à rembourser." },
  anomalie: { label: "Anomalie", action: "Montant ou référence incohérents : contrôler puis rembourser si besoin." },
}

export const casEcartWave = (cas: string) => CAS_ECART_WAVE[cas] ?? { label: cas, action: "" }

/** Ton d'un écart : 0 = rapproché ; sinon alerte (le signe est affiché à part). */
export const tonEcart = (ecart: number | null | undefined): Ton =>
  ecart === null || ecart === undefined ? "neutral" : ecart === 0 ? "success" : "warning"

/** Montant signé lisible : « + 1 500 FCFA », « − 300 FCFA », « 0 FCFA ». */
export function montantSigne(valeur: number | null | undefined, formater: (n: number) => string): string {
  if (valeur === null || valeur === undefined) return "—"
  if (valeur === 0) return formater(0)
  return `${valeur > 0 ? "+" : "−"} ${formater(Math.abs(valeur))}`
}

/** Taux d'encaissement en % entier (0 si rien n'est attendu). */
export const tauxEncaissement = (encaisse: number, attendu: number) =>
  attendu > 0 ? Math.round((encaisse / attendu) * 100) : 0

/** « 2 payés sur 3 » : le nombre de paiements, écrit à part du pourcentage (qui porte sur les montants). */
export function libellePayes(payes: number, nombre: number): string {
  return `${payes} ${payes > 1 ? "payés" : "payé"} sur ${nombre}`
}

export interface LigneComptaWave {
  categorie: string
  /** null si l'API ne donne pas encore le détail (avant le 2026-12-17) */
  operations: number | null
  entrees: number
  sorties: number
}

/**
 * Lignes du tableau « Comptabilité Finances en mode Wave », triées par montant décroissant. Sans détail de l'API,
 * le montant signé de `par_categorie` est rangé en entrée (positif) ou en sortie (négatif).
 */
export function lignesComptaWave(compta: {
  par_categorie: Record<string, number>
  detail_categories?: Record<string, { operations: number; entrees: number; sorties: number }>
}): LigneComptaWave[] {
  const lignes: LigneComptaWave[] = compta.detail_categories
    ? Object.entries(compta.detail_categories).map(([categorie, d]) => ({ categorie, ...d }))
    : Object.entries(compta.par_categorie).map(([categorie, montant]) => ({
        categorie, operations: null, entrees: montant > 0 ? montant : 0, sorties: montant < 0 ? -montant : 0,
      }))
  return lignes.sort((a, b) => b.entrees + b.sorties - (a.entrees + a.sorties) || a.categorie.localeCompare(b.categorie, "fr"))
}

export const MAX_JOURS_IMPORT = 31

const JOUR = /^\d{4}-\d{2}-\d{2}$/

const jourIso = (date: Date) => date.toISOString().slice(0, 10)

/** Période d'import proposée par défaut : les 7 derniers jours (aujourd'hui compris). */
export function periodeParDefaut(aujourdhui: Date = new Date()): { du: string; au: string } {
  const debut = new Date(aujourdhui.getTime() - 6 * 86400000)
  return { du: jourIso(debut), au: jourIso(aujourdhui) }
}

/** Contrôle local de la période d'import (l'API revalide) ; null si elle est acceptable. */
export function validerPeriodeImport(du: string, au: string, aujourdhui: Date = new Date()): string | null {
  if (!JOUR.test(du) || !JOUR.test(au)) return "Dates de début et de fin obligatoires"
  if (au < du) return "La date de fin précède la date de début"
  if (au > jourIso(aujourdhui)) return "La période ne peut pas dépasser aujourd'hui"
  const jours = Math.round((Date.parse(`${au}T00:00:00Z`) - Date.parse(`${du}T00:00:00Z`)) / 86400000) + 1
  if (jours > MAX_JOURS_IMPORT) return `Période limitée à ${MAX_JOURS_IMPORT} jours par import`
  return null
}

export const MOTIF_REMBOURSEMENT_MIN = 5
export const MOTIF_REMBOURSEMENT_MAX = 500

export function validerMotifRemboursement(motif: string): string | null {
  const texte = motif.trim()
  if (texte.length < MOTIF_REMBOURSEMENT_MIN) return `Motif obligatoire (${MOTIF_REMBOURSEMENT_MIN} caractères minimum)`
  if (texte.length > MOTIF_REMBOURSEMENT_MAX) return `${MOTIF_REMBOURSEMENT_MAX} caractères maximum`
  return null
}

/** Statut de paiement d'un stand (null = ancienne demande non payée). */
export function paiementStand(statut: string | null | undefined): Libelle {
  if (statut === "paye") return { label: "Payé", tone: "success" }
  // Guide des écrans métier § 9.1 : « À rembourser » en rouge (action attendue), « Non payé » neutre
  if (statut === "a_rembourser") return { label: "À rembourser", tone: "danger" }
  if (statut === "rembourse") return { label: "Remboursé", tone: "neutral" }
  return { label: "Non payé", tone: "neutral" }
}

/** Une demande de stand est payée (y compris refusée après paiement, en attente de remboursement). */
export const standPaye = (statut: string | null | undefined) => statut === "paye" || statut === "a_rembourser"

/** Décision du 2026-12-14 : seule une demande payée peut être validée (une demande déjà validée peut changer de
 * numéro de stand). L'API applique la règle quand le paiement en ligne est actif. */
export const standValidable = (statut: string, statutPaiement: string | null | undefined) =>
  statut === "validee" || standPaye(statutPaiement)

/** Lien de paiement à renvoyer : demande non refusée et non payée. */
export const lienPaiementPossible = (statut: string, statutPaiement: string | null | undefined) =>
  statut !== "refusee" && !standPaye(statutPaiement)

/** Messages lisibles du statut renvoyé par GET /paiements/wave/statut (formulaire d'ajout d'un séminariste). */
export function messageStatutWave(statut: string | null | undefined, message?: string | null): string {
  if (message) return message
  switch (statut) {
    case "paye":
      return "Paiement confirmé par Wave."
    case "echec":
      return "Le paiement n'a pas abouti. Vous pouvez relancer le paiement."
    case "expire":
      return "La session de paiement a expiré. Relancez le paiement."
    case "aucun":
      return "Aucun paiement lancé pour cette inscription."
    default:
      return "En attente de la confirmation de Wave…"
  }
}
