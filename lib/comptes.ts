// Gestion des accès (TAF lot 3) : statut d'un compte, lien à (r)envoyer, libellés du journal des connexions.
// Aligné sur l'API : POST /admin/comptes/{id}/envoyer-lien envoie une activation si le compte n'a jamais été activé,
// une réinitialisation sinon, et refuse (409) un compte activé puis désactivé.

export type StatutCompte = "actif" | "en_attente" | "desactive"

interface CompteResume {
  is_active: boolean
  en_attente_activation?: boolean
}

export function statutCompte(user: CompteResume): StatutCompte {
  if (user.en_attente_activation) return "en_attente"
  return user.is_active ? "actif" : "desactive"
}

export const LIBELLES_STATUT: Record<StatutCompte, string> = {
  actif: "Activé",
  en_attente: "En attente d'activation",
  desactive: "Désactivé",
}

export interface ActionLien {
  usage: "activation" | "reset"
  libelle: string
  confirmation: string
}

/** Lien proposé pour un compte ; null pour un compte désactivé (le réactiver d'abord). */
export function actionLien(user: CompteResume): ActionLien | null {
  const statut = statutCompte(user)
  if (statut === "en_attente") {
    return { usage: "activation", libelle: "Renvoyer le lien d'activation",
      confirmation: "Un nouveau lien d'activation (valable 72 h) sera envoyé par email ; le lien précédent ne fonctionnera plus." }
  }
  if (statut === "actif") {
    return { usage: "reset", libelle: "Envoyer un lien de réinitialisation",
      confirmation: "Un lien pour choisir un nouveau mot de passe (valable 1 h) sera envoyé par email. Le mot de passe actuel reste valable tant que le lien n'est pas utilisé." }
  }
  return null
}

/** Le compte en attente s'active par son lien : la bascule activé / désactivé ne s'applique qu'aux comptes activés. */
export const basculePossible = (user: CompteResume) => statutCompte(user) !== "en_attente"

/** Réponse de `PATCH /admin/users/{id}` (bascule) */
export interface ReponseBascule {
  message?: string
  is_active?: boolean
}

/**
 * Compte après la bascule, d'après la réponse de l'API. B-55 : un compte jamais activé puis bloqué est débloqué par
 * la bascule ; il redevient « en attente d'activation » et ne devient pas actif.
 */
export function apresBascule<T extends CompteResume>(user: T, reponse: ReponseBascule | null | undefined): T {
  const actif = typeof reponse?.is_active === "boolean" ? reponse.is_active : !user.is_active
  const debloque = !user.is_active && !actif
  return { ...user, is_active: actif, en_attente_activation: debloque ? true : user.en_attente_activation }
}

interface Identite {
  id?: string | null
  username?: string | null
}

/** Le compte affiché est-il celui de la personne connectée ? (comparaison par id, sinon par nom d'utilisateur) */
export function estCompteCourant(compte: Identite, courant: Identite | null | undefined): boolean {
  if (!courant) return false
  if (courant.id && compte.id) return compte.id === courant.id
  return !!courant.username && compte.username === courant.username
}

export interface Bascule {
  possible: boolean
  /** Explication affichée (infobulle et texte pour les lecteurs d'écran) quand la bascule est impossible */
  raison: string | null
}

/**
 * Bascule activé / désactivé proposée sur une ligne (F-19, décision du 2026-11-28) : impossible pour un compte en
 * attente d'activation et pour son propre compte (l'API refuse aussi la désactivation de son propre compte, 409).
 */
export function peutBasculer(compte: CompteResume & Identite, courant: Identite | null | undefined): Bascule {
  if (!basculePossible(compte)) return { possible: false, raison: "Le compte s'active par le lien envoyé par email" }
  if (estCompteCourant(compte, courant)) return { possible: false, raison: "Vous ne pouvez pas désactiver votre propre compte" }
  return { possible: true, raison: null }
}

export const LIBELLES_EVENEMENTS: Record<string, string> = {
  login_ok: "Connexion réussie",
  login_echec: "Échec de connexion",
  login_bloque: "Connexion bloquée (trop d'échecs)",
  login_inactif: "Connexion refusée (compte désactivé)",
  activation: "Compte activé",
  reset_demande: "Demande de réinitialisation",
  reset_ok: "Mot de passe réinitialisé",
  lien_envoye: "Lien envoyé",
  lien_renvoye: "Lien renvoyé",
  email_echec: "Échec d'envoi de l'email",
  compte_genere: "Compte généré (recensement CO)",
  compte_cree: "Compte créé",
  role_modifie: "Rôle modifié",
  email_modifie: "Email modifié",
  mot_de_passe_admin: "Mot de passe défini par un super administrateur",
  compte_active: "Compte réactivé",
  compte_desactive: "Compte désactivé",
  compte_modifie: "Compte modifié",
  sessions_fermees: "Sessions fermées",
}

export type TonEvenement = "success" | "danger" | "warning" | "info" | "neutral"

export function tonEvenement(type: string): TonEvenement {
  if (type === "login_ok" || type === "activation" || type === "reset_ok" || type === "compte_active") return "success"
  if (type === "login_echec" || type === "login_bloque" || type === "email_echec") return "danger"
  // Changements de droits ou d'accès faits par un super administrateur : à repérer dans le journal
  if (["login_inactif", "role_modifie", "email_modifie", "mot_de_passe_admin", "compte_desactive"].includes(type)) {
    return "warning"
  }
  if (type === "lien_envoye" || type === "lien_renvoye" || type === "reset_demande") return "info"
  return "neutral"
}

export const libelleEvenement = (type: string) => LIBELLES_EVENEMENTS[type] ?? type

/**
 * Champ d'export CSV : une valeur commençant par = + - @ (ou tabulation / retour chariot) serait exécutée comme
 * formule par un tableur ; elle est préfixée d'une apostrophe (revue de sécurité du lot 3). Guillemets échappés.
 */
export function champCsv(valeur: string | null | undefined): string {
  let texte = valeur ?? ""
  if (/^[=+\-@\t\r]/.test(texte)) texte = `'${texte}`
  return /[",;\n\r]/.test(texte) ? `"${texte.replace(/"/g, '""')}"` : texte
}

interface CompteExporte extends CompteResume {
  username: string
  email: string
  nom?: string | null
  prenom?: string | null
  role: string
}

/**
 * Export CSV des comptes (F-22) : tous les comptes de la recherche en cours, champs quotés si besoin et formules
 * neutralisées (champCsv), BOM UTF-8 pour Excel. Le libellé du rôle est fourni par l'appelant (lib/roles).
 */
export function csvComptes(comptes: CompteExporte[], libelleRole: (role: string) => string): string {
  const lignes = [
    ["Nom d'utilisateur", "Email", "Nom", "Prénom", "Rôle", "Statut"],
    ...comptes.map((u) => [u.username, u.email, (u.nom || "").toUpperCase(), u.prenom || "", libelleRole(u.role),
      LIBELLES_STATUT[statutCompte(u)]]),
  ]
  return "\uFEFF" + lignes.map((l) => l.map((v) => champCsv(v)).join(",")).join("\n")
}

/** Navigateur résumé (le journal garde l'en-tête complet, l'écran n'en montre que l'essentiel). */
export function navigateurCourt(userAgent: string | null | undefined): string {
  if (!userAgent) return "—"
  const ua = userAgent
  const appareil = /Android|iPhone|iPad|Mobile/i.test(ua) ? "mobile" : "ordinateur"
  const nav = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome"
    : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Autre navigateur"
  return `${nav} (${appareil})`
}

/** Formulaires publics protégés par le verrou d'identité (B-33) */
export const LIBELLES_FORMULAIRES: Record<string, string> = {
  recensement_co: "Recensement CO",
  reinscription: "Réinscription",
}

export const libelleFormulaire = (formulaire: string) => LIBELLES_FORMULAIRES[formulaire] ?? formulaire
