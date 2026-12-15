// Expiration des inscriptions impayées après 5 jours (Backend : docs/features/expiration-inscriptions.md).
// Textes et calculs d'affichage ; les règles sont appliquées par l'API. Testé par tests/expiration-inscriptions.test.mjs.
import type { ExpirationsInscriptions } from "./api"

export const STATUT_EXPIREE = "expiree"
export const DELAI_PAIEMENT_JOURS = 5

const HEURE = 3_600_000

/** Une inscription expirée n'a plus de place : pas de badge, de certificat, de note ni de bulletin. */
export const sansExpirees = <T extends { payment_status?: string | null }>(lignes: T[]): T[] =>
  lignes.filter((ligne) => ligne.payment_status !== STATUT_EXPIREE)

/** « Expire dans 2 j », « Expire dans 5 h », « Délai dépassé » ; null si l'inscription n'expire pas. */
export function echeancePaiement(limite: string | null | undefined, maintenant: Date = new Date()): { texte: string; urgent: boolean } | null {
  const reste = limite ? new Date(limite).getTime() - maintenant.getTime() : Number.NaN
  if (Number.isNaN(reste)) return null
  if (reste <= 0) return { texte: "Délai dépassé", urgent: true }
  const heures = Math.ceil(reste / HEURE)
  return { texte: heures < 48 ? `Expire dans ${heures} h` : `Expire dans ${Math.floor(heures / 24)} j`, urgent: heures <= 48 }
}

const inscriptions = (n: number) => `${n} inscription${n > 1 ? "s" : ""} impayée${n > 1 ? "s" : ""}`

export interface ListeExpiration {
  cle: "sans_place" | "bientot" | "echues"
  titre: string
  aide: string
  total: number
  lignes: ExpirationsInscriptions["echues"]
}

/** Listes à afficher, les plus urgentes d'abord ; les listes vides sont omises. */
export function listesExpiration(suivi: ExpirationsInscriptions): ListeExpiration[] {
  const listes: ListeExpiration[] = [
    {
      cle: "sans_place", total: suivi.total_sans_place, lignes: suivi.sans_place,
      titre: `${suivi.total_sans_place} inscription${suivi.total_sans_place > 1 ? "s payées" : " payée"} sans place de dortoir`,
      aide: "Payées après expiration, dans un dortoir complet : l'administration choisit un autre dortoir (Séminaristes › Modifier), ou le super administrateur rembourse (Compte Wave).",
    },
    {
      cle: "bientot", total: suivi.total_bientot, lignes: suivi.bientot,
      titre: suivi.simulation ? `${inscriptions(suivi.total_bientot)} à moins de 48 h de l'échéance`
        : `${inscriptions(suivi.total_bientot)} ${suivi.total_bientot > 1 ? "expirent" : "expire"} dans moins de 48 h`,
      aide: "Validez les espèces déjà reçues, ou renvoyez un lien de paiement : il redonne 5 jours.",
    },
    {
      cle: "echues", total: suivi.total_echues, lignes: suivi.echues,
      titre: suivi.simulation ? `${inscriptions(suivi.total_echues)} depuis plus de ${suivi.delai_jours} jours`
        : `${inscriptions(suivi.total_echues)} au délai dépassé`,
      aide: suivi.simulation ? "Simulation : elles perdraient leur place si la règle s'appliquait à elles."
        : "Elles expirent au prochain passage (toutes les 15 minutes), sauf si un paiement Wave reste à vérifier.",
    },
  ]
  return listes.filter((liste) => liste.total > 0)
}
