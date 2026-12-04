# 1 · Architecture Decision Records (ADR) : Réservio V2

Chaque ADR suit le même plan : **Contexte → Décision → Conséquences**. Statut : *acceptée* pour toutes.

| # | Décision | Fichier |
|---|---|---|
| 001 | Passer du monolithe modulaire (V1) aux microservices | [ADR-001](ADR-001-microservices.md) |
| 002 | Une base PostgreSQL dédiée par microservice | [ADR-002](ADR-002-base-par-service.md) |
| 003 | API Gateway : point d'entrée unique sur un réseau privé | [ADR-003](ADR-003-api-gateway.md) |
| 004 | Keycloak et JWT pour l'authentification et les rôles (dont Admin) | [ADR-004](ADR-004-keycloak-jwt.md) |
| 005 | Communication : HTTP synchrone + événements RabbitMQ (outbox) | [ADR-005](ADR-005-communication.md) |
| 006 | Nouveau microservice PMS (Property Management System) | [ADR-006](ADR-006-pms.md) |
| 007 | Stack technique : Node.js/TypeScript, Fastify, Docker Compose, k6 | [ADR-007](ADR-007-stack.md) |
