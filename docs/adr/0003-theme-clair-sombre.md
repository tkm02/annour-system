# ADR 0003 — Thème clair et sombre du back-office

- **Statut** : accepté (2026-12-09, validation du plan par l'utilisateur ; remplace la mention « mode sombre hors
  périmètre » de l'ADR 0002)
- **Date** : 2026-12-09
- **Décideurs** : responsable du projet An-Nour
- **Dépôts concernés** : Frontend (back-office) uniquement

## Contexte
- Demande : thème clair et sombre au choix, qui suit par défaut le réglage du système.
- `next-themes` 0.4.6 était déjà une dépendance (utilisé seulement par le toaster) ; aucun fournisseur n'était branché.
- Le bloc `.dark` de `app/globals.css` reprenait les valeurs génériques de shadcn : vert en `--primary` (le vert de
  marque ne doit pas porter de texte) et une vingtaine de rôles absents (`success`, `warning`, `info`, `brand*`,
  `subtle-foreground`, `primary-hover`, `chart-6`…).
- Les écrans passent presque tous par les jetons : les couleurs en dur restantes sont dans les aperçus d'impression
  (badges et certificats « anciens », bulletins), qui représentent du papier.

## Options envisagées
| Option | Avantages | Inconvénients |
|---|---|---|
| A — Sélecteur dans l'en-tête, choix gardé dans le navigateur | visible, aucune modification de l'API | le choix ne suit pas le compte d'un appareil à l'autre |
| B — Choix dans le menu utilisateur | un bouton de moins | réglage peu visible ; absent des écrans hors session |
| C — Choix enregistré sur le compte (API) | suit l'utilisateur partout | modification de l'API et du schéma à 2 semaines du séminaire |

## Décision
Option **A** :
- `ThemeProvider` (`components/layout/theme-provider.tsx`) : `next-themes`, classe `.dark` sur `<html>`, thème du
  **système par défaut** et suivi en direct, clé de stockage local `annour-theme` (préférence d'affichage, aucune
  donnée personnelle), pas de flash au chargement (script de `next-themes` avant l'affichage).
- Sélecteur `components/layout/theme-toggle.tsx` (Clair / Sombre / Système) dans l'en-tête et sur les écrans hors
  session (`AuthShell`). Options et normalisation dans `lib/theme.ts`.
- Palette sombre dérivée de la marque : fond bleu nuit, primaire en **bleu de marque éclairci** porté par un texte
  sombre, vert de marque conservé (lisible sur fond sombre), états clairs sur fonds doux sombres.
- Logo (bleu foncé) posé sur une pastille blanche en mode sombre uniquement.
- Les aperçus d'impression restent blancs ; les PDF générés ne changent pas.

| Rôle | Valeur sombre |
|---|---|
| Fond / carte / atténué | `#0B1621` / `#122130` / `#1A2C3D` |
| Texte / secondaire / méta | `#E6EBF0` / `#AAB6C2` / `#8E9AA7` |
| Primaire (+ texte) / survol | `#6CB4E8` (`#0B1621`) / `#93C8EE` |
| Accent (+ texte) | `#173550` (`#CDE5F6`) |
| Marque / doux / fort | `#AACD06` / `#222C0A` / `#C5E36A` |
| Erreur / doux / fort | `#F87171` / `#3A1517` / `#FCA5A5` |
| Succès, alerte, info | `#4ADE80`, `#FBBF24`, `#38BDF8` (+ `-soft`, `-strong`) |
| Bordure / bordure de champ | `#26394B` / `#647789` |
| Graphiques 1 à 6 | `#6CB4E8`, `#AACD06`, `#F59E0B`, `#2DD4BF`, `#A78BFA`, `#94A3B8` |

## Contrastes calculés (formule WCAG 2.x)
| Couple | Ratio |
|---|---|
| Texte sur fond / sur carte | 15,21 / 13,61 |
| Texte secondaire sur carte / sur atténué | 7,92 / 6,92 |
| Méta sur carte / sur fond | 5,70 / 6,37 |
| Texte sombre sur primaire ; primaire sur carte / sur fond | 8,11 ; 7,26 / 8,11 |
| Texte d'accent sur accent ; primaire sur accent | 9,71 ; 5,62 |
| Badges : erreur / succès / alerte / info / marque (`-strong` sur `-soft`) | 8,51 / 10,47 / 10,24 / 8,91 / 10,17 |
| Couleurs d'état sur carte (erreur, succès, alerte, info) | 5,90 ; 9,37 ; 9,78 ; 7,62 |
| Texte blanc du bouton destructif (`bg-destructive/60` sur fond) | 5,94 |
| Bordure de champ sur carte | 3,53 |
| Anneau de focus (primaire à 70 %) sur carte | 4,28 |
| Anneau de focus en erreur (destructif à 70 %, mêmes classes qu'en clair) sur carte / sur fond | 3,50 / 3,76 |
| Graphiques sur carte (6) | 6,00 à 8,90 |

Mode clair : inchangé (jetons `:root` de l'ADR 0002).

## Conséquences
- Positives : confort de lecture en faible luminosité ; préférence du système respectée sans action.
- Dette acceptée : un écran futur qui écrirait une couleur en dur (`bg-white`, `text-gray-…`) resterait clair en mode
  sombre → utiliser les jetons (`docs/DESIGN_SYSTEM.md`). Les aperçus d'impression sont volontairement clairs.
- Impact sécurité et données : aucun ; seule la préférence `annour-theme` (`light`, `dark` ou `system`) est stockée.
- Retour arrière : retirer `ThemeProvider` de `app/layout.tsx` (le thème clair redevient le seul affiché) ; aucune
  donnée ni API concernée.

## Suivi
- Test `tests/theme.test.mjs` : chaque rôle de `:root` doit avoir sa valeur dans `.dark`.
- `docs/DESIGN_SYSTEM.md`, `CHANGELOG.md` mis à jour.
