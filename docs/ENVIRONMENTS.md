# Environnements — An-Nour Frontend

## 1. État actuel
| Environnement | Où | API utilisée | Configuration |
|---|---|---|---|
| Développement | `npm run dev` (http://localhost:3000) | `NEXT_PUBLIC_API_URL` de `.env.local` (API locale recommandée) | `.env.local`, ignoré par Git |
| CI | GitHub Actions (`ci.yml`) | aucune (build et tests unitaires) | — |
| Production | Vercel, domaine `https://backoffice.annour.ci` (depuis 2026-11 ; l'origine doit figurer dans `CORS_ORIGINS` de l'API, procédure : Backend `docs/DEPLOYMENT.md` §6) | API Render, via `NEXT_PUBLIC_API_URL` (**obligatoire**) | variables du projet Vercel |

Pas de préproduction identifiée. Depuis F-17 (2026-11-19), `lib/api.ts` n'a plus de repli sur l'API de production :
sans `NEXT_PUBLIC_API_URL`, un build de production (Vercel Production **et** Preview, `NODE_ENV=production`) refuse
tout appel avec un message « Configuration incomplète » ; hors production (`npm run dev`, tests), l'API locale
`http://localhost:8000/api/v1` est utilisée. Le build lui-même n'échoue pas (CI sans variable).

## 2. Variables (référence : `.env.example`)
`NEXT_PUBLIC_API_URL` (URL de l'API avec `/api/v1`, sans slash final). Publique.

**Données de l'édition** : ce ne sont **pas** des variables d'environnement (variables `NEXT_PUBLIC_EDITION_*`
supprimées le 2026-12-13). Elles sont toutes regroupées dans l'objet `EDITION` de `lib/edition.ts` : numéro, version,
année (qui donne aussi le code de l'édition courante, ex. `ANNOUR26`), dates, lieu, ville, contacts, année des
bulletins, et les textes des badges et diplômes (thème, organisation, signataire, téléphone de l'accueil). Nouvelle
édition : modifier ce seul fichier, commit, PR, redéploiement. Les variables `NEXT_PUBLIC_EDITION_*` encore présentes
sur Vercel sont ignorées et peuvent être supprimées.

**Badges et diplômes** (lot 6) : `telAccueil` (badges) et `theme`, `organisation`, `signataireNom`,
`signataireTitre` (diplômes) sont obligatoires : tant que l'un est vide (`""`), les pages Badges et Diplômes refusent
de générer et nomment le champ (aucun texte provisoire imprimé). `themeSousTitre` est facultatif. La signature
scannée n'est jamais stockée dans le code du back-office (elle serait téléchargeable par tous).

## 3. Cible
| Environnement | Utilisation | Données | À mettre en place |
|---|---|---|---|
| Development | développement local | API locale + données fictives | documenter l'API locale par défaut dans `.env.example` |
| Staging | recette | API de staging, données anonymisées | déploiement Vercel *Preview* de `mdev` pointant vers l'API de staging |
| Production | utilisateurs | réelles | variables propres à l'environnement *Production* de Vercel |
