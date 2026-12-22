# Back-office An-Nour

Application web des comités du Séminaire Intercommunal de Formation Islamique et Managériale An-Nour : séminaristes,
documents imprimables, comité d'organisation, accueil, pédagogie, finances, santé et administration des comptes.
Elle consomme l'API FastAPI du dépôt `ym-0-bm/An-Nour-Backend` ; le serveur reste seul juge des droits.

Ce fichier ne décrit que ce qui existe dans le code. Détail par écran (routes, API, tests, état) :
`docs/FEATURES.md`. Fonctions annoncées autrefois mais absentes : backlog en fin de `docs/FEATURES.md`.

## Fonctionnalités

| Domaine | Écrans | Rôles (menu) |
|---|---|---|
| Pilotage | Tableau de bord | admin, scientifique |
| Séminaristes | Liste, fiche, ajout, export Excel ; reçu d'inscription | admin, scientifique |
| Documents | Badges, certificats et diplômes (PDF, QR codes), bulletins | admin ; bulletins : scientifique |
| Comité d'organisation | Recensement CO (validation, export PDF) ; archives des membres 2025 | admin ; archives : super_admin |
| Accueil | Visiteurs, réservations de stand, avis | admin |
| Pédagogie | Indicateurs scientifiques, évaluations et attributions, présences par séance, formateurs | scientifique ; admin en lecture |
| Finances | Vue d'ensemble, entrées, sorties, paiements, rapports PDF ; compte Wave | finances ; admin en lecture ; Wave : super_admin |
| Santé | Vue d'ensemble, dossiers médicaux, consultations, médicaments apportés (PDF des fiches) | sante ; admin en lecture |
| Administration | Gestion des accès (comptes, génération des comptes CO, journaux, verrouillages), paramètres de l'édition | super_admin |
| Commun | Connexion, activation du compte, mot de passe oublié, notifications, thème clair / sombre | tous |

La matrice exacte route → rôles et les menus par rôle sont dans `lib/navigation.ts`. Une page interdite affiche
« Accès refusé » : masquer un menu n'est pas une protection, l'API vérifie chaque droit.

## Technologies

Next.js 16 (App Router) · React 19 · TypeScript strict · Tailwind CSS 4 · composants shadcn/ui · Lucide ·
jsPDF et QR codes générés dans le navigateur · tests `node --test` · Vercel. Couleurs et jetons : `docs/DESIGN_SYSTEM.md`
(bleu #004576, vert #aacd06).

## Installation et démarrage

1. `npm ci`
2. Copier `.env.example` en `.env.local` et renseigner `NEXT_PUBLIC_API_URL` (jamais de secret dans une variable
   `NEXT_PUBLIC_*`, elle est publique).
3. `npm run dev`, puis [http://localhost:3000](http://localhost:3000).

### Vérifications (lancées aussi par la CI)

| Commande | Rôle |
|---|---|
| `npm run typecheck` | Types TypeScript |
| `npm run lint` | ESLint : bloquant sur les erreurs, avertissements suivis comme dette (F-09) |
| `npm test` | Tests unitaires (`tests/*.test.mjs`) |
| `npm run test:coverage` | Couverture de `lib/` avec planchers bloquants |
| `npm run build` | Build de production |

## Nouvelle édition du séminaire

Le nom officiel, les dates, le lieu, le thème, le signataire et les téléphones se modifient sur la page « Paramètres de
l'édition » (super_admin), sans redéploiement. `lib/edition.ts` garde l'année, la clé des bulletins et les valeurs de
repli : **à mettre à jour avant chaque édition** ; `anneeScolaire` doit rester identique pendant toute l'édition
(clé des rangs des bulletins côté serveur).

## Structure

```
app/          écrans (une route par dossier : seminaristes, badges, finance, sante, acces…)
components/   composants par domaine (access, documents, finance, health…) et primitives ui/
lib/          appels API (api.ts), règles métier testées, génération des documents (documents/)
tests/        tests unitaires node --test
docs/         architecture, conventions, fonctionnalités, sécurité, tests, déploiement, dette technique
```

## Documentation et contribution

- Règles de travail (humains et IA) : `CLAUDE.md`, `CONTRIBUTING.md` ; historique : `CHANGELOG.md`.
- Référence technique : `docs/` ; dette technique : `docs/TECH_DEBT.md`.
- Vue d'ensemble des 4 applications An-Nour : dépôt Backend, `docs/SYSTEME_GLOBAL.md`.
