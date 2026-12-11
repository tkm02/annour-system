// Profils des badges et diplômes (maquette v5). Plan : § 3.1. Couleurs de la marque (logo, décision D3, 2026-12-09) :
// accent séminariste = vert An-Nour #AACD06 ; CO = bleu An-Nour #004576 (foncé #003A63) ; autres profils inchangés.
// Mêmes valeurs dans le générateur des fonds (docs/taf/…/implementation/moteur-fonds.js).

export type ProfilCode = "sem" | "pep" | "co" | "for" | "exp" | "vis"

export interface Profil {
  /** Couleur foncée (noms, textes forts) */
  c1: string
  /** Couleur principale du profil */
  c2: string
  /** Accent (pied de badge) */
  acc: string
  /** Libellé lisible */
  nom: string
  /** Mot du profil en pied de badge (dans le fond) */
  label: string
}

export const PROFILS: Record<ProfilCode, Profil> = {
  sem: { c1: "#1F5130", c2: "#2E7D45", acc: "#AACD06", nom: "Séminariste", label: "SÉMINARISTE" },
  pep: { c1: "#4C1D95", c2: "#6D28D9", acc: "#A78BFA", nom: "Pépinière", label: "PÉPINIÈRE" },
  co: { c1: "#003A63", c2: "#004576", acc: "#3B82F6", nom: "Comité d'organisation", label: "COMITÉ" },
  for: { c1: "#4A1120", c2: "#6B1D2E", acc: "#C9A227", nom: "Formateur", label: "FORMATEUR" },
  exp: { c1: "#0B4F5C", c2: "#0E7490", acc: "#22D3EE", nom: "Exposant", label: "EXPOSANT" },
  vis: { c1: "#9A3412", c2: "#C2410C", acc: "#F59E0B", nom: "Visiteur", label: "VISITEUR" },
}

/** Profils qui ont un diplôme ou un certificat (le visiteur n'en a pas). */
export type ProfilDiplome = Exclude<ProfilCode, "vis">
