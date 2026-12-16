// Saisie en cours d'un formulaire (valeurs simples, comparées champ par champ).

/** Saisie différente de la valeur de départ (confirmation avant fermeture). */
export function saisieModifiee<T extends object>(initial: T, courant: T): boolean {
  return (Object.keys(initial) as Array<keyof T>).some((champ) => initial[champ] !== courant[champ])
}
