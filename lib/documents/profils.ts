// Profils des badges et diplômes (charte de la maquette v5, couleurs inchangées). Plan : § 3.1.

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
  sem: { c1: "#1F5130", c2: "#2E7D45", acc: "#A6C33C", nom: "Séminariste", label: "SÉMINARISTE" },
  pep: { c1: "#4C1D95", c2: "#6D28D9", acc: "#A78BFA", nom: "Pépinière", label: "PÉPINIÈRE" },
  co: { c1: "#0E2450", c2: "#143264", acc: "#3B82F6", nom: "Comité d'organisation", label: "COMITÉ" },
  for: { c1: "#4A1120", c2: "#6B1D2E", acc: "#C9A227", nom: "Formateur", label: "FORMATEUR" },
  exp: { c1: "#0B4F5C", c2: "#0E7490", acc: "#22D3EE", nom: "Exposant", label: "EXPOSANT" },
  vis: { c1: "#9A3412", c2: "#C2410C", acc: "#F59E0B", nom: "Visiteur", label: "VISITEUR" },
}

/** Profils qui ont un diplôme ou un certificat (le visiteur n'en a pas). */
export type ProfilDiplome = Exclude<ProfilCode, "vis">
