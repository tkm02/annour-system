# Design system — An-Nour Frontend (back-office)

> Formalisé à partir des styles **réellement utilisés** (2026-11-19). Palette commune proposée pour les 3 interfaces :
> dépôt Backend, `docs/DESIGN_SYSTEM.md` (tokens `--an-*`). **Aucun style n'a été modifié** : la mise en conformité
> se fera par tâches dédiées, après validation de la palette (ADR).

## 1. Tokens actuels (`app/globals.css`, ADR 0002, thème shadcn + Tailwind 4)
Valeurs relevées dans `app/globals.css` le 2026-11-28 (vague 2, F-31) ; contrastes WCAG calculés à partir de ces
valeurs (formule de la section « Ratio de contraste » des agents).
| Token | Valeur | Usage | Contraste mesuré |
|---|---|---|---|
| `--primary` / `--secondary` / `--ring` | `--an-blue-700` #004576 (survol `--primary-hover` #003a63) | boutons, liens, focus | blanc sur primaire 9,94:1 ; primaire sur #f9fafb 9,51:1 |
| Anneau de focus | `ring-ring/70` (primitives `components/ui/`) | focus clavier | 4,42:1 sur blanc, 4,34:1 sur #f9fafb, 4,20:1 sur `--muted` |
| Focus en erreur / bouton destructif | `ring-destructive/70` | focus clavier | 3,84:1 sur blanc, 3,74:1 sur #f9fafb |
| `--accent` / `--accent-foreground` | #eef5fa / #004576 | survol, élément actif | — |
| `--brand` / `--brand-foreground` | `--an-green-500` #aacd06 / #004576 | décor, indicateurs (jamais de texte blanc) | bleu sur vert 5,42:1 ; vert sur blanc 1,83:1 (décor seulement) |
| `--brand-strong` / `--brand-soft` | #4d5e00 / #f4f9dc | texte vert, badge doux | 7,20:1 sur blanc ; 6,66:1 sur `--brand-soft` |
| `--destructive` (+ `-soft`, `-strong`) | #b91c1c (#fee2e2, #991b1b) | erreurs, actions destructives | 6,47:1 sur blanc ; 5,30:1 sur `-soft` ; blanc sur rouge 6,47:1 |
| `--success`, `--warning`, `--info` (+ `-soft`, `-strong`) | #15803d, #b45309, #0369a1 | états | blanc sur `--success` 5,02:1 |
| `--foreground` / `--muted-foreground` / `--subtle-foreground` | #1f2937 / #4b5563 / #6b7280 | texte, texte secondaire, méta | `--muted-foreground` sur `--muted` 6,87:1 |
| `--background` / `--card` / `--muted` / `--border` / `--input` | #f9fafb / #ffffff / #f3f4f6 / #e5e7eb / #8a919c | fonds, bordures | bordure de champ `--input` 3,18:1 sur blanc |
| `--chart-1` à `--chart-6` | #004576, #6b8e00, #b45309, #0f766e, #7c3aed, #64748b | graphiques (ordre fixe) | tous ≥ 3:1 sur blanc |
| `--radius` | `0.5rem` | rayons | — |
**Mode sombre** (ADR 0003) : `.dark` redéfinit chaque rôle (fond bleu nuit, primaire `#6cb4e8` porté par un texte
sombre, états clairs sur fonds doux sombres ; valeurs et contrastes dans l'ADR). Thème du système par défaut, choix
Clair / Sombre / Système dans l'en-tête (`components/layout/theme-toggle.tsx`). Tout nouvel écran utilise les jetons :
une couleur en dur resterait claire en mode sombre ; un nouveau rôle de `:root` doit avoir sa valeur dans `.dark`
(contrôlé par `tests/theme.test.mjs`). Les aperçus d'impression restent blancs (papier). Polices : **Plus Jakarta Sans**
(texte, `--font-jakarta`) et **Geist Mono**.

→ L'interface utilise **majoritairement les tokens** ; les couleurs en dur restantes sont listées ci-dessous.

## 2. Couleurs écrites en dur (hors tokens)
| Couleur | Occurrences | Où | Token cible proposé |
|---|---|---|---|
| `#A6C33C` | 75 | `app/badges/page.tsx`, `app/certificats/page.tsx` | `--an-green-500` |
| `#AC3`, `#9B2`, `#95B035` | 7, 4, 4 | `app/badges/page.tsx`, `app/certificats/page.tsx` | `--an-green-500` (quasi-doublons) |
| `#AACD06` | 5 | `app/globals.css`, `components/common/bar-chart.tsx` | `--an-green-500` (à arbitrer) |
| `#008080`, `#006666` | 23, 1 | `app/bulletins/page.tsx` | `--an-teal-700` |
| `#143264` | 12 | `app/certificats/page.tsx` | `--an-blue-900` |
| `#004576` | 4 | `app/globals.css` (commentaires) | `--an-blue-900` (à arbitrer) |
| `#0F766E` | 1 | `lib/pdf-generator.ts` | `--an-teal-700` |
| `#FF4D4D` | 2 | `app/globals.css` | `--an-error` |
Les couleurs en dur se concentrent dans les **gabarits imprimables** (badges, certificats, bulletins, PDF) ; ils
peuvent garder des constantes de couleur dédiées, mais issues de la même palette.

Classes Tailwind de palette brute (hors tokens) : **aucune** dans les écrans refondus (vérifié le 2026-12-02 sur les
étapes 0 à 14) ; il en reste dans les gabarits imprimables gelés (`app/badges`, `app/certificats`, D14).

## 3. Problème d'accessibilité identifié
**Résolu** par la refonte (ADR 0002) : le primaire est désormais le bleu #004576 (texte blanc à 9,94:1) et le vert de
marque ne porte plus de texte (F-02). Les statuts (paiement, comptes) passent par `StatusBadge` (texte foncé sur fond teinté) ; restent seulement les
écrans imprimables Badges et Certificats (F-26, gabarits gelés).

## 4. Typographie et formes (constaté)
Tailles les plus utilisées : `text-sm` ×239, `text-xs` ×95, `text-lg` ×37, `text-2xl` ×37 ; graisses `font-bold`
×136, `font-medium` ×119, `font-semibold` ×78. Rayons : `rounded`/`rounded-md`/`rounded-lg` mélangés.
Cible : titres `text-2xl font-semibold`, sous-titres `text-lg font-medium`, texte `text-sm`, rayon par défaut
`rounded-md` (= `--radius`).

## 5. Composants de référence
Boutons, champs, dialogues, tableaux, badges, onglets : `components/ui/*` (shadcn). États :
`components/common/states.tsx`. Confirmation : `components/common/confirm-dialog.tsx`. Pagination :
`components/common/pager.tsx`. Graphiques : `components/common/bar-chart.tsx`, `recharts`.
Photo d'une personne : `components/common/person-photo.tsx` (photo 4:5, sinon avatar gris selon le sexe — homme,
femme voilée en jilbab, `public/avatars` — ou silhouette neutre si le sexe est inconnu, aussi quand la photo ne se
charge pas ; `tone="print"` pour les aperçus papier). Les avatars bleus sont réservés au site public.
Photo par défaut seule : `components/common/id-photo-placeholder.tsx`. Avatars, géométrie de la silhouette neutre,
lecture du sexe et couleurs d'impression communs avec les PDF (badges, bulletin) : `lib/silhouettes.ts` — ne jamais
choisir un avatar ni dessiner une silhouette à part.

**Dialogues de santé** (2026-12-15) : `components/health/dossier-sante.tsx` — en-tête fixe avec le logo An-Nour, mention
« Confidentiel — accès tracé », bandeau d'alerte allergies / antécédents, parent à prévenir (numéro cliquable), « Non
renseigné » pour un champ vide. Toute vue d'un dossier médical passe par lui.
**Montants** : `lib/format.ts` (`formatMontant` → « 6 000 FCFA », espaces insécables ; `formatMontantPdf` pour jsPDF).
`StatCard` réduit seul la taille d'un montant ; ne pas écrire « F » ni « F CFA ».
**Graphiques** : barres horizontales de `bar-chart.tsx` (libellé et valeur écrits, lisibles sans la couleur).
**Saisie** : `lib/saisie.ts` + `components/common/abandon-confirm.tsx` demandent confirmation avant de perdre un
formulaire modifié. Deux boutons de pied de dialogue qui se remplacent (« Modifier » / « Enregistrer ») portent une
`key` distincte, sinon le clic sur le premier envoie le formulaire du second (`tests/interface.test.mjs`).
**Titres d'onglet** : un `layout.tsx` par route avec `lib/titre-page.ts` ; écrans pleine page (introuvable, erreur,
accès refusé) : `components/layout/ecran-message.tsx`.
