# Fonctionnalités — An-Nour Frontend (back-office)

> Index des écrans **existants** (2026-11-19). État apparent : **stable** · **partiel** · **à risque** — à confirmer
> par recette (navigateur). Endpoints détaillés : `docs/FEATURES.md` du dépôt Backend.
> Nouvelles fonctionnalités : spec dans `docs/features/` (modèle `_template.md`).

| Écran (route) | Rôles (menu) | API principale | Tests | État |
|---|---|---|---|---|
| Connexion (`/`) | tous | `/admin/auth/login` (nom d'utilisateur ou email), `/me` | `api.test.mjs` | stable |
| Activation, mot de passe oublié, réinitialisation (`/activer`, `/mot-de-passe-oublie`, `/reinitialiser`) | public (lien reçu par email) | `/admin/auth/jeton/verifier`, `/activation`, `/mot-de-passe-oublie`, `/reinitialisation` | `comptes.test.mjs` | nouveau, TAF lot 3 (recette navigateur à faire) |
| Tableau de bord (`/dashboard`) | admin, scientifique | `/registrations/stats/global`, listes | — | partiel |
| Indicateurs du séminaire (`/pilotage`, 2026-12-24 : effectifs, inscriptions, finances) | manager (comité managérial), super_admin | `/tableau-de-bord/indicateurs` | `pilotage.test.mjs`, `navigation.test.mjs` | nouveau |
| Séminaristes (`/seminaristes`, `/seminaristes/ajouter`) | admin, scientifique | `/registrations`, `/admin/seminaristes`, export XLSX | `registration.test.mjs`, `reinscription.test.mjs` | stable (réinscription : lot 2, recette à faire) |
| Badges (`/badges`) | admin | `/registrations` + génération client (PDF, QR) | — | à risque (2 817 l., non testé) |
| Certificats (`/certificats`) | admin | génération client | — | à risque (non testé) |
| Membres CO 2025 (`/membres-co`) | super_admin | `/admin/membres-co` | `api-modules.test.mjs` | partiel |
| Recensement CO (`/recensement-co`) | admin | `/admin/co/*` (+ `/co/configuration` pour les commissions) | `recensement-co.test.mjs`, `api-modules.test.mjs`, `navigation.test.mjs` | nouveau (recette navigateur à faire) |
| Visiteurs (`/visiteurs`) | admin | `/visiteurs` | — | partiel |
| Avis (`/feedback`) | admin (archive : super_admin) | `/admin/feedback`, analytique (par édition) | — | partiel |
| Gestion des accès (`/acces`) : comptes, génération des comptes CO, journal des connexions | **super_admin** | `/admin/users`, `/admin/auth/register` (sans mot de passe : lien d'activation), révocation, `/admin/comptes-co/apercu` et `/generer`, `/admin/comptes/{id}/envoyer-lien`, `/admin/comptes/journal` | `roles.test.mjs`, `acces.test.mjs`, `comptes.test.mjs` | modifié, TAF lot 3 (recette navigateur à faire) |
| Inscription (`/inscription`, `/seminaristes/ajouter`) | (hors menu) | `/registrations`, `/paiements/wave/sessions`, `/paiements/wave/statut` | `registration.test.mjs`, `api.test.mjs` | partiel ; plus de reçu (2026-12-14) : paiement Wave lancé après l'enregistrement, validé seulement sur « paye » de l'API |
| Finances — tableau de bord (`/finance`) | admin (lecture seule depuis le lot 3), finances | `/finances/dashboard` | — | partiel |
| Finances — entrées / sorties (`/finance/entrees`, `/finance/sorties`) | finances (admin via `/finance`) | `/finances/entrees`, `/finances/sorties` (recherche et période côté API), corbeille | `forms.test.mjs`, `interface.test.mjs` | partiel |
| Finances — paiements (`/finance/paiements`) | admin (consultation), finances (décision) | `/finances/paiements`, `/registrations/{matricule}/paiement` | `paiement-wave.test.mjs` | partiel ; colonne méthode (Wave / reçu / manuel), statut « remboursé » ; validation manuelle conservée pour les cas exceptionnels (espèces) ; nom et montant affichés avant décision (API du 2026-12-15 requise) |
| Finances — compte Wave (`/finance/wave`, 2026-12-14) | finances, super_admin (remboursement : super_admin) | `/finances/wave/solde`, `/releve/import`, `/comparaison`, `/sessions`, `/sessions/{id}/verifier`, `/sessions/{id}/rembourser` | `paiement-wave.test.mjs`, `api.test.mjs`, `navigation.test.mjs` | nouveau ; recette navigateur (testbed simulé puis vrai compte) à faire |
| Finances — rapports (`/finance/rapports`) | finances | `/finances/rapports` + PDF client | — | partiel |
| Santé (`/sante`, `/sante/seminaristes`, `/sante/consultations`) | admin, sante | `/sante/*` + PDF (`lib/fiche-medicale-pdf.ts`, `lib/consultation-pdf.ts`) | `forms.test.mjs`, `documents-lot4.test.mjs`, `sante-dossier.test.mjs` | consultations des membres du CO et des formateurs (2026-12-21, créées par scan dans la PWA ; `lib/patient.ts`, `patient.test.mjs`) ; refait (plan UI, lot 6) : dossier unique avec alerte allergies, filtre allergie / antécédent, motif retiré de la vue d'ensemble ; recette à faire |
| Santé — médicaments apportés (`/sante/traitements`, section du dossier) | sante (écriture), admin et super_admin (lecture) | `/sante/traitements`, `/sante/patients/{matricule}/traitements`, `/sante/traitements/{id}`, `/sante/prises/*` + PDF (`lib/traitements.ts` : fiche des prises du jour, fiche de restitution) | `traitements.test.mjs` | 2026-12-22 : liste filtrable (statut, prises manquées), détail avec grille jour × moment, annulation d'une prise, arrêt et restitution (rôle sante) ; tuile « Médicaments en cours » ; saisie des traitements et des prises dans la PWA ; recette à faire |
| Scientifique (`/scientifique`) | admin, scientifique | `GET /terrain/effectifs` (indicateurs 8.0, moyenne générale, mentions) | `evaluations.test.mjs` | refait (2026-12-18) : synthèse des évaluations 8.0 ; ancien tableau des notes retiré |
| Évaluations et attributions (`/attributions`, lot 7) | scientifique, super_admin (saisie) ; admin (lecture) | `GET /terrain/evaluations`, `GET /terrain/effectifs`, `GET /terrain/seminaristes/{m}/historique`, `PUT …/test-entree`, `PUT …/test-sortie`, `POST …/conduite/ajustements`, `GET /scientific/listes-classes` (listes de classes à afficher, admin, scientifique, super_admin) | `evaluations.test.mjs`, `listes-classes-pdf.test.mjs` | 2026-12-24 : listes de classes en PDF (niveau ou Coran) ; nouveau ; 2026-12-18 : test d'entrée par demi-point, Pépinière hors évaluation, édition passée (super_admin) lue avec l'ancien modèle ; recette navigateur à faire |
| Présences (`/presences`, lot 7) | scientifique, super_admin (saisie) ; admin (lecture) | `/presences/seances…` (liste, création, feuille, clôture, justification) | `evaluations.test.mjs` (CSV) | nouveau ; recette navigateur à faire |
| Reçu d'inscription v2 (fiche séminariste, ajout) | admin, super_admin | — (QR local) | `recu.test.mjs` | nouveau ; rendu PDF à valider visuellement |
| ~~Notes (`/notes`)~~ | — | — | `navigation.test.mjs`, `api-modules.test.mjs` | **retiré le 2026-12-18** : les notes se saisissent dans Évaluations ; `/notes` redirige vers `/attributions` ; l'API refuse (409) l'écriture de l'ancien modèle pour l'édition 8.0. Éditions passées : lues dans Évaluations (super_admin) |
| Bulletins (`/bulletins`) | scientifique | `/scientific/bulletins`, `/terrain/evaluations` + PDF (`lib/documents/bulletin.ts`) | `documents-lot4.test.mjs` | refait (plan UI, lot 4) : barème 8.0, gabarit commun, notes manquantes signalées ; depuis le 2026-12-18 : format A5 portrait, deux bulletins par feuille A4 paysage avec trait de coupe, Pépinière exclue ; impression réelle à valider |
| Formateurs (`/formateurs`) | scientifique | `/scientific/formateurs` (liste, création, import), `/scientific/formateurs/{id}` | — | fait (création sur `POST /scientific/formateurs`, B-13 de l'API) |
| Paramètres de l'édition (`/parametres-edition`) : nom officiel, thème, dates, lieu, signataire, téléphones, historique | **super_admin** | `GET/PUT /editions/parametres`, `/editions/parametres/historique` | `parametres-edition.test.mjs` | nouveau (2026-12-15), spec dans le Backend `docs/features/parametres-edition.md` |

## Backlog : fonctions annoncées par l'ancien README, absentes du code (F-16, 2026-12-22)
Le README ne décrit plus que l'existant. Chaque fonction ci-dessous attend une décision métier (périmètre, priorité)
avant tout développement ; aucune n'est implémentée côté back-office ni côté API.

| Fonction annoncée | Constat | Piste existante |
|---|---|---|
| Communication entre comités (messagerie) | absente | notifications du back-office (partie 6), sans échange de messages |
| Programme du séminaire et emplois du temps modifiables | absent | séances de la page Présences (date et intitulé seulement) |
| Billets de santé | absents | fiches médicales et de consultation en PDF |
| Vente et génération de tickets | absentes | paiement Wave des inscriptions et des stands |
| Comptes « mini-administrateurs » et partage des tâches au sein d'un comité | absents | rôles fixes (`lib/roles.ts`), comptes créés par le super_admin |
| Classes et ajout des séminaristes dans une classe | absent sous ce nom | niveaux et attributions (page Évaluations) |
