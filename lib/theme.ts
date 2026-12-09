// Thème de l'interface (ADR 0003) : clair, sombre ou celui du système (par défaut).
// Le choix est gardé par next-themes dans le stockage local du navigateur ; aucune donnée personnelle.

export type ThemeChoice = "light" | "dark" | "system"

export const THEME_DEFAULT: ThemeChoice = "system"

/** Clé du stockage local (préférence d'affichage uniquement, jamais liée au compte). */
export const THEME_STORAGE_KEY = "annour-theme"

export const THEME_OPTIONS: ReadonlyArray<{ value: ThemeChoice; label: string }> = [
  { value: "light", label: "Clair" },
  { value: "dark", label: "Sombre" },
  { value: "system", label: "Système" },
]

/** Valeur lue (stockage local, next-themes) ramenée à un choix connu ; tout autre contenu → système. */
export function themeChoice(value: unknown): ThemeChoice {
  return THEME_OPTIONS.some((o) => o.value === value) ? (value as ThemeChoice) : THEME_DEFAULT
}
