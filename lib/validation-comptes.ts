// Validation des formulaires Connexion et Accès (F-47) : une erreur par champ, affichée sous le champ (Field error=)
// au lieu des bulles natives du navigateur (noValidate). Confort de saisie seulement : l'API reste seule juge (422).

export type ErreursChamps<K extends string> = Partial<Record<K, string>>

// Forme générale d'une adresse (l'API applique EmailStr) : un @, un domaine avec un point, sans espace
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function erreursConnexion(valeurs: { identifiant: string; motDePasse: string }): ErreursChamps<"identifiant" | "motDePasse"> {
  const erreurs: ErreursChamps<"identifiant" | "motDePasse"> = {}
  if (!valeurs.identifiant.trim()) erreurs.identifiant = "Saisissez votre nom d'utilisateur ou votre email."
  if (!valeurs.motDePasse) erreurs.motDePasse = "Saisissez votre mot de passe."
  return erreurs
}

export type ChampCompte = "email" | "username" | "password" | "nom" | "prenom"

/** Ordre d'affichage des champs du formulaire, pour placer le focus sur le premier en erreur. */
export const ORDRE_CHAMPS_COMPTE: ChampCompte[] = ["email", "username", "password", "nom", "prenom"]

export function erreursCompte(
  valeurs: { email: string; username: string; password: string; nom: string; prenom: string },
  options: { motDePasseObligatoire: boolean; motDePasseMin: number },
): ErreursChamps<ChampCompte> {
  const erreurs: ErreursChamps<ChampCompte> = {}
  const email = valeurs.email.trim()
  if (!email) erreurs.email = "L'email est obligatoire."
  else if (!EMAIL.test(email)) erreurs.email = "Adresse email invalide (ex. nom@exemple.com)."
  if (!valeurs.username.trim()) erreurs.username = "Le nom d'utilisateur est obligatoire."
  if (!valeurs.password && options.motDePasseObligatoire) erreurs.password = "Le mot de passe est obligatoire."
  else if (valeurs.password && valeurs.password.length < options.motDePasseMin) {
    erreurs.password = `Le mot de passe doit contenir au moins ${options.motDePasseMin} caractères.`
  }
  if (!valeurs.nom.trim()) erreurs.nom = "Le nom est obligatoire."
  if (!valeurs.prenom.trim()) erreurs.prenom = "Le prénom est obligatoire."
  return erreurs
}

/** Premier champ en erreur dans l'ordre donné (focus), ou null si le formulaire est valide. */
export function premierChampEnErreur<K extends string>(erreurs: ErreursChamps<K>, ordre: readonly K[]): K | null {
  return ordre.find((champ) => erreurs[champ]) ?? null
}
