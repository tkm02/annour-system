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
×136, `font-medium` ×119, `font-semibold` ×78. Rayons : `rounded`/`rounded-md`/`rounded-lg` mélangés (avant la refonte épurée : voir § 6).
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

## 6. Coque épurée (refonte du 2026-12-17, itération 2)
Source : `docs/Guide implementation refonte An-Nour.md` du dossier de travail (décisions finales). Règles appliquées :
- **Aucun trait de structure.** Seul trait toléré : le séparateur de 1 × 24 px (`bg-separator`) de la barre du haut.
- **Barre du haut pleine largeur** (72 px, fixe, sur le fond `--shell`) : marque (pastille ronde blanche de l'emblème
  `public/annour-embleme.png`, « An-Nour », mention `EDITION.mentionBackoffice`) de la largeur du menu, recherche en
  pilule blanche alignée sur les cartes (Ctrl K, navigation seulement), édition en pilule blanche à point vert,
  séparateur, thème (Clair / Sombre / Système), compte. Ombre douce seulement quand le contenu passe dessous.
  Sous 768 px : deux lignes, recherche en pleine largeur, thème dans le menu du compte.
- **Défilement de la page** conservé (décision du 2026-12-17) : barre du haut et menu fixes, pas de colonne interne.
- **Menu latéral** sans logo : entrées de 42 px, coins de 12 px ; entrée active `bg-nav-active` +
  `text-nav-active-foreground`, gras, icône légèrement remplie, point vert de 8 px, sans ombre. « Réduire le menu » :
  chevron, 12,5 px.
- **Plus de surface blanche** : fil d'Ariane (`components/layout/fil-ariane.tsx`) et titre (`PageHeader`, 36 px en
  800, `text-heading`) sur le fond ; chaque bloc est une carte blanche (`rounded-[18px]`, `shadow-soft`, sans
  bordure). Ne plus écrire `rounded-lg border border-border bg-card`.
- **Texte sur `--shell`** : `text-muted-foreground` (6,85:1). `text-subtle-foreground` n'y fait que 4,38:1 : interdit.
- **Indicateurs** (`StatCard`, tuile compacte depuis le 2026-12-18) : rond d'icône de 28 px et libellé de 13 px sur une
  ligne (2 au plus en téléphone, libellé court : « Inscrits »), valeur de 28 px en 800 avec le complément à côté (dessous
  s'il manque de place), coins de 14 px. `StatGrid` choisit les colonnes selon le nombre de tuiles et la largeur du
  **contenu** (requête de conteneur, pas l'écran) : 2 dès 340 px ; 4 tuiles → 4 dès 880 px ; 6 → 3 dès 600 px puis 6 dès
  1440 px ; 7 → 4 puis 7 dès 1560 px. `StatGridSkeleton` suit la même grille (passer `count`). `href` rend toute la tuile cliquable
  (chevron). Les cartes du tableau de bord ouvrent `/seminaristes` filtré (`?genre=M|F`, `?dortoir=…`, `?q=…`,
  lus par `filtresDepuisAdresse`). L'évolution par rapport à l'édition précédente attend l'API.
- **Boutons** : coins de 12 px. `outline` n'a plus de bordure : blanc avec ombre sur le fond, tonal dans une carte
  (`Card`) ou un dialogue, tonal en sombre. Variantes explicites `white` et `tonal`. Actions de `PageHeader` à 40 px ;
  tableaux et formulaires gardent 36 px. Focus : anneau `--focus` (60 % d'opacité, >= 3:1).
- **Tableaux** : filets de la couleur du fond (`border-shell`) ; en-tête teinté depuis les écrans métier (§ 7).
- **Barres de défilement** : invisibles au repos dans tout le système, 6 px, curseur `--scrollbar-thumb` pendant le
  défilement et 0,9 s après (`components/layout/defilement-discret.tsx`, `lib/defilement.ts`), au focus clavier, et
  toujours visibles si les animations sont réduites.
- **Menus flottants, listes, dialogues** : `rounded-xl`/`rounded-2xl`, sans bordure, `shadow-float` ; séparateurs =
  espace. En sombre, `--popover` est un cran au-dessus des cartes. Lien « Tout voir » en couleur d'accent.
- Non retenus pour l'instant : cloche de notifications (aucun système côté API), « Mon profil » (pas de page).

## 7. Écrans métier (2026-12-17)
Source : `docs/Guide implementation ecrans metier An-Nour.md` du dossier de travail, décisions D1 à D9.
- **Jetons ajoutés** : `--tint`, `--tint-2` (fonds des champs et des en-têtes), `--overlay` (fond des fenêtres),
  `--bar-out` (barres des sorties), redéfinis en sombre.
- **Nombres** : `formatNombre`, `formatMontant`, `formatMontantSigne`, `formatPourcentage`, `pluriel` (`lib/format.ts`)
  et `Money` (`components/common/money.tsx`) ; espace insécable U+00A0 (Plus Jakarta Sans n'affiche pas U+202F),
  vrai signe moins (−), unité « FCFA » en petit.
- **Champs** : remplis (`bg-tint`, sans contour, 40 px pour rester alignés sur les boutons ; le guide en demande 44),
  blanc avec anneau de focus, fond rouge pâle et filet intérieur en erreur. `Field` : `optional`, `usedOn`, `span`,
  aide et erreur reliées ; `FormGrid` (2 colonnes dès 640 px). `Segmented`, `PeriodeField`, `DateMaintenant`.
- **Listes** : `DataTable` avec `filterBar` (`FilterBar` et onglets `StatusTabs` posés sur le fond de page, **au-dessus**
  de la carte du tableau, comme sur Formateurs ; décision du 2026-12-21, remplace la barre dans la carte), `toolbar`
  (titre ou synthèse dans la carte), `FilterBar surface="carte"` seulement dans une fenêtre,
  `footer` (pagination serveur), tri et page contrôlés ; `FilterSelect` (pilule bleue quand le filtre est actif) ;
  `useFiltresUrl` (`hooks/`) garde onglet, filtres, tri et page dans l'adresse, jamais la recherche. Cellules : `Cell2`,
  `RefCode`, `Tag`, `RowMenu` (actions destructives séparées). Barre de sélection collée en bas.
- **Tuiles et synthèses** : `StatCard` (le mode `compact` est retiré : toutes les tuiles sont compactes), `SummaryCard`, `RatioBar` (`components/common/stat-card.tsx`).
- **Messages** : `Note` (info, avertissement, succès) ; une seule icône, à gauche, jamais dans la phrase.
- **Fenêtres** : `FormDialog` (formulaire, Entrée pour enregistrer, confirmation d'abandon) ; Dialog Radix conservé
  (D2), feuille montante sous 640 px.
- **Risque connu** : les champs sans contour s'appuient sur le contraste du fond teinté (WCAG 1.4.11 à contrôler en
  recette, surtout en sombre).
