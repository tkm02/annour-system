// Médicaments apportés et suivi des prises (API du 2026-12-21, décisions D1 à D9) : libellés, résumé de la posologie,
// grille jours × moments et documents PDF (fiche des prises du jour, fiche de restitution). Fonctions pures, sauf les
// exports qui chargent le gabarit et enregistrent le fichier.
import type { jsPDF } from "jspdf"

import type {
  EtatPrise, FicheMedicale, LigneTournee, MomentPrise, PriseMedicament, StatutTraitement, Tournee, TraitementApporte,
} from "./api"
import { MENTION_SANTE } from "./consultation-pdf"
import { chargerGabarit, creerDocument, type RessourcesGabarit } from "./documents/gabarit"
import { EDITION } from "./edition"
import { formatDate } from "./format"
import { TYPE_PATIENT_LABELS, champsIdentite, typePatient } from "./patient"
import { normalizeRole } from "./roles"
import { etatSante } from "./seminariste-sante"

// D2 : moments fixes, heure de Côte d'Ivoire (= UTC)
export const MOMENTS: ReadonlyArray<{ valeur: MomentPrise; libelle: string; heure: string }> = [
  { valeur: "matin", libelle: "Matin", heure: "07:00" },
  { valeur: "midi", libelle: "Midi", heure: "13:00" },
  { valeur: "soir", libelle: "Soir", heure: "19:00" },
  { valeur: "coucher", libelle: "Coucher", heure: "21:30" },
]

export const FORMES: Record<string, string> = {
  comprime: "Comprimé", gelule: "Gélule", sirop: "Sirop", gouttes: "Gouttes", pommade: "Pommade",
  inhalateur: "Inhalateur", injection: "Injection", autre: "Autre",
}

export type Ton = "neutral" | "info" | "warning" | "success" | "danger"

export const ETATS: Record<EtatPrise | "non_notee", { libelle: string; ton: Ton }> = {
  a_venir: { libelle: "À venir", ton: "neutral" },
  a_donner: { libelle: "À donner", ton: "warning" },
  manquee: { libelle: "Manquée", ton: "danger" },
  donnee: { libelle: "Donnée", ton: "success" },
  refusee: { libelle: "Refusée", ton: "warning" },
  non_donnee: { libelle: "Non donnée", ton: "danger" },
  non_notee: { libelle: "Non notée", ton: "neutral" },
}

export const STATUTS: Record<StatutTraitement, { libelle: string; ton: Ton }> = {
  actif: { libelle: "En cours", ton: "info" },
  arrete: { libelle: "Arrêté", ton: "neutral" },
  termine: { libelle: "Terminé", ton: "neutral" },
}

/** D4 : seule la commission Santé enregistre ; l'administration lit (l'API revérifie, 403 sinon). */
export const peutEcrireMedicaments = (role?: string | null) => normalizeRole(role) === "sante"

export const libelleMoment = (m: string) => MOMENTS.find((x) => x.valeur === m)?.libelle ?? m
export const libelleForme = (f: string) => FORMES[f] ?? f
export const nomComplet = (t: Pick<TraitementApporte, "nom" | "dosage">) => [t.nom, t.dosage].filter(Boolean).join(" ")

/** Heure d'une prise, heure de Côte d'Ivoire (UTC) : « 19:04 ». */
export const heureCourte = (iso: string | null | undefined) => {
  const date = iso ? new Date(iso) : null
  return date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(11, 16) : ""
}

const listeFrancaise = (mots: string[]) =>
  mots.length < 2 ? mots.join("") : `${mots.slice(0, -1).join(", ")} et ${mots[mots.length - 1]}`

type Posologie = Pick<TraitementApporte, "dose" | "moments" | "si_besoin" | "condition" | "max_par_jour"
  | "intervalle_min_heures" | "consignes">

/** « 1 comprimé · matin et soir · pendant le repas » ; « 2 bouffées · si besoin : essoufflement · 4 par jour au plus ». */
export function resumePosologie(t: Posologie): string {
  const quand = t.si_besoin
    ? [`si besoin${t.condition ? ` : ${t.condition}` : ""}`, t.max_par_jour ? `${t.max_par_jour} par jour au plus` : "",
      t.intervalle_min_heures ? `${t.intervalle_min_heures} h d'écart` : ""]
    : [listeFrancaise(t.moments.map((m) => libelleMoment(m).toLowerCase()))]
  return [t.dose, ...quand, t.consignes ?? ""].filter(Boolean).join(" · ")
}

/** « du 26/12/2026 au 31/12/2026 » ou « depuis le 26/12/2026 ». */
export const periode = (t: Pick<TraitementApporte, "date_debut" | "date_fin">) =>
  t.date_fin ? `du ${formatDate(t.date_debut)} au ${formatDate(t.date_fin)}` : `depuis le ${formatDate(t.date_debut)}`

const jourSuivant = (jour: string) => {
  const d = new Date(`${jour}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

export interface CaseGrille {
  moment: MomentPrise
  etat: EtatPrise | "non_notee"
  prise: PriseMedicament | null
}

/**
 * Grille d'un traitement à heures fixes : une ligne par jour, du début à la fin (ou à `aujourdhui`, sans dépasser la
 * fin), une case par moment prévu. Aujourd'hui : état calculé par l'API ; avant : la prise notée, sinon « Non notée ».
 * Les prises annulées sont ignorées (elles restent dans l'historique).
 */
export function grilleTraitement(t: TraitementApporte, aujourdhui: string): { jour: string; cases: CaseGrille[] }[] {
  if (t.si_besoin) return []
  const prises = (t.prises ?? []).filter((p) => !p.annulee)
  const fin = t.date_fin && t.date_fin < aujourdhui ? t.date_fin : aujourdhui
  const lignes: { jour: string; cases: CaseGrille[] }[] = []
  for (let jour = t.date_debut; jour <= fin && lignes.length < 62; jour = jourSuivant(jour)) {
    lignes.push({
      jour,
      cases: t.moments.map((moment) => {
        const prise = prises.find((p) => p.jour === jour && p.moment === moment) ?? null
        if (prise) return { moment, etat: prise.statut, prise }
        if (jour === aujourdhui) {
          const etat = t.aujourdhui.find((e) => e.moment === moment)?.etat
          return { moment, etat: etat ?? "non_notee", prise: null }
        }
        return { moment, etat: "non_notee", prise: null }
      }),
    })
  }
  return lignes.reverse()   // plus récent en premier
}

// ---------------------------------------------------------------------------
// Fiche des prises du jour (secours papier si le réseau tombe)
// ---------------------------------------------------------------------------

export interface LigneFicheDuJour {
  groupe: string
  patient: string
  allergies: string
  medicament: string
  cases: Record<MomentPrise, string>
}

const texteAllergies = (valeur: string | null) =>
  ({ alerte: valeur ?? "", neant: "Aucune", inconnu: "À demander" })[etatSante(valeur)]

/** Une ligne par médicament (moments en colonnes) : case vide à cocher, état si la prise est déjà notée, « — » sinon. */
export function lignesFicheDuJour(tournee: Tournee): LigneFicheDuJour[] {
  const parTraitement = new Map<string, LigneTournee[]>()
  for (const ligne of tournee.data) parTraitement.set(ligne.traitement_id, [...(parTraitement.get(ligne.traitement_id) ?? []), ligne])
  return [...parTraitement.values()].map((lignes) => {
    const l = lignes[0]
    const cases = Object.fromEntries(MOMENTS.map(({ valeur }) => {
      const pour = lignes.find((x) => x.moment === valeur)
      const texte = !pour ? "—" : pour.prise ? `${ETATS[pour.prise.statut].libelle} ${heureCourte(pour.prise.administree_le)}` : "[   ]"
      return [valeur, texte]
    })) as Record<MomentPrise, string>
    return {
      groupe: l.patient.groupe,
      patient: `${l.patient.nom_prenoms ?? ""}\n${l.patient.identifiant}`,
      allergies: texteAllergies(l.patient.allergies),
      medicament: [[l.nom, l.dosage].filter(Boolean).join(" "), l.dose, l.consignes].filter(Boolean).join(" · "),
      cases,
    }
  }).sort((a, b) => a.groupe.localeCompare(b.groupe, "fr") || a.patient.localeCompare(b.patient, "fr"))
}

// En-têtes courts : le gabarit les écrit sur une seule ligne (17 mm par moment, total 182 mm)
export const COLONNES_FICHE_DU_JOUR = [
  { titre: "Patient", largeur: 38 }, { titre: "Allergies", largeur: 24 }, { titre: "Médicament et dose", largeur: 52 },
  ...MOMENTS.map((m) => ({ titre: m.libelle, largeur: 17 })),
] as const

export function ficheDuJourPDF(tournee: Tournee, ressources: RessourcesGabarit, genereLe = new Date()): jsPDF {
  const d = creerDocument({
    titre: "Fiche des prises du jour",
    sousTitre: `Médicaments gardés par l'infirmerie · ${formatDate(tournee.jour)}`,
    edition: `Séminaire An-Nour ${EDITION.version} · ${EDITION.dates}`,
    mention: MENTION_SANTE,
    genereLe,
  }, ressources)
  const lignes = lignesFicheDuJour(tournee)
  d.texte("Consigne", "Cochez chaque prise donnée et notez l'heure ; « R » si refusée, « N » si non donnée avec le motif. "
    + "Saisissez ensuite chaque prise dans la PWA (saisie différée, heure réelle). Heures : "
    + `${MOMENTS.map((m) => `${m.libelle.toLowerCase()} ${m.heure.replace(":", " h ").replace(" h 00", " h")}`).join(", ")}.`)
  if (lignes.length === 0) {
    d.texte("Prises", "Aucune prise prévue ce jour.")
    return d.terminer()
  }
  d.tableau(
    COLONNES_FICHE_DU_JOUR,
    lignes.map((l) => [`${l.patient}\n${l.groupe}`, l.allergies, l.medicament, ...MOMENTS.map((m) => l.cases[m.valeur])]),
    3,
  )
  return d.terminer()
}

export async function exportFicheDuJourPdf(tournee: Tournee): Promise<void> {
  ficheDuJourPDF(tournee, await chargerGabarit()).save(`Prises-du-${tournee.jour}.pdf`)
}

// ---------------------------------------------------------------------------
// Fiche de restitution (D8), remise au départ
// ---------------------------------------------------------------------------

export function restitutionPDF(fiche: FicheMedicale, traitements: TraitementApporte[], ressources: RessourcesGabarit,
  genereLe = new Date()): jsPDF {
  const p = fiche.patient
  const d = creerDocument({
    titre: "Médicaments apportés : fiche de restitution",
    sousTitre: `${p.nom_prenoms} · ${p.matricule}`,
    edition: `Séminaire An-Nour ${EDITION.version} · ${EDITION.dates}`,
    mention: MENTION_SANTE,
    genereLe,
  }, ressources)
  d.section(TYPE_PATIENT_LABELS[typePatient(p.type)])
  d.champs(champsIdentite(fiche))
  d.section(`Médicaments (${traitements.length})`)
  if (traitements.length === 0) d.texte("Médicaments", "Aucun médicament enregistré.")
  else {
    d.tableau(
      [{ titre: "Médicament", largeur: 44 }, { titre: "Posologie et période", largeur: 58 }, { titre: "Remis", largeur: 26 },
        { titre: "Restitution", largeur: 54 }],
      traitements.map((t) => [
        `${nomComplet(t)}\n${libelleForme(t.forme)}`,
        `${resumePosologie(t)}\n${periode(t)}`,
        t.quantite_remise ?? "—",
        t.restitue_le ? `${formatDate(t.restitue_le)} à ${t.restitue_a ?? "—"}${t.quantite_restante ? ` · reste : ${t.quantite_restante}` : ""}`
          : "Non restitué",
      ]),
      3,
    )
  }
  d.avance(6)
  d.champs([["Remis par (commission Santé)", " "], ["Reçu par (nom et signature)", " "]])
  return d.terminer()
}

export async function exportRestitutionPdf(fiche: FicheMedicale, traitements: TraitementApporte[]): Promise<void> {
  restitutionPDF(fiche, traitements, await chargerGabarit()).save(`Medicaments-restitution-${fiche.patient.matricule}.pdf`)
}
