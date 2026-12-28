# Changelog — An-Nour Frontend (back-office)

Toutes les évolutions notables de ce dépôt sont consignées ici.
Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) · versions : [SemVer](https://semver.org/lang/fr/).

## [Non publié]
### Signature des bulletins (2026-12-28)
- `/bulletins` : la signature et le cachet sont posés sur le PDF à la génération (pas sur l'aperçu, ni sur les
  diplômes). Image lue par `GET /scientific/bulletins/signature` ; si elle ne se charge pas, rien n'est généré.
  **API à mettre en production avant ce back-office.** Ne jamais copier l'image dans `public/` : le dépôt est public.

### Correctif : champ Sexe de « Modifier » (2026-12-27)
- `/seminaristes` › Modifier : le sexe est enregistré (l'API l'ignorait). Seuls les dortoirs du sexe choisi sont
  proposés ; si l'ancien ne convient plus, il est vidé et un message demande d'en choisir un. **API à mettre en
  production avant ce back-office.**

### Sortir de la Pépinière (2026-12-27)
- `/seminaristes` : action « Sortir de la Pépinière » (administration) sur les séminaristes de la Pépinière : nouveau
  dortoir (places affichées), motif obligatoire, niveaux du séminaire et de Coran facultatifs. Badge, diplôme,
  bulletin et listes de classes suivent le nouveau dortoir. Données :
  `POST /admin/seminaristes/{matricule}/sortie-pepiniere` (**API à mettre en production avant ce back-office**).

### Correctif : texte et thème des diplômes (2026-12-26)
- Diplôme séminariste : « tenu » → « tenue » (accord avec « la formation »).
- Lieu dans le texte des diplômes (séminariste, Pépinière, formateur, exposant) : « au Lycée Mamie Houphouët Faitai de
  Bingerville » au lieu de « à Bingerville ». Valeur `etablissement` propre au code (`lib/edition.ts`) : le champ
  « Lieu » des Paramètres de l'édition reste la ville, car le site public l'affiche après « à ». « Fait à
  Bingerville » (ville de signature) inchangé.
- Thème : une seule paire de guillemets pour le thème entier (« ligne principale / seconde ligne »), la seconde ligne
  passe dans la même police italique que la première au lieu des capitales.

### Correctif : page Indicateurs avec une API sans bloc finances (2026-12-24)
- `/pilotage` ne plante plus (« Cannot read properties of undefined (reading 'entrees') ») quand l'API ne renvoie pas
  encore `finances` (back-office déployé avant l'API, ou API locale plus ancienne) : la section Finances est masquée.
  `finances` devient facultatif dans `IndicateursSeminaire`, et TypeScript impose la vérification.

### Indicateurs du comité managérial : finances (2026-12-24)
- `/pilotage` : section « Finances » en lecture seule (entrées, sorties, solde, entrées par catégorie), mêmes totaux
  que le tableau de bord Finances. Sorties en total seulement ; aucune transaction, aucun libellé ni payeur. Le
  manager n'a toujours pas accès aux pages Finances. Données : `GET /tableau-de-bord/indicateurs` (**à mettre en
  production avant ce back-office**).

### Indicateurs du comité managérial (2026-12-24)
- Nouveau rôle `manager` (« Comité managérial » : Manager Général et adjoint), attribuable dans « Gérer les accès »
  ou par la génération des comptes CO.
- Nouvelle page `/pilotage` « Indicateurs du séminaire » (manager, super_admin), en lecture seule : effectifs
  vérifiés (sexe, Pépinière, niveau), inscriptions par statut avec l'évolution, remplissage des dortoirs, pour
  l'édition courante. Totaux seulement, sans lien vers les listes ni action. C'est la page d'accueil et l'unique
  entrée de menu du manager. Données : `GET /tableau-de-bord/indicateurs` (**à mettre en production avant ce
  back-office**). `lib/pilotage.ts`, testé par `tests/pilotage.test.mjs`.

### Avis par édition (2026-12-24)
- Avis : la liste et les statistiques suivent l'édition consultée. Tous les rôles voient l'édition courante, le
  super_admin peut afficher l'archive (`/admin/feedback` et `/admin/feedback/analytics` ajoutés à
  `ROUTES_PAR_EDITION`). Les avis enregistrés avant ce changement sont rattachés à l'édition 2025 par le script
  `archiver_avis` de l'API. À mettre en production après l'API.

### Listes de classes (2026-12-24)
- Évaluations : bouton « Listes de classes » (admin, scientifique, super_admin). PDF A4 portrait à afficher devant
  chaque classe, par niveau du séminaire (Pépinière à part) ou par classe de Coran, toutes les classes (une par
  page) ou une seule. N°, nom, prénoms et matricule, triés par nom, inscriptions au paiement vérifié seulement ; les
  séminaristes sans classe sont signalés par le message de fin, pas listés. Données : `GET /scientific/listes-classes`
  (à mettre en production avant ce back-office). `lib/documents/listes-classes.ts`, testé par
  `tests/listes-classes-pdf.test.mjs`.

### Barème du test d'entrée révisé (2026-12-24)
- Attributions : 0–3 Primaire, 3,5–8,5 Secondaire, 9–11,5 Supérieur, 12–20 Universitaire (14 ans au moins, sinon
  Supérieur), comme l'API. Remplace la première version du même jour. Mise en production après l'API.

### Nouveau barème du test d'entrée (2026-12-24)
- Attributions : le barème affiché devient 0–4,5 Primaire, 5–8,5 Secondaire, 9–12,5 Supérieur, 13–20 Universitaire
  (14 ans au moins, sinon Supérieur), comme l'API. Le niveau reste attribué par le serveur. Mise en production après
  l'API.

### Photos gérées depuis le back-office (2026-12-23)
- Séminaristes (administration et super_admin) : vignette de la photo dans la liste ; section « Photo » dans
  « Modifier le séminariste » avec Ajouter/Changer et Retirer (aperçu, double confirmation, envoi immédiat,
  indépendant du formulaire) et mention « Photo à vérifier » pour une photo envoyée par la famille.
- Fiches CO : boutons Changer/Ajouter et Retirer la photo ouverts à l'administration (auparavant super_admin seul) ;
  la suppression d'un email reste réservée au super_admin.
  Nécessite l'API de la même date (`DELETE /registrations/{matricule}/photo`, routes photo CO ouvertes à
  l'administration). **Mise en production : l'API d'abord.**

### Inscriptions au paiement non vérifié (2026-12-22)
- Séminaristes (administration) : bandeau « N inscriptions non vérifiées » et filtre de paiement « Non vérifiés (à
  régulariser) » (`/seminaristes?paiement=non_verifies`, lien de la notification de consultation d'urgence).
- Tableau de bord : la carte « Inscrits » indique « dont N non vérifiées » (administration).
- Badges, certificats, bulletins et liste Santé : inscriptions vérifiées seulement (`inscription=verifiees`).
  Nécessite l'API de la même date (spec Backend `docs/features/inscriptions-non-verifiees.md`).

### Qualité — dette technique, lot 7 (2026-12-22)
- Gestion des accès : l'export CSV porte sur tous les comptes de la recherche en cours, et non plus la seule page
  affichée (F-22). Rôles en casse de phrase (F-48).
- Connexion, création et modification d'accès : erreurs affichées sous chaque champ au lieu des bulles du navigateur,
  focus sur le premier champ en erreur (F-47).
- Activation du compte : la liste des règles du mot de passe n'est plus relue à chaque frappe (F-48).
- Formateurs : création sur `POST /scientific/formateurs` (B-13 de l'API). **Mise en production : l'API d'abord**
  (l'ancienne API ne connaît pas cette adresse en POST).
- README limité aux fonctions existantes ; les fonctions annoncées mais absentes sont au backlog de
  `docs/FEATURES.md` (F-16).

### Tests — dette technique, lot 5 (2026-12-22)
- Script `npm run test:coverage` : couverture de `lib/` avec planchers bloquants dans le CI (lignes 90 %, branches
  85 %, fonctions 65 % ; mesure 92,5 % des lignes). Tests de `titrePage` et `cn` (F-04).

### Modifié — badges : photo à vérifier (2026-12-22, dette B-43 de l'API)
- Page Badges : une photo envoyée par la famille depuis le formulaire public apparaît dans « À compléter » comme
  « photo à vérifier » (champ `photo_a_verifier` de l'API). Une photo refusée se reprend à l'accueil avec la PWA.
  Avec l'API actuelle (sans ce champ), rien ne change.

### Sécurité — dette technique, lot 3 (2026-12-22)
- Liens d'activation et de réinitialisation : le jeton est lu dans le fragment `#jeton=` (nouveaux liens de l'API) puis
  dans `?jeton=` (liens déjà envoyés, jusqu'au 2027-02-01), et retiré de l'adresse dans les deux cas (F-40, B-50).
  **Mise en production : ce back-office avant l'API du lot 3.**
- Vercel Analytics retiré (composant, dépendance `@vercel/analytics`) : plus aucune mesure d'audience (F-41).
- `Content-Security-Policy-Report-Only` ajoutée en production avec les images limitées à Cloudinary ; la CSP appliquée
  ne change pas (F-39). Les écarts s'affichent dans la console du navigateur.
- Compte désactivé pendant la session : reconnu par le code stable `compte_desactive` de l'API, ou par le texte
  « Compte désactivé » des API antérieures (F-21).
- Gestion des accès : onglet « Verrouillages » (identités bloquées sur les formulaires publics, consultation seule,
  B-33) ; la bascule d'un compte jamais activé puis bloqué le remet « en attente d'activation » (B-55).
- Badges et Certificats chargent les séminaristes sans leur santé (`sans_sante=true`) : plus de trace sans objet dans
  le journal santé ni de page indisponible si ce journal l'est (B-57). Le cache de la liste complète des séminaristes
  n'est plus lu ni rempli par une liste filtrée.

### Modifié — suppression d'un séminariste (2026-12-22, dette B-25)
- La boîte de suppression demande un motif (Doublon, Erreur de saisie, Désistement, Autre), envoyé à l'API
  (`DELETE /admin/seminaristes/{matricule}?motif=…`). Le bouton « Supprimer » reste grisé tant que le motif n'est pas
  choisi. Les refus de l'API (paiement vérifié, notes, présences…) s'affichent tels quels.
- Mise en production : déployer ce back-office **avant** l'API du lot 2, qui rend le motif obligatoire (l'API
  actuelle ignore le paramètre).

### Modifié — filtres des listes (2026-12-21)
- Même disposition que Formateurs partout : barre de recherche et filtres au-dessus de la carte du tableau, compteur et
  « Tout effacer » dessous. Concerne Entrées, Sorties, Compte Wave, Stands, Bulletins, Badges, Diplômes.
- Recensement CO : filtres passés des en-têtes de colonne à la barre commune (mêmes filtres, tri par en-tête conservé).
- Présences : recherche ajoutée à la liste des séances, barre commune dans la feuille de présence.
- Paiements, Rapports, Santé : puces des filtres actifs et « Tout effacer ».

### Retiré — anciens modèles de badges et de certificats (2026-12-20)
- Pages `/badges/anciens` et `/certificats/anciens` supprimées, avec leurs boutons « Anciens modèles » et le fond
  `public/cert-bg-donateur.png`. Ne sont plus disponibles : badges personnalisés ou saisis à la main, badges des
  membres CO 2025, attestations de remerciement des donateurs.

### Modifié — écrans métier (2026-12-17, guide d'implémentation des écrans métier, décisions D1 à D9)
- Composants communs : champs remplis sans contour, `Field` (facultatif, « où c'est utilisé », largeur), `Money`
  (« 65 000 FCFA », vrai signe moins), `Segmented`, `PeriodeField` (31 jours au plus pour l'import Wave),
  `DateMaintenant`, `StatusTabs`, `FilterSelect`, `Note`, `FormDialog`, `Cell2`, `RefCode` (code court copiable),
  menu « ⋯ », pagination numérotée « 1–20 sur 134 », barre de sélection collée en bas, fenêtres en feuille montante
  sur téléphone.
- Filtres appliqués tout de suite (plus aucun bouton « Rechercher ») ; onglet, filtres, tri et page gardés dans
  l'adresse, jamais le texte recherché (D1). Sous 640 px, les filtres s'ouvrent dans une feuille « Filtres ».
- Stands : 4 tuiles, 5 onglets disjoints (Toutes · En attente de paiement · Payées, à valider · Validées ·
  Refusées), pastille « À rembourser », menu ⋯ (D3, D4).
- Finances : carte de synthèse, « Entrées par source », sorties par catégorie, message de solde négatif (D5) ; la
  carte « Solde Wave » est remplacée par un lien vers Compte Wave (D8) ; une seule fenêtre pour vente, don et sortie
  (montant mis en forme à la frappe, « Maintenant », payeur facultatif de la vente, D6).
- Compte Wave : bandeau simulateur, rapprochement solde Wave − solde comptable = écart, attendu / encaissé en
  montant avec « N payés sur M », import, relevé et contrôles, comptabilité Wave en tableau, historique des soldes
  en panneau latéral avec courbe.
- Bulletins et badges (diplômes compris) : liste et panneau collant, onglets Tous · Complets · Incomplets, notes
  saisies Entrée · Conduite · Sortie, aperçu « 1 sur N », bulletins incomplets exclus et signalés ; bouton
  d'actualisation retiré.
- Paramètres de l'édition : sommaire collant, pastilles « Modifié », barre d'enregistrement qui nomme les champs,
  Ctrl/⌘ + S vers la confirmation existante (D7), confirmation avant de quitter, « https:// » affiché et retiré
  s'il est collé, téléphones « 01 42 08 05 37 ».
- Indicateur de développement de Next.js masqué (`devIndicators: false`).
- À déployer après l'API (payeur des ventes, détail par catégorie) ; l'écran Compte Wave lit aussi l'ancienne réponse.

### Modifié — refonte épurée du back-office (2026-12-17, guide de refonte itération 2)
- Barre du haut pleine largeur (logo rond, recherche, édition, thème, compte), sans aucun trait ; menu latéral sans logo
  avec une entrée active bleu pâle et un point vert ; titre de page de 36 px et fil d'Ariane sur le fond, chaque bloc
  en carte blanche ; sur téléphone, barre sur deux lignes et thème dans le menu du compte.
- Barres de défilement invisibles au repos, fines et bleutées seulement pendant le défilement, dans tout le système.
- Cartes indicateurs du tableau de bord cliquables : la liste des séminaristes s'ouvre filtrée (sexe, Pépinière).
- Boutons aux coins arrondis, sans bordure (blanc sur le fond, tonal dans une carte) ; menus, listes et dialogues
  flottants sans bordure ; tableaux à filets légers ; lien « Tout voir » lisible en thème sombre.

### Ajouté — paramètres de l'édition, documents et santé (2026-12-16, à déployer après l'API)
- Écran « Paramètres de l'édition » (super_admin), lu par les diplômes, badges, bulletins et reçus.
- Bulletin refait avec le calcul du serveur ; fiche médicale complète en PDF ; rapport financier et consultation au
  gabarit commun.
- Santé : fiche avec allergies toujours visibles et confirmation avant d'abandonner une saisie.
### Modifié
- Saisie des notes : seules les notes modifiées sont envoyées, sans doublon.
- Affichage sur téléphone, dialogues, libellés, titres d'onglets et pages d'erreur uniformisés.

### Ajouté — expiration des inscriptions impayées après 5 jours (2026-12-15, à déployer après l'API)
- Finances › Paiements : échéances proches, inscriptions payées sans place et simulation tant que la règle est désactivée
  sur le serveur ; échéance de chaque inscription ; filtre et statut « Expirée ».
- Séminaristes : « Copier le lien de paiement » redonne 5 jours et, si l'inscription a expiré, sa place ; mention « Sans
  place ». Les inscriptions expirées n'ont ni badge, ni certificat, ni notes, ni bulletin.

### Sécurité — éditions passées du CO réservées au super_admin (2026-12-15)
- Page « Membres CO 2025 (archives) », onglet correspondant des anciens badges et « Historique des éditions » d'une
  fiche CO : affichés au super_admin seulement, comme l'API.

### Supprimé — composants inutilisés (revue du 2026-12-15, lot D)
- 23 composants `components/ui/*` et `hooks/use-mobile.ts` jamais importés, et leurs 19 dépendances npm.

### Sécurité — en-têtes et dépendances (revue du 2026-12-15, lot C)
- En-têtes HTTP sur toutes les pages (`lib/entetes-securite.mjs`) : Content-Security-Policy en production (aucun
  script d'un autre domaine, API limitée à `NEXT_PUBLIC_API_URL`), `nosniff`, anti-cadre, Referrer-Policy,
  Permissions-Policy ; `X-Powered-By` retiré. `dompurify` mis à jour (alerte élevée).

### Sécurité — inscriptions et comptes (revue du 2026-12-15, lot B, à déployer après l'API)
- Formulaire public `/inscription` : jeton anti-robot (`lib/jeton-formulaire.ts`, renouvelé une fois s'il est refusé)
  et champ piège. Séminaristes : « Copier le lien de paiement » pour une inscription non payée (admin, super_admin).
- Journal des comptes : libellés des changements de rôle, d'email, de mot de passe, d'état et des sessions fermées.

### Corrigé — paiements (revue du 2026-12-15, lot A)
- Validation manuelle : choix du mode réellement encaissé (repris en Finance) ; en espèces, plus d'ID de transaction
  exigé. Compte Wave : « Vérifier » aussi sur une session payée (termine une confirmation interrompue), nouvel écart
  « Payé, inscription ou stand pas à jour ».

### Ajouté — paiement Wave en ligne (2026-12-14)
- Page **Compte Wave** (`/finance/wave`, finances et super_admin) : solde réel du compte Wave Business (historique
  des lectures), import du relevé (31 jours au plus), comparaisons solde Wave / solde comptable, relevé / Finance
  (mode Wave), attendu / encaissé (inscriptions et stands), frais Wave, rapprochement sessions ↔ relevé avec action
  attendue par écart ; sessions de paiement avec « Vérifier » (notification Wave manquée) et « Rembourser »
  (super_admin, motif obligatoire). Carte du solde sur le tableau de bord Finance, nouvelle source « Stands ».
- Stands (paiement à l'envoi, avant validation) : colonne et filtre « Paiement » (payé, non payé, à rembourser ;
  export compris), compteurs « À valider (payées) », « À rembourser » et montant encaissé ; « Valider » grisé tant que
  la demande n'est pas payée ; refus d'une demande payée possible, elle passe « Payé — à rembourser » ; « Copier le
  lien de paiement » pour une demande non payée et non refusée.
- Compte Wave : carte « Stands refusés à rembourser » dans les comparaisons, avec « Rembourser » (super_admin).
- Paiements : colonne « Méthode » (Wave en ligne, reçu, validation manuelle), statut « Remboursé ».

### Modifié — ajout d'un séminariste sans reçu (2026-12-14)
- Plus d'ID de transaction ni de capture du reçu : l'inscription est enregistrée puis le paiement Wave est lancé
  (onglet Wave, code QR) ; l'écran passe à « validé » seulement quand l'API confirme le paiement. Paiement en
  espèces : validation par la commission Finances (Finances › Paiements).
- Retirés : `registrationsApi.submitReceipt`, `lib/receipt-image.ts` et son test.

### Ajouté — lot 7 : évaluations 8.0, présences et reçu v2 (2026-12-14)
- Page **Évaluations et attributions** (`/attributions`, menu « Évaluations ») : tableau `GET /terrain/evaluations`
  (test d'entrée, Coran, conduite calculée, test de sortie, moyenne et mention), indicateurs `GET /terrain/effectifs`,
  filtres niveau et statut (dont « à reclasser » pour les notes de l'ancien barème), détail avec historique et
  corrections motivées (scientifique et super_admin ; administration en lecture). Le niveau est attribué **par le
  serveur** (barème du 2026-12-14 : 0–8 Primaire, 9–12 Secondaire, 13–15 Supérieur, 16+ Universitaire dès 14 ans,
  équilibre A/B) : l'ancien calcul dans le navigateur (0–6 / 7–11 / 12–15) est retiré.
- Page **Présences** (`/presences`) : séances de l'édition, création, feuille (présents, absents, justifiés), absences
  justifiées, clôture confirmée, réouverture, export CSV protégé contre les formules.
- **Reçu d'inscription v2** (`lib/pdf-generator.ts`, règles `lib/recu.ts`) : charte du lot 6, QR du matricule généré
  localement (plus grand, légende), statut de paiement réel, photo si disponible, mode d'emploi ; **plus aucune donnée
  de santé** sur le reçu.
- Tests : `evaluations.test.mjs`, `recu.test.mjs`. Nécessite le Backend du lot 7 (`/terrain`, `/presences`) :
  **déployer le Backend d'abord**.

### Modifié — export PDF des fiches CO journalisé par l'API (2026-12-13)
- L'export PDF lit ses données par la route dédiée `GET /admin/co/export/fiches` (un seul appel, sans pagination) au
  lieu de la liste paginée : l'API journalise chaque extraction (`action=exporter format=pdf`), comme les exports
  CSV et Excel. « Un fichier par commission » = une seule extraction, donc une seule ligne d'audit.
- Nécessite le Backend avec `GET /admin/co/export/fiches` : **déployer le Backend d'abord**.
- Test : route, filtres transmis et jeton (`api-modules.test.mjs`).

### Ajouté — export PDF des fiches du recensement CO (2026-12-13)
- **Fiches** : bouton **« Exporter en PDF »** (à côté de CSV et Excel). Fenêtre de choix : une commission (un PDF),
  ou toutes les commissions, soit en **un seul document classé par commission** (récapitulatif des effectifs et page
  de début de chaque commission en tête, chaque commission sur une nouvelle page), soit en **un fichier par
  commission** (téléchargements successifs). Les autres filtres actifs (statut, qualité, sexe, ancien/nouveau,
  recherche) s'appliquent.
- **Document** (A4 paysage, polices et couleurs de la charte) : en-tête avec logo, édition, commission et effectifs
  (membres, anciens, nouveaux) ; tableau à largeurs fixes : n°, photo (ou avatar gris selon le sexe), nom, prénoms,
  qualité, ancien/nouveau, téléphone, email, statut et case « Vérifié » à cocher à la main ; responsables d'abord,
  puis ordre alphabétique ; 10 fiches par page, texte long passé à la ligne puis tronqué par « … », jamais sur la
  colonne voisine ; pied de page avec mention « document interne » et pagination. Aucune donnée médicale.
- Données : liste existante `GET /admin/co/participations` (aucun changement d'API) ; photos intégrées en vignettes
  (`chargerPhotos` accepte une taille, badges inchangés).
- **Tableau des fiches** : largeurs de colonnes fixes (`table-fixed`) — les colonnes ne se décalent plus d'une page,
  d'un tri, d'un filtre ou d'une validation à l'autre ; un en-tête ou un texte long passe à la ligne dans sa colonne.
  Le téléphone n'est affiché dans le tableau qu'à partir des très grands écrans (≥ 1536 px), faute de place.
- Tests : regroupement et ordre, effectifs, noms de fichiers, largeurs des colonnes, découpage du texte et des
  emails, pagination, génération réelle des PDF, intégration unique des photos (`fiches-co-pdf.test.mjs`).

### Modifié — avatars gris comme photo par défaut (2026-12-13)
- Sans photo (ou photo illisible), le back-office et les impressions affichent désormais l'**avatar gris** selon le
  sexe : `public/avatars/avatar-femme-gris.png` (femme en jilbab, F) ou `avatar-homme-gris.png` (M), réduits à
  600 px depuis les originaux UHD. Concerné : écrans de profil (recensement CO, modale Santé, aperçu du bulletin),
  **badges PDF** (remplace la silhouette bleue ; formateurs : homme ; exposant sans logo : son sexe) et **bulletins
  PDF**. Les avatars bleus restent ceux du site public.
- Sexe inconnu, ou avatar impossible à charger : silhouette neutre dessinée, en gris partout (le bleu des badges
  et `PALETTE_BADGE` sont supprimés). Chaque avatar n'est intégré qu'une fois par PDF.
- Tests : choix de l'avatar selon le sexe, fichiers servis (600 px, niveaux de gris), avatar ou silhouette grise
  sur le recto du badge, avatar unique dans les planches.

### Ajouté — validation rapide et en lot des fiches du recensement CO (2026-12-13)
- **Fiches** : bouton **« Valider »** sur chaque fiche « Soumise » (tableau et cartes mobiles), sans ouvrir la fiche ni
  confirmer ; « Voir » reste disponible pour consulter, corriger ou rejeter.
- **Validation en lot** : case à cocher sur chaque fiche « Soumise », case « toute la page » (en-tête du tableau ;
  sur mobile, au-dessus des cartes), sélection conservée d'une page à l'autre, barre fixe « N fiches sélectionnées »
  avec « Désélectionner » et « Valider la sélection » (une confirmation, 500 fiches au plus). Bilan en message :
  fiches validées et ignorées par raison (cas à vérifier, déjà validée, rejetée, introuvable), lien « Voir les cas ».
- Nécessite l'API `POST /admin/co/participations/valider-lot` (Backend) : déployer le Backend d'abord.
- Tests : sélection par page, état de la case « toute la page », bilan du lot (`recensement-co.test.mjs`).

### Modifié — photo par défaut des badges (2026-12-13)
- **Badges** : sans photo, la silhouette selon le sexe (homme, femme voilée, neutre si le sexe est inconnu ;
  formateurs : homme) est dessinée en **bleu An-Nour #004576 sur bleu clair** (était gris). Écrans et bulletins
  gardent la silhouette grise.
- Une photo absente n'est plus une donnée « À compléter » (séminaristes, comité) : plus d'avertissement « fiches
  incomplètes » pour ce seul motif. Niveau, dortoir et commission manquants restent signalés.
- Tests : palette des badges (contrastes), silhouette bleue sur le recto pour M, F et sexe inconnu.

### Modifié — données de l'édition sans variables d'environnement (2026-12-13)
- Les 18 variables `NEXT_PUBLIC_EDITION_*` sont supprimées : toutes les données de l'édition sont regroupées dans
  l'objet `EDITION` de `lib/edition.ts`, seul fichier à modifier pour une nouvelle édition (commit + redéploiement).
  `lib/api.ts` lit l'année de l'édition courante dans ce même objet.
- Textes 2026 des diplômes renseignés : thème, sous-titre, organisation (*à confirmer*), signataire (nom et titre).
  Un champ obligatoire laissé vide bloque toujours badges ou diplômes, avec un message qui le nomme.
- **Verso des badges** : trois numéros de l'accueil renseignés ; le libellé « Accueil / urgences organisation : » passe sur sa propre ligne, au-dessus des
  numéros (trois numéros ≈ 80 mm en gras ne tenaient pas à côté) ; libellé et lieu en 2,5 mm, numéros en 2,7 mm, les
  trois lignes entre le séparateur pointillé et la frise du pied. Test : les numéros tiennent sur la ligne (≤ 84 mm).
- Lieu 2026 : **Bingerville** (était « Lycée Moderne de Cocody »). Les anciens gabarits de certificats écrivent
  désormais « … à <lieu> » (ville) au lieu de « … au <lieu> » (établissement).
- Plus aucune variable d'édition à créer sur Vercel ; celles déjà créées sont ignorées.

### Modifié — recherche commune, filtres lot 2 (2026-12-12)
- **Scientifique › tableau des notes** : recherche identique aux autres listes (chaque mot dans le nom, le prénom ou
  le matricule ; casse, accents et ordre des mots ignorés), via `lib/notes.ts` (testé par `tests/notes.test.mjs`).
- Avec l'API du même lot, Santé, Inscriptions, Paiements, Sorties, Consultations et Visiteurs trouvent aussi
  « Nom Prénom » dans les deux ordres. Aucun autre changement d'écran ; déploiement dans n'importe quel ordre.

### Modifié — couleurs du logo sur les badges et diplômes (2026-12-09)
- Séminariste : accent **vert An-Nour #AACD06** (était #A6C33C). Comité d'organisation : **bleu An-Nour #004576**
  (foncé #003A63, était #143264), accent #3B82F6 conservé. Page de séparation des planches au bleu du logo.
- Fonds régénérés : `badge_sem_recto/verso`, `badge_co_recto/verso`, `diplome_co` (les autres sont inchangés).
- Tests : contraste des textes de chaque profil sur blanc (≥ 4,5:1) et du mot de pied de badge sur son bandeau
  (grand texte gras, ≥ 3:1 ; CO blanc sur #3B82F6 ≈ 3,7:1).

### Corrigé — filtres des listes, lot 1 (2026-12-09, à déployer avec l'API)
- **Attributions** : le filtre « Non classé » trouve les séminaristes sans niveau (l'API renvoie `null`, pas `""`).
- **Avis** : pagination (au-delà des 50 plus récents), compteur du total, retour à la page 1 quand un filtre change.
- **Stands** : l'export Excel suit les filtres affichés (statut, domaine, offre, recherche).
- **Gérer les accès** : la recherche porte sur tous les comptes (côté serveur), et non plus sur la seule page affichée ;
  elle ne cherche plus dans le libellé du rôle.
- **Séminaristes** : recherche identique à Notes, Bulletins et Attributions (chaque mot, casse, accents et ordre
  ignorés).
- **Confidentialité** : colonne, filtre et puce « Paiement » réservés à admin et super_admin (l'API n'envoie plus le
  statut de paiement aux profils scientifique et santé).

### Ajouté — silhouettes selon le sexe pour les photos absentes (2026-12-09)
- Composant commun `PersonPhoto` : photo d'identité, sinon silhouette homme / femme voilée / neutre selon le sexe ;
  la silhouette remplace aussi une photo qui ne se charge pas (fiche Santé et aperçu du bulletin : plus d'image
  cassée ni d'icône générique). Recensement CO inchangé à l'écran (`CoPhoto` devient un alias).
- Badges PDF : silhouette selon le sexe à la place du pictogramme neutre, couleurs d'impression plus contrastées
  (#5B6678 sur #E3E8EF, 4,7:1 au lieu de 1,5:1). Sexe transmis pour les séminaristes, la Pépinière, le CO et les
  exposants (titulaire, second exposant ; badges non nominatifs neutres) ; formateurs : silhouette masculine (sexe
  non enregistré, décision du 2026-12-09). Bulletin PDF : silhouette à la place du texte « Photo ».
- Géométrie unique écran / PDF dans `lib/silhouettes.ts` ; sexe lu de façon tolérante (M/F, Homme/Femme,
  Masculin/Féminin…). Tests : `tests/silhouettes.test.mjs`, `tests/documents.test.mjs`.

### Ajouté — thème clair et sombre (2026-12-09, ADR 0003)
- Le back-office suit le thème du système (clair ou sombre) dès le premier chargement, sans flash.
- Sélecteur **Clair / Sombre / Système** dans l'en-tête et sur les écrans de connexion ; choix gardé dans le
  navigateur (`annour-theme`), sans modification de l'API.
- Palette sombre dérivée de la marque, contrastes AA calculés ; logo sur pastille blanche en mode sombre ; les
  notifications suivent le thème. Aperçus d'impression et PDF inchangés.
- Contrastes du mode sombre corrigés : texte noir sur les aperçus blancs des anciens modèles de badges et de
  certificats (1,2:1 → lisible), anneau de focus des champs en erreur et des boutons destructifs à 70 % (≈ 2:1 → 3,5:1).

### Modifié — stands : offres, exposants et règlement (2026-12-07, à déployer après l'API)
- Page **Stands** : colonne et filtre « Offre » (Petit stand / Grand stand, prix), un numéro de stand par réservation,
  compteur « Montant des demandes validées » ; fiche avec l'offre, les exposants (nom et sexe), la date d'acceptation
  du règlement ; correction de l'offre et du second exposant (prix recalculé par l'API) à la place des accompagnants.
- Badges et certificats des exposants : un badge nominatif et un certificat par exposant de l'offre (le second
  exposant du grand stand a les siens), puis les badges supplémentaires non nominatifs.
- **Incompatible avec l'API actuelle** : déployer d'abord l'API (Backend, branche `feature/stands-offres`).

### Ajouté — formateurs et réservations de stand (lot 6 suite, 2026-12-04)
- Formateurs : **import CSV / Excel** (aperçu des lignes valides, erreurs et doublons, puis confirmation), modèle de
  fichier, modification (titre, module, email), titre et module à la création. Adresses `/scientific/formateurs/{id}`.
- Page **Stands** (menu Accueil, admin et super_admin) : compteurs, filtres, fiche de réservation, validation avec
  numéros de stand, refus motivé, accompagnants, badges supplémentaires (super_admin seul), export Excel.
- Badges et diplômes : onglet **Exposants** (badge du titulaire avec logo + badges non nominatifs ; certificat de
  participation) ; formateurs avec titre et module ; regroupement par module ou par stand.
- **Nécessite le Backend** de la branche `feature/formateurs-stands` (déployer l'API d'abord).

### Corrigé
- Badges et diplômes : les onglets Comité et Visiteurs chargent toutes les fiches (`/admin/co/participations` et
  `/visiteurs` renvoient `{ total, data }`) ; guillemets d'un nom d'enseigne ou de module liés au texte.

### Ajouté — badges et diplômes par profil, design v5 (lot 6, 2026-12-04)
- `/badges` : Séminaristes, Pépinière, Comité (fiches CO **validées** de l'édition, et non plus l'archive 2025),
  Formateurs, Visiteurs (inscrits numérotés + série de badges vierges). Planches A4 de 4 badges, verso en miroir,
  marges et fond perdu pour l'imprimante de bureau, aperçu du PDF réel, regroupement par niveau / dortoir /
  commission, PDF d'une seule personne.
- `/certificats` (« Diplômes et certificats ») : diplômes Séminariste et Pépinière, certificats Comité et Formateurs,
  A4 paysage, thème de l'édition sur deux lignes, signature manuscrite (ligne vide).
- Plus aucune valeur inventée sur les badges (téléphone, dortoir, niveau, commune) : fiches incomplètes signalées.
- Niveaux du séminaire centralisés (`lib/niveaux.ts`, couleurs dérivées du logo), réutilisés par Attributions.
- Nouvelles variables `NEXT_PUBLIC_EDITION_THEME`, `_THEME_SOUS_TITRE`, `_ORGANISATION`, `_SIGNATAIRE_NOM`,
  `_SIGNATAIRE_TITRE`, `_TEL_ACCUEIL` **sans valeur par défaut** (génération refusée si absentes).
- Anciennes pages conservées sous `/badges/anciens` et `/certificats/anciens` pendant la recette.
- Fonds neutres (`public/documents/fonds/`) et 9 polices OFL (`public/documents/fonts/`) ; aucune dépendance ajoutée.

### Modifié — refonte UI : Séminaristes, Finance, Santé, Accès, Connexion (étapes 8, 10 à 14, 2026-12-02)
- Mêmes composants que les écrans déjà refondus (`PageHeader`, `FilterBar`, `DataTable`, `StatCard`, `StatusBadge`,
  `ConfirmDialog`), jetons de couleur seulement, vue cartes sous 768 px ; **aucun appel d'API ajouté ni modifié**.
- Séminaristes : pagination de 25 lignes et tri par colonne (la colonne « N° » disparaît) ; filtres conservés après
  une actualisation ; état d'erreur avec « Réessayer ».
- Finance : la ligne d'une entrée n'ouvre plus le détail au clic (bouton « Référence » et carte mobile conservés).
- Accès : impossible de désactiver son propre compte (interrupteur grisé, F-19) ; confirmation avant toute
  désactivation ; vraies fenêtres de dialogue (F-27).
- Connexion : l'erreur n'est plus annoncée deux fois (toast retiré, encadré `role="alert"` conservé).
- Notifications : `sonner` seul ; dépendances `react-hot-toast` et `@radix-ui/react-toast` retirées (F-11).
- `FilterBar` : le bouton « Réinitialiser les filtres » ne soumet plus le formulaire qui l'entoure.
- Graphiques : axes et libellés de catégorie de nouveau affichés (`react-is` 19 imposé à recharts, F-44).
- Menu de l'administration : Entrées, Sorties, Rapports, Santé › Séminaristes et Consultations (F-46).

### Ajouté — recensement CO : email et photo par le super administrateur (2026-12-02)
- Détail d'une fiche, `super_admin` seulement : « Supprimer l'email » (email erroné, commissions sans accès au
  back-office ; l'API refuse les autres), « Changer / Ajouter » et « Retirer » la photo (JPEG/PNG/WEBP, 5 Mo, aperçu).
  Chaque action passe par une **double confirmation** (Continuer, puis bouton rouge) ; la fiche renvoyée par l'API
  remplace l'affichage. Appels `recensementCoApi.deleteEmail`, `replacePhoto`, `deletePhoto` (`lib/api.ts`).
  **Nécessite le Backend** de la branche `feature/co-email-photo-super-admin`.

### Modifié — recensement CO : tri et filtres dans les en-têtes (2026-12-02)
- Onglet « Fiches » : chaque intitulé (Nom et prénoms, Commission, Qualité, Ancien / nouveau, Statut) trie la liste
  au clic (croissant → décroissant → ordre par défaut, flèche et `aria-sort`) ; une icône d'entonnoir à côté ouvre le
  filtre de la colonne (Sexe sur « Nom et prénoms »). La barre des 5 listes déroulantes disparaît sur écran large ;
  les filtres actifs s'affichent en pastilles retirables et les en-têtes restent visibles sans résultat.
- Mobile : sélecteur « Trier par » + sens, filtres repliables inchangés.
- Le tri est fait par l'API (paramètres `tri`/`sens`, toutes les pages) et repris par les exports CSV/Excel.
  **Nécessite le Backend avec `tri`/`sens`** (branche `feature/co-tri-colonnes`) : à déployer avant ce front.

### Corrigé — édition consultée (2026-11-29)
- Le tableau de bord et les modules n'affichent plus les données de l'édition passée : l'API filtre désormais sur
  l'édition courante (contrat : `docs/features/edition-consultee.md` du Backend).
- Super administrateur : sélecteur d'édition dans l'en-tête (« Archive 2025 », en couleur d'avertissement) ; le
  choix est mémorisé pour l'onglet (`sessionStorage`), oublié à la déconnexion, et ajoute `?edition=` aux seules
  lectures concernées (`lib/api.ts`, `withEdition`, testé). L'API refuse l'archive aux autres rôles (403).

### Modifié — refonte UI, écrans de documents (TAF lot 5, étape 9)
- Notes, Bulletins, Attestations et Badges sur le design system : en-tête de page, onglets, barre de filtres
  (recherche insensible aux accents, puces), tableaux triables et paginés avec sélection, état d'erreur avec
  « Réessayer », formulaires avec libellés, boutons sur la couleur principale.
- Sélection : « Sélectionner les N résultats » et « Effacer la sélection » ; ordre de sélection conservé pour
  l'aperçu et le PDF (`lib/selection.ts`, testé).
- Notes : vraie pagination au lieu de boutons sans effet, confirmation accessible avant de supprimer une colonne.
  Boutons sans effet retirés (« Exporter » des notes, « Imprimer » des badges).
- Gabarits imprimables (dessins PDF et aperçus) inchangés. Aucun appel d'API ajouté, retiré ou modifié.

### Ajouté — politique de données (TAF lot 4, 2026-11-28)
- `/acces` : onglet « Accès aux données de santé » (super_admin) — journal des lectures et modifications des
  allergies, antécédents et consultations, filtres par action, rôle et matricule ; aucune valeur médicale affichée.
- Badges : plus aucune donnée de santé imprimée (séminaristes, CO, staff) ; champs santé retirés de l'ajout de staff.
- Types : allergies / antécédents éventuellement `null` (l'API ne les renvoie plus au rôle scientifique).
- Nécessite le backend `feature/lot4-donnees` (route `GET /admin/comptes/journal-sante`) ; déployer **après** l'API.
- Revue de sécurité des lots 3-4 (2026-11-28) : libellés des nouvelles traces de l'administration (santé saisie ou
  modifiée pour un séminariste ou un membre CO 2025) ; constats mineurs reportés (F-42, F-43). Les reçus PDF gardent
  les allergies et antécédents (décision du 2026-11-28).

### Ajouté — comptes du back-office (TAF lot 3, 2026-11-27)
- Rôle `super_admin` : seul à voir « Gérer les accès » ; l'administration (`admin`) consulte les finances sans
  pouvoir les modifier (boutons d'écriture et décision de paiement masqués) et garde la santé.
- Pages publiques `/activer`, `/mot-de-passe-oublie`, `/reinitialiser` : choix du mot de passe par lien reçu par
  email (règles cochées en direct, 10 caractères minimum), écrans lien expiré / déjà utilisé, jeton retiré de
  l'adresse et des mesures d'audience.
- Connexion par nom d'utilisateur ou email, lien « Mot de passe oublié ? ».
- `/acces` : statut « En attente d'activation », (r)envoi des liens, génération en lot des comptes des membres du
  CO (aperçu, sélection, rapport), journal des connexions ; création d'un accès avec lien d'activation par défaut.
- Nécessite le backend `feature/lot3-comptes-co` (contrat : `docs/features/comptes-co.md` du dépôt Backend) ;
  déployer **après** l'API.

### Sécurité — revue du lot 3 (2026-11-28)
- Export CSV de `/acces` protégé contre l'injection de formules ; appels publics des liens sans le jeton de session
  locale ; rôle `super_admin` absent des listes de rôles (attribué uniquement par script, décision du 2026-11-28) ;
  séminariste créé par l'administration signalé « paiement à valider par la commission Finance » ;
  `console.error` retiré de la modification d'un accès ; F-40, F-41 au TECH_DEBT.

### Modifié — domaine de production (2026-11-24)
- Badges : l'adresse du site public imprimée devient `annour.ci` (constante `SITE_PUBLIC` de `lib/edition.ts` au lieu
  de 12 copies de `https://an-nour25.vercel.app`, F-13). Back-office servi sur `https://backoffice.annour.ci`
  (`docs/ENVIRONMENTS.md`).

### Modifié — recensement CO, qualités selon la commission (2026-11-24)
- Qualités Manager Général / Manager Général Adjoint (Comité Managérial) ajoutées aux libellés et au filtre ;
  qualité vide (« — ») pour les commissions sans qualité. Formulaire de correction : qualités proposées selon la
  commission (`qualites_par_commission` de `/co/configuration`), champ remplacé par une mention pour une commission
  sans qualité, qualité envoyée avec un changement de commission. Nécessite le backend
  `feature/co-qualites-par-commission`.

### Modifié — refonte UI, socle (TAF lot 5, ADR 0002)
- Design system : bleu `#004576` en couleur principale (boutons lisibles : 9,94:1 au lieu de 2,16:1, F-02), vert
  An-Nour réservé à la marque, couleurs sémantiques succès / alerte / erreur / info, anneau de focus visible
  (4,42:1 au lieu de 1,11:1, F-17), police Plus Jakarta Sans (`next/font`, sans dépendance ajoutée).
- Coque : barre latérale groupée par domaine et repliable (préférence mémorisée), tiroir mobile accessible (focus
  piégé, Échap), fil d'Ariane, badge de l'édition, menu utilisateur, palette « Aller à… » (Ctrl+K, navigation
  seule), lien « Aller au contenu », pages d'erreur et 404. Le logo renvoie à l'accueil du rôle (finances et
  santé n'aboutissent plus sur une page refusée).
- Menu admin : pages Scientifique, Attributions, Notes, Bulletins et Formateurs ajoutées (droits inchangés).
- Notifications unifiées sur sonner, messages sans emoji (F-11).
- Composants communs : en-tête de page, indicateurs, badges de statut, états vides et squelettes, tableau de
  données (tri, pagination, vue cartes sous 768 px) et barre de filtres (recherche insensible aux accents).
- Écrans migrés : tableau de bord (4 indicateurs, répartition par niveau, état d'erreur au lieu de « 000 »),
  Scientifique, Visiteurs, Formateurs, Membres CO (archives), Recensement CO, Avis (confirmation accessible au lieu
  de `confirm()`), Attributions. `Field` déplacé dans `components/common/` (F-22).
- Aucun appel d'API ajouté, retiré ou modifié.

### Sécurité
- `next` et `eslint-config-next` 16.4.3 → 16.4.5 (avis GHSA-mfr8-8qww-v76h et GHSA-vc7v-qv4w-wrv8) : le build ne
  s'interrompt plus sur `SecurityFatalError` (F-01).
- Plus de repli silencieux sur l'API de production : sans `NEXT_PUBLIC_API_URL`, un build de production refuse les
  appels avec un message explicite ; hors production, repli sur `http://localhost:8000/api/v1` (F-17). La variable
  doit être définie dans Vercel (Production et Preview).

### Corrigé
- Fiche médicale : les consultations du patient précédent ne sont plus affichées ni cliquables après un changement
  de patient ; les réponses périmées (patient ou page précédents) sont ignorées (F-18).
- Dialogues de détail (paiement, entrée, rapport, historique d'une sortie, consultation) : une réponse arrivée après
  l'ouverture d'un autre élément est ignorée ; la décision de paiement cible toujours le matricule affiché (F-20).
- Compte désactivé pendant la session (403 « Compte désactivé ») : jeton et utilisateur effacés, retour à la
  connexion (F-21).
- `lib/api.ts` : paramètres de chemin encodés (séminaristes, notes, bulletins, utilisateurs, avis) (F-23).
- Garde de route : la redirection vers la connexion attend la lecture de la session (`isLoading`) au lieu de
  dépendre de l'ordre des effets (F-24).
- Recensement CO, cas à vérifier : libellés des motifs `complete` (fiche envoyée sans identification préalable qui
  correspond à une fiche existante, API `fix/recensement-co-securite`) et `tentatives` (identité verrouillée) ;
  le libellé `partielle` ne cite plus la date de naissance (retirée du recensement le 2026-11-22).

### Ajouté
- Séminaristes (TAF lot 2) : repère « Ancien (confirmé) » / « Ancien déclaré — à vérifier », filtre
  « Réinscriptions à vérifier » et, pour l'administration, actions « Lier à l'inscription de l'an dernier » / « Délier »
  (`PATCH /admin/seminaristes/{matricule}/reinscription`).
- Recensement CO (`/recensement-co`, rôle admin) : synthèse de l'édition en cours, fiches paginées avec recherche,
  filtres et export CSV/Excel, détail (santé signalée confidentielle, historique des éditions), correction,
  validation, rejet motivé et traitement des cas à vérifier (fusion ou personne différente) — routes `/admin/co/*`.
  Silhouette de photo d'identité réutilisable (`components/common/id-photo-placeholder.tsx`). La page
  `/membres-co` (fiches 2025) est inchangée ; son entrée de menu devient « Membres CO 2025 (archives) ».
- Sécurité du cadre (revues du 2026-11-19) : hook `PreToolUse` de protection des secrets, permissions de l'assistant
  resserrées (`git branch`, `git diff --no-index`, exports, réécritures), CI durcie (SHA-256 de gitleaks épinglé,
  `persist-credentials: false`, expressions via `env:`, repli si le commit précédent est introuvable).
- Script `prepare` tolérant (`.husky/install.mjs`) : ignoré en CI, en production et sans devDependencies.
- CI : contrôles sur `mdev` et ses PR, couverture de `lib/` mesurée (rapport), jeton en lecture seule.
- Règles de collaboration : `.claude/settings.json` (permissions partagées de l'assistant), modèles de PR et
  d'issues, `CODEOWNERS`, hook pré-commit Husky + lint-staged (ESLint sur les fichiers indexés, gitleaks si installé).
- Agents spécialisés (`.claude/agents/`) et commandes partagées du workflow (`.claude/commands/`).
- Documentation de référence du projet existant : `CLAUDE.md`, `CONTRIBUTING.md`, `CHANGELOG.md` et `docs/`
  (architecture, conventions, fonctionnalités, sécurité, tests, environnements, déploiement, exploitation,
  design system, lignes directrices UX, dette technique, audit initial, ADR, modèles).
- `.env.example` : toutes les variables `NEXT_PUBLIC_EDITION_*` lues par `lib/edition.ts` sont listées.
### Modifié
- `docs/LOCAL_SETUP.md` signalé comme historique (projet Django abandonné).

## [0.1.0] — état au 2026-11-19
Version de `package.json` au moment de la mise en place du cadre de travail (aucun tag Git n'existait).
Écrans existants : voir `docs/FEATURES.md`.
