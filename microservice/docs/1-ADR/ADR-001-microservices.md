# ADR-001 · Passer du monolithe modulaire aux microservices

## Contexte
La V1 est un **monolithe modulaire** Next.js : six modules (Catalogue, Clients, Partenaires, Réservation, Paiement, Notifications) dans un seul processus, avec un schéma PostgreSQL par module dans une base Supabase unique. Les frontières étaient déjà nettes (règle du jour 5 : pas d'accès aux tables ni aux classes internes d'un autre module, ESLint le vérifie).

Limites constatées en V1 :
- un seul déploiement : une erreur dans un module arrête toute l'application ;
- impossible de dimensionner séparément la recherche (lecture intensive, ratio 100:1) et la réservation (écritures, contrainte d'unicité) ;
- les événements sont traités en mémoire, dans la même requête : un arrêt du serveur fait perdre un reversement (limite documentée en V1).

## Décision
Découper la logique métier en **7 microservices** qui reprennent les modules de la V1, plus un nouveau service PMS ([ADR-006](ADR-006-pms.md)) :

| Service | Responsabilité | Base dédiée |
|---|---|---|
| catalogue | recherche et publication des offres, modération | catalogue_db |
| clients | comptes voyageurs, R7 (purge RGPD) | clients_db |
| partenaires | comptes partenaires, taux de commission (R5) | partenaires_db |
| reservation | cœur métier : R1 à R4, outbox d'événements | reservation_db |
| paiement | transactions, remboursements, reversements (R5, R6) | paiement_db |
| notifications | emails de confirmation et d'annulation | notifications_db |
| pms | planning partenaire, fermetures, arrivées et départs | pms_db |

Chaque service a **un controller** (`src/controller.ts`), **un Dockerfile** et **une base de données** dédiée. Le code V2 est isolé dans le dossier `microservice/` ; la V1 (`reservio-project/`) reste intacte.

## Conséquences
- ✅ Déploiement, redémarrage et mise à l'échelle par service (`docker compose up -d --scale catalogue=3` est possible derrière un équilibreur).
- ✅ Une panne est isolée : si Notifications tombe, la réservation et le paiement continuent ; les messages attendent dans RabbitMQ.
- ❌ Plus de pièces mobiles (18 conteneurs) : il faut le health check agrégé, les journaux par service, l'orchestration Docker Compose.
- ❌ Les jointures entre domaines deviennent des appels réseau ou des copies locales de données (voir [ADR-002](ADR-002-base-par-service.md)).
- ❌ Les transactions distribuées n'existent plus : la cohérence entre services est **à terme** (événements), sauf pour le paiement, qui reste synchrone.
