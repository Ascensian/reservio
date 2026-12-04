# ADR-002 · Une base PostgreSQL dédiée par microservice

## Contexte
En V1, les six schémas vivaient dans **une seule** base Supabase. L'isolation reposait sur une convention (chaque module n'appelle que `db("<son schéma>")`), qu'un développeur pouvait contourner. Le cahier des charges V2 demande **une base dédiée par service** (*database per service*).

## Décision
- Un conteneur `postgres:17-alpine` par service (`catalogue-db`, `reservation-db`…), avec son propre volume Docker.
- Chaque service ne connaît que **sa** chaîne de connexion (`DATABASE_URL`) : il est techniquement impossible de lire la base d'un autre service.
- Chaque service applique ses scripts SQL au démarrage (`sql/*.sql`, idempotents, sous verrou consultatif `pg_advisory_lock` pour supporter plusieurs réplicas). Les fonctions métier de la V1 (`creer_reservation`, `annuler_reservation`, `expirer_reservations`, `purger_clients_inactifs`…) sont reprises telles quelles.
- Quand un service a besoin d'une donnée d'un autre domaine, il la **copie** au moment où il la reçoit (*data duplication by design*) :
  - Réservation copie le titre, la ville, le type et le partenaire de l'offre à la création (la règle R3 « prix figé » copiait déjà le prix) ;
  - le PMS garde sa propre liste de séjours, alimentée par les événements.
- Aucune clé étrangère entre services (déjà vrai en V1 entre schémas).

## Pourquoi pas Supabase ?
La démo doit tourner sans Internet sur Docker Desktop, et Supabase est une base unique hébergée. PostgreSQL reste le même moteur : le SQL de la V1 a été repris presque sans modification (les `GRANT`/RLS propres à Supabase ne sont plus nécessaires : seule l'application du service a le mot de passe de sa base, et le réseau des bases est privé).

## Conséquences
- ✅ Isolation réelle des données ; un schéma peut évoluer sans coordination.
- ✅ La règle R1 (une nuit réservée une seule fois) reste garantie **par la base** (`UNIQUE (offre_id, date_nuit)`) : ce point critique n'est pas devenu distribué.
- ❌ Données dupliquées : un titre d'offre modifié après réservation n'est pas répercuté (acceptable : c'est l'état au moment de la réservation, comme le prix figé).
- ❌ Reporting transverse plus difficile : l'administration interroge chaque service et l'agrégation se fait côté front.
- Visualisation des données pendant la démo : **Adminer** (http://localhost:8081), un serveur par base.
