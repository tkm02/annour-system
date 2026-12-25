# Badges et diplômes (lot 6)

Plan et décisions : `docs/taf/05_BADGES_DIPLOMES_PLAN.md` (dossier de travail). Design : maquette v5
(`docs/taf/Ressources_AnNour8_badges_diplomes/`).

## Écrans
| Page | Rôles | Profils | Source des données |
|---|---|---|---|
| `/badges` | super_admin, admin | Séminaristes, Pépinière, Comité, Formateurs, Exposants, Visiteurs (inscrits + vierges numérotés) | `GET /scientific/seminaristes` (édition courante), `GET /admin/co/participations?statut=validee`, `GET /scientific/formateurs`, `GET /admin/stands?statut=validee`, `GET /visiteurs` |
| `/certificats` (« Diplômes et certificats ») | super_admin, admin | Séminaristes, Pépinière, Comité, Formateurs, Exposants | mêmes sources |
| `/formateurs` | super_admin, admin, scientifique | ajout, **import CSV / Excel** (aperçu puis confirmation, modèle téléchargeable), modification (titre, module, email) | `/scientific/formateurs*` |
| `/stands` | super_admin, admin | réservations de stand : offre et prix, exposants, règlement accepté, validation (un numéro), refus (motif), correction de l'offre, badges supplémentaires (**super_admin**), export | `/admin/stands*` |

Chaque onglet : recherche, filtres (niveau, dortoir, commission, qualité), sélection, regroupement, **aperçu du PDF
réel** du premier élément sélectionné, téléchargement de la sélection ou d'une seule personne (bouton « PDF » de la
ligne). Les fiches incomplètes sont signalées (colonne « À compléter ») : rien n'est inventé. Une photo absente n'est
pas une donnée à compléter : le badge porte l'avatar gris selon le sexe (`public/avatars`, homme ou femme voilée ;
formateurs : homme). Sexe inconnu, ou avatar impossible à charger : silhouette neutre dessinée en gris
(`lib/silhouettes.ts`). Les avatars bleus sont réservés au site public.

## Registre des impressions (badges, 2026-12-23)
Contrat : `docs/features/impressions-badges.md` du dépôt Backend. Chaque onglet de `/badges` affiche la colonne
« Impression » (*Non imprimé*, *Imprimé* avec date et auteur, *Modifié depuis l'impression* quand l'empreinte des données
imprimées a changé) et le filtre « Impression », réglé sur **Non imprimés** par défaut : pour imprimer au fur et à
mesure, « Tout sélectionner » puis « Imprimer ». Le PDF n'est téléchargé qu'après l'enregistrement du lot par l'API
(sinon aucun PDF). Une sélection qui contient des badges déjà imprimés demande de les exclure (par défaut) ou de les
réimprimer avec un motif. « Marquer comme imprimés » enregistre sans PDF les badges sortis avant le registre ;
« Derniers lots » permet de re-télécharger le même PDF (sans nouvel enregistrement) ou d'annuler un lot raté. Les
badges visiteurs vierges et les diplômes ne sont pas suivis. Code : `lib/impressions.ts`, `hooks/use-impressions.ts`,
`components/documents/suivi-impressions.tsx` ; tests `tests/impressions.test.mjs`.

## Règles
- **Pépinière** = séminaristes des dortoirs `PEPINIERE-G` / `PEPINIERE-F` : dortoir seul, pas de niveau, diplôme sans
  mention ; QR = matricule (lu par la PWA).
- **Niveaux** : libellés du système, couleurs dérivées du logo (`lib/niveaux.ts`, partagé avec Attributions).
- **QR** : matricule (séminaristes, Pépinière) ; `CO-{EDITION}-{6}` (identique à la référence de l'API),
  `FORM-…`, `VIS-{EDITION}-{n°}` (refusés par la PWA avec un message).
- **Formateur** : titre devant les prénoms (« Dr Moussa »), tuile « Module », photo si enregistrée ; certificat « formateur du module « … » ».
- **Exposant** (réservation validée, offres du 2026-12-07) : un badge nominatif par exposant de l'offre — titulaire (`EXP-{EDITION}-{réf}`), puis second exposant du grand stand (`…-E2`) — et `badges_supplementaires` badges « Exposant » sans nom, numérotés (`…-{n}`) ; logo posé **entier** sur fond blanc dans le cadre photo ; un certificat de participation par exposant de l'offre.
- **Visiteur** nominatif : numéro (ordre d'inscription), nom, prénoms ; vierge : numéro seul.
- **Textes d'édition** : page « Paramètres de l'édition », objet `EDITION` de `lib/edition.ts` (`docs/ENVIRONMENTS.md`) ; génération refusée si un
  champ obligatoire est vide ou si une édition archivée est consultée.
- **Signature** : ligne vide (manuscrite ou cachet). La signature scannée attend une route d'API réservée aux comptes
  autorisés (plan, BK10) ; aucun QR de vérification sur les diplômes tant que la page publique n'existe pas (BK8).

## Mise en page (impression en interne)
- Badges : A4 portrait, badges de 96 × 139,2 mm, espace 4 mm, fond perdu 2 mm, repères de coupe imprimables. Deux
  dispositions au choix dans le panneau d'impression (décisions du 2026-12-23) :
  - **Côte à côte, à plier** (par défaut) : 2 badges par page, recto à gauche et verso à droite sans
    espace, marges 9 mm et 7,3 mm. Imprimer en recto seul (100 %), plier la feuille en deux bord contre bord (le pli,
    en pointillé dans les marges, est au milieu de la feuille), puis découper le contour à travers les deux
    épaisseurs. Le fond perdu est rogné au pli.
  - **Recto-verso** : 4 badges par page, marges ≥ 7 mm, page verso en miroir (recto-verso, bord long,
    **taille réelle 100 %**).
  - Les badges visiteurs vierges (carte séparée) ont le même sélecteur, côte à côte par défaut (demande du 2026-12-25).
- Diplômes : A4 paysage rendu à 94 %, un par page ; texte limité à 4 lignes (au-delà : signalé, non généré).
- Une page de séparation précède chaque groupe quand les badges sont regroupés ; en recto-verso elle est suivie d'une
  page blanche.

## Code
`lib/documents/` : `mise-en-page.ts` (dimensions, positions), `donnees.ts` (API → données), `badges.ts`,
`diplomes.ts`, `dessin.ts` (jsPDF), `polices.ts`, `images.ts` (photos en JPEG recadré, logos entiers, cache par adresse), `sources.ts` (listes `{total, data}` complètes), `generer.ts` (navigateur). Règles des stands : `lib/stands.ts` (tests `tests/stands.test.mjs`).
Fonds neutres : `public/documents/fonds/` (JPEG 300 dpi, générés par `moteur-fonds.js` du pack avec
`neutre=1&verification=0`). Depuis le 2026-12-15 ils ne contiennent **plus le nom du séminaire** : il est écrit par jsPDF
(`EDITION.nomOfficiel`), donc modifiable dans « Paramètres de l'édition ». Polices : `public/documents/fonts/` (OFL). Tests : `tests/documents.test.mjs`.
