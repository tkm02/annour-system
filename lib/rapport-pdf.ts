// Export PDF d'un rapport financier, à partir du détail renvoyé par GET /finances/rapports/{numero} : gabarit commun
// des documents (logo, en-tête et pied répétés, « Page p / n »).
import type { RapportDetail, TransactionResponse } from "./api"
import { chargerGabarit, creerDocument, type Colonne, type RessourcesGabarit } from "./documents/gabarit"
import { TYPES_RAPPORT } from "./finance-forms"
import { formatDate, formatMontantPdf } from "./format"

export const MENTION_RAPPORT = "Document interne de la commission Finances."

const COLONNES: readonly Colonne[] = [
  { titre: "Date", largeur: 23 },
  { titre: "Catégorie", largeur: 48 },
  { titre: "Libellé", largeur: 78 },
  { titre: "Montant", largeur: 33, aDroite: true },
]

export function rapportPDF({ rapport, transactions_entrees, transactions_sorties }: RapportDetail, ressources: RessourcesGabarit, genereLe?: Date) {
  const d = creerDocument({
    titre: "Rapport financier",
    sousTitre: rapport.titre,
    edition: `${rapport.numero} · du ${formatDate(rapport.periode_debut)} au ${formatDate(rapport.periode_fin)}`,
    mention: MENTION_RAPPORT,
    genereLe,
  }, ressources)

  d.section("Synthèse")
  d.champs([
    ["Total des entrées", formatMontantPdf(rapport.total_entrees)],
    ["Total des sorties", formatMontantPdf(rapport.total_sorties)],
    ["Solde de la période", formatMontantPdf(rapport.solde)],
    ["Nombre d'opérations", String(rapport.nb_transactions)],
    ["Type de rapport", TYPES_RAPPORT.find((t) => t.value === rapport.type_rapport)?.label ?? rapport.type_rapport],
    ["Rapport créé", `le ${formatDate(rapport.generated_at, true)} par ${rapport.generated_by}`],
  ])
  if (rapport.commentaires?.trim()) d.texte("Commentaires", rapport.commentaires)

  const operations = (titre: string, vide: string, lignes: readonly TransactionResponse[]) => {
    d.section(`${titre} (${lignes.length})`)
    if (lignes.length === 0) return d.texte("Opérations", vide)
    d.tableau(COLONNES, lignes.map((t) => [formatDate(t.date_transaction), t.categorie, t.libelle, formatMontantPdf(t.montant)]), 3)
  }
  operations("Entrées", "Aucune entrée sur la période.", transactions_entrees)
  operations("Sorties", "Aucune sortie sur la période.", transactions_sorties)
  return d.terminer()
}

export async function exportRapportPdf(detail: RapportDetail): Promise<void> {
  rapportPDF(detail, await chargerGabarit()).save(`Rapport-${detail.rapport.numero}.pdf`)
}
