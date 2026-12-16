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

**Données de l'édition** : ce ne sont **pas** des variables d'environnement. Le super_admin les modifie sur la page
« Paramètres de l'édition » (`/parametres-edition`) : nom officiel, numéro, thème, dates, lieu, signataire, téléphones.
L'API les enregistre ; `lib/parametres-edition.ts` les applique à l'objet `EDITION` de `lib/edition.ts`, lu par les
documents. Les valeurs écrites dans `lib/edition.ts` ne servent que de repli (API injoignable, rien en mémoire).

Restent propres au code, à modifier pour une **nouvelle édition** : `annee` (donne le code `ANNOUR26`) et
`anneeScolaire` (clé des bulletins, identique pendant toute l'édition), plus les valeurs de repli.

**Badges et diplômes** : `telAccueil` (badges) et `theme`, `organisation`, `signataireNom`, `signataireTitre`
(diplômes) sont obligatoires ; une édition passée consultée bloque aussi la génération. La signature scannée n'est
jamais stockée dans le code du back-office (elle serait téléchargeable par tous).

## 3. Cible
| Environnement | Utilisation | Données | À mettre en place |
|---|---|---|---|
| Development | développement local | API locale + données fictives | documenter l'API locale par défaut dans `.env.example` |
| Staging | recette | API de staging, données anonymisées | déploiement Vercel *Preview* de `mdev` pointant vers l'API de staging |
| Production | utilisateurs | réelles | variables propres à l'environnement *Production* de Vercel |
