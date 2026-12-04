# ADR-007 · Stack technique : Node.js/TypeScript, Fastify, Docker Compose, k6

## Contexte
L'équipe connaît TypeScript (V1 en Next.js). La démo doit démarrer avec une seule commande sur Docker Desktop et permettre un test de charge en direct.

## Décision
| Sujet | Choix | Raison |
|---|---|---|
| Langage | TypeScript, exécuté directement par **Node 24** (*type stripping* natif) | pas d'étape de compilation dans les images ; `npm run typecheck` vérifie les types |
| Framework HTTP | **Fastify 5** | rapide, validation JSON Schema intégrée, OpenAPI généré depuis les routes (`@fastify/swagger`) |
| Accès base | `pg` + SQL explicite | reprise directe des fonctions SQL de la V1, pas d'ORM à apprendre |
| Bus | **RabbitMQ 4** (`amqplib`) | files durables, accusés de réception, console web pour la démo (http://localhost:15672) |
| Passerelle | Fastify + `@fastify/reply-from` + `@fastify/rate-limit` + `jose` | voir [ADR-003](ADR-003-api-gateway.md) |
| Identité | **Keycloak 26** | voir [ADR-004](ADR-004-keycloak-jwt.md) |
| Front | Next.js 16 (repris de la V1), sortie `standalone` | les écrans V1 sont réutilisés ; `/api/*` est relayé à la passerelle |
| Orchestration | **Docker Compose** | 18 conteneurs, dépendances `service_healthy`, deux réseaux (public / privé) |
| Test de charge | **k6** (conteneur `grafana/k6`) | scripts JavaScript lisibles, seuils (*thresholds*) pass/fail, sortie lisible en direct |
| Code partagé | dossier `shared/` copié dans chaque image | noyau sans données métier : erreurs, HTTP, base, bus, Keycloak |

## Conséquences
- ✅ `docker compose up -d --build` suffit ; aucun outil à installer en dehors de Docker Desktop.
- ✅ Chaque image ne contient que le code de son service + `shared/` (Dockerfile par service).
- ❌ `shared/` est une dépendance commune : une modification impose de reconstruire toutes les images (accepté : il ne contient pas de règle métier).
- ❌ Docker Compose n'est pas un orchestrateur de production (pas d'auto-scaling ni de redémarrage multi-hôte) : Kubernetes serait l'étape suivante.
