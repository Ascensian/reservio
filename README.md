# Réservio

| Dossier | Rôle |
|---|---|
| `reservio-project/` | Le monolithe modulaire (Next.js) : pages, API, modules Partenaires, Réservation, Paiement, Clients, Notifications, et la recherche de secours |
| `services/gateway/` | API Gateway : seule porte d'entrée (routage, contrôle du jeton, limitation de débit, disjoncteur) |
| `services/catalogue/` | Service Catalogue : la recherche, sur Elasticsearch, alimentée par Kafka |
| `compose.yaml` | Tout démarrer sur un ordinateur |

## Démarrer

Une seule fois :
1. Dans l'éditeur SQL de Supabase, exécuter les fichiers de `reservio-project/app/supabase/schemas/` dans l'ordre (001 à 005), puis `seed.sql` pour les données de test.
2. Copier `reservio-project/.env.example` en `reservio-project/.env.local` et le remplir.

**Simple, sans Docker** (recherche dans PostgreSQL) :
```bash
cd reservio-project
npm install
npm run dev          # http://localhost:3000
```

**Architecture de l'ADR-003** (Docker Desktop, environ 4 Go de mémoire libre) :
```bash
docker compose --env-file reservio-project/.env.local up --build   # http://localhost:8080
```

## Comment ça marche
```
navigateur ─▶ gateway ─┬─ GET /api/offres ─▶ catalogue ─▶ Elasticsearch
                       └─ tout le reste ───▶ monolithe ─▶ Supabase (PostgreSQL)
                                                 │ outbox
                                                 └──▶ Kafka ─▶ catalogue
```
- Des triggers SQL écrivent chaque événement **dans la même transaction** que la donnée (`005_outbox_evenements.sql`). Le monolithe les livre ensuite, au moins une fois ; les consommateurs sont idempotents.
- Réservation a sa propre copie des offres : réserver ne dépend ni de Catalogue ni de Kafka.
- L'index peut avoir un léger retard. La contrainte d'unicité de Réservation (R1) a toujours le dernier mot.

## Démonstrations
```bash
docker compose stop catalogue      # la recherche répond encore (en-tête x-reservio-mode: degrade) et on peut réserver
docker compose start catalogue     # retour à Elasticsearch en une dizaine de secondes
docker compose stop kafka          # on peut réserver ; les événements attendent dans l'outbox
docker compose start kafka         # l'index se met à jour en 5 minutes au plus
```

## Écarts avec l'ADR-003
| ADR | Ici | Pourquoi |
|---|---|---|
| Keycloak | Supabase Auth | Choix de l'équipe pour l'instant. Pour changer : `JWT_ISSUER`, `JWT_JWKS_URL` et `JWT_AUDIENCE` dans la gateway, puis la connexion du monolithe (`modules/shared/auth.ts`) et la lecture du cookie (`jeton.ts`) |
| Catalogue supprimé du monolithe | Gardé comme mode dégradé, et pour travailler sans Docker | D'après le critère de l'ADR, l'étape 1 n'est donc pas terminée |
| Réservation extraite (étape 2) | Encore dans le monolithe, avec sa propre outbox et sa copie des offres | Étape suivante |
| WAF | Absent : la gateway limite seulement la taille et le nombre des requêtes et bloque les adresses internes | À prendre chez l'hébergeur |
| Kubernetes, 2 régions, TLS mutuel, 3 gateways | Docker Compose, une instance | Démonstration locale. La limitation de débit est comptée par instance |
| OpenTelemetry, Prometheus, Grafana | Journaux JSON avec un `x-request-id` transmis aux services | Étape suivante |
