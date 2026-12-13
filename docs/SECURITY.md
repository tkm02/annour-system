# Sécurité — An-Nour Frontend

> Politique commune, modèle de menace global et checklist : dépôt Backend, `docs/SECURITY.md` (source de vérité).
> Ce document ne garde que ce qui est propre au back-office.

## 1. Points propres à ce dépôt
| Sujet | État actuel | Règle |
|---|---|---|
| Variables d'environnement | `NEXT_PUBLIC_API_URL` : publique, incluse dans le bundle ; données de l'édition dans `lib/edition.ts` (publiques, imprimées) | ne jamais y mettre de secret |
| Jeton de session | JWT dans `localStorage` (`authToken`, `user`) | exposé en cas de XSS : pas de HTML non échappé, CSP à mettre en place (ADR) |
| Expiration | 401 avec token, ou 403 « Compte désactivé » avec token (F-21) → `logout()` et retour à la connexion (`lib/api.ts`) ; tout autre 403 garde la session | conserver ce comportement pour tout nouvel appel |
| Autorisation | menus filtrés par rôle, garde client `protected-route.tsx` | confort uniquement : l'API reste juge ; afficher proprement les 403 |
| Données sensibles à l'écran | santé, finances, identité, photos | pas de `console.log` de données, pas de données dans les URL, PDF générés côté client sans stockage |
| Analytics | `@vercel/analytics` (`components/layout/analytics.tsx`) | ne transmettre aucune donnée personnelle dans les événements ; le paramètre `jeton` est retiré des adresses (`beforeSend`) |
| Liens d'activation / réinitialisation (TAF lot 3) | jeton dans `?jeton=` | lu une fois, retiré de la barre d'adresse et de l'**historique de l'onglet** (pas de l'historique global du navigateur ni des journaux de requêtes Vercel : F-40), jamais stocké ; pages `/activer`, `/reinitialiser` en `noindex` et `referrer: no-referrer` ; appels publics sans le jeton de session locale ; charges utiles Vercel Analytics à contrôler en préproduction (F-41) |
| Exports CSV | `/acces` | valeurs commençant par `= + - @` (ou tabulation / retour chariot) préfixées d'une apostrophe (`champCsv`, `lib/comptes.ts`) |
| Rôles (TAF lot 3) | `super_admin` seul à gérer les accès ; `admin` lit les finances sans les modifier | boutons masqués par `canManageAccess` / `canWriteFinance` (`lib/roles.ts`) : confort, l'API renvoie 403 |
| Secrets Git | gitleaks en CI (diff bloquant), `.next/` exclu | — |

## 2. Constats ouverts (audit du 2026-11-19)
| # | Sévérité | Constat | Piste |
|---|---|---|---|
| F-S1 | 🔴 | `next@16.4.3` vulnérable (avis modéré) ; le build s'interrompt une fois avec `SecurityFatalError` | **traité** (2026-11-19) : `next` 16.4.5, build et `npm audit --omit=dev` sans vulnérabilité |
| F-S2 | 🟠 | Ancienne `SECRET_KEY` Django dans l'historique (`backend/backend/settings.py`, commits `bae1da4`, `26b0cbf`) | la considérer compromise (aucun usage actuel constaté) |
| F-S3 | 🟠 | JWT en `localStorage`, pas de CSP | ADR stockage des jetons + en-têtes de sécurité Vercel |
| F-S4 | 🟡 | 6 dépendances en `latest` | figer les versions |
| F-S5 | 🟡 | CI seulement sur `main` | **traité** (ADR 0002 du Backend) |
