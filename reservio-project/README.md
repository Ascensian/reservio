# Réservio

L’application est un monorepo composé de trois applications Next.js déployables
indépendamment :

- `apps/client` : interface web ; seule cette application reçoit
  `API_GATEWAY_TARGET_URL`, l’URL de base de l’API monolithique vers laquelle
  la passerelle relaie les appels.
- `apps/server` : API REST et logique métier ; elle seule reçoit les secrets
  Supabase et appelle le service Catalogue avec une URL interne et un jeton.
- `apps/catalogue` : microservice Catalogue, propriétaire de ses données et
  connecté à sa base PostgreSQL dédiée.
- `packages/contracts` : types des échanges HTTP entre les applications.
- `supabase` : schémas SQL et données de démonstration des modules restés dans
  l’API monolithique.

## Architecture du client

Le code du client suit une séparation en couches sous `apps/client/app/client` :

- `models` : types des données et modèles de vue ; les contrats HTTP communs
  viennent de `packages/contracts`.
- `repositories` : transport HTTP et accès aux ressources de l’API.
- `services` : cas d’usage, composition de données et règles de présentation
  réutilisables.
- `controllers` : hooks React qui orchestrent les services, chargements, erreurs
  et actions d’écran.
- `components` et les dossiers de pages : rendu et interactions visuelles.

Le flux attendu est `page/composant → controller → service → repository → API`.
Un composant ne fait pas d’appel réseau direct.

## Développement

Installer les dépendances depuis la racine `reservio-project` :

```bash
npm ci
```

Configurer `apps/server/.env.local` :

```dotenv
SUPABASE_URL=https://<projet>.supabase.co
SUPABASE_PUBLISHABLE_KEY=<clé-publishable>
SUPABASE_SECRET_KEY=<clé-secrète>
CORS_ORIGINS=http://localhost:3000
CATALOGUE_SERVICE_URL=http://localhost:3002
CATALOGUE_SERVICE_TOKEN=replace-with-a-long-random-secret
```

Le service Catalogue utilise PostgreSQL dédié. Préparer les identifiants locaux
et lancer son conteneur :

```bash
cp .env.example .env
docker compose up -d catalogue-db
```

Configurer `apps/catalogue/.env.local` avec le même jeton que le serveur :

```dotenv
DATABASE_URL=postgresql://reservio_catalogue:reservio_local_dev_only@localhost:5433/reservio_catalogue
CATALOGUE_SERVICE_TOKEN=replace-with-a-long-random-secret
```

Configurer `apps/client/.env.local` :

```dotenv
API_GATEWAY_TARGET_URL=http://localhost:3001
```

Démarrer les trois applications dans des terminaux séparés :

```bash
npm run dev:catalogue
npm run dev:server
npm run dev:client
```

Le service Catalogue peut aussi tourner dans Docker (image construite depuis
`apps/catalogue/Dockerfile`, port 3002, jeton lu dans `.env`) :

```bash
docker compose up -d --build catalogue
```

Dans ce cas, ne lance pas `npm run dev:catalogue` en parallèle (même port).

Le client est disponible sur `http://localhost:3000`, l’API sur
`http://localhost:3001/api` et le microservice Catalogue sur
`http://localhost:3002/api`. Le conteneur initialise le schéma et les offres de démonstration à sa première
création ; pour un environnement de production, appliquer uniquement le schéma
`apps/catalogue/database/init.sql` (sans `seed-demo.sql`). Les schémas restants de
`supabase/schemas/` s’appliquent à Supabase. L’inscription immédiate exige également de
désactiver « Confirm email » pour le fournisseur Email ; ce réglage est réservé
à la démonstration, pas à une mise en production.

Le client appelle ses propres routes `/api/*`. Le handler
`apps/client/app/api/[...path]/route.ts` relaie les requêtes vers
`API_GATEWAY_TARGET_URL`, en conservant les chemins, paramètres, cookies,
corps et réponses du serveur monolithique. Celui-ci vérifie les sessions et
délègue les opérations Catalogue à `apps/catalogue` avec
`CATALOGUE_SERVICE_TOKEN`.

## Déploiements séparés

Chaque déploiement utilise son propre build et son propre processus :

```bash
npm run build:client
npm run start:client

npm run build:server
npm run start:server

npm run build:catalogue
npm run start:catalogue
```

Configurer les trois projets de déploiement avec la racine `reservio-project`
du monorepo et les commandes de build/démarrage correspondantes. Le client
nécessite `API_GATEWAY_TARGET_URL` à l’exécution, configuré avec l’URL de base
du serveur monolithique (sans le suffixe `/api`). Le serveur nécessite
`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` et
`CORS_ORIGINS`, ainsi que `CATALOGUE_SERVICE_URL` et `CATALOGUE_SERVICE_TOKEN`
à l’exécution. Le service Catalogue nécessite `DATABASE_URL` et le même
`CATALOGUE_SERVICE_TOKEN`. Définir `CORS_ORIGINS` sur la liste exacte des
origines du client, séparées par des virgules. En production, utiliser un
secret aléatoire distinct du jeton d’exemple et une base PostgreSQL privée
avec TLS.

En production, servir les applications exposées au navigateur en HTTPS. Les cookies d’auth sont
configurés pour les requêtes cross-origin ; pour éviter les restrictions des
navigateurs sur les cookies tiers, le client et l’API doivent idéalement rester
sous le même domaine de site, par exemple `app.example.com` et
`api.example.com`. Le service Catalogue n’est accessible qu’à l’API via son
réseau privé et son jeton interservices. Les clés Supabase secrètes ne doivent
jamais être définies dans l’environnement client.

## Tests

```bash
npm run test:unit
npm run test:components
npm run lint
```

Pour les tests d’authentification nécessitant les deux builds :

```bash
npm run build
node --test tests/auth-access.test.mjs
```

Pour tester la règle SQL d’annulation, utiliser uniquement une base PostgreSQL
de test isolée avec les schémas 001, 002 et 004 déjà appliqués :

```bash
psql "$DATABASE_URL_TEST" -v ON_ERROR_STOP=1 -f tests/annulation.sql
```
