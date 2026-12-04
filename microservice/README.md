# Réservio V2 : architecture microservices

La V2 de Réservio découpe le monolithe modulaire de la V1 (`../reservio-project`, inchangé) en **7 microservices**, chacun avec **un controller, un Dockerfile et une base PostgreSQL dédiée**. Une **API Gateway** est le point d'entrée unique : elle route les requêtes, valide les JWT **Keycloak**, applique le rate limiting et agrège les health checks. Nouveautés métier : le **PMS** (planning partenaire) et le rôle **Admin**.

Documentation, dans l'ordre du dossier : [1 · ADR](docs/1-ADR/README.md) → [2 · Diagrammes](docs/2-Diagrammes/README.md) → [3 · Conception](docs/3-Conception/README.md).

## Démarrer

Prérequis : **Docker Desktop** démarré (prévoir environ 4 Go de RAM pour Docker).

```bash
cd microservice
docker compose up -d --build      # premier lancement : 3 à 5 min
docker compose ps                 # tout doit être « healthy »
```

| URL | Quoi |
|---|---|
| http://localhost:3000 | application (front) |
| http://localhost:8000/docs | Swagger de tous les services, via la passerelle |
| http://localhost:8000/health | santé agrégée |
| http://localhost:8080 | Keycloak (console : `admin` / `admin`) |
| http://localhost:8081 | Adminer : données des bases (serveur `reservation-db`, `catalogue-db`…, utilisateur `reservio`, mot de passe `reservio`, base = nom du service) |
| http://localhost:15672 | RabbitMQ (`reservio` / `reservio`) : files et événements |

Comptes de démo (mot de passe **`Reservio123!`**) :

| Rôle | Email |
|---|---|
| admin | admin@reservio.fr |
| client | camille.martin@example.com · leo.bernard@example.com |
| partenaire | contact@gites-vercors.example · resa@breizh-aventures.example |

Arrêter : `docker compose down` (garde les données) ; tout remettre à zéro : `docker compose down -v`.

## Déroulé de la démo

1. **Docker Desktop** : le projet `reservio-v2` et ses 18 conteneurs *Up (healthy)*. Montrer que seuls front, passerelle, Keycloak et outils publient un port.
2. **Architecture du code** : `services/<nom>/` = `Dockerfile` + `sql/` (sa base) + `src/controller.ts` ; `gateway/src/routes.ts` (table de routage).
3. **Postman** : importer `postman/Reservio-V2.postman_collection.json`, lancer les dossiers dans l'ordre (ou *Run collection*).
   - dossier 2 : bloqué **sans jeton** (401), **jeton bidon ou falsifié** (401), **mauvais rôle** (403), puis autorisé avec le jeton ;
   - dossiers 3 et 4 : Catalogue et Réservation. Montrer ensuite les lignes dans Adminer (`reservation-db` → `reservation.reservations`, `reservation.outbox`).
4. **Swagger** (http://localhost:8000/docs) : `POST /api/auth/connexion`, copier `accessToken`, **Authorize**, puis tester une route d'un service (sélecteur en haut à droite).
5. **Admin** : dans le code, `exigerRole(req, "admin")` dans les controllers et `/api/admin/*` dans `gateway/src/routes.ts` ; dans l'app, se connecter en admin → onglet **Administration** (santé des services, suspension d'offre, commission, reversements, purge RGPD).
6. **PMS** : se connecter en partenaire → **Planning PMS** (fermer des dates, puis voir un client recevoir 409 sur ces dates).
7. **Test de charge en direct** :
   ```bash
   docker compose --profile outils run --rm k6 run /scripts/benchmark.js        # environ 1 min 30
   docker compose --profile outils run --rm k6 run /scripts/rate-limit.js       # 429 du rate limiting
   ```
   Sous Git Bash, préfixer par `MSYS_NO_PATHCONV=1` pour que `/scripts/...` ne soit pas converti en chemin Windows.

## Développer

```bash
npm install && npm run typecheck                 # vérifie les types de la passerelle et des services
docker compose up -d --build reservation         # reconstruire un seul service
docker compose logs -f api-gateway reservation   # suivre les journaux (X-Request-Id dans chaque ligne)
cd frontend && npm install && npm run dev        # front en local (GATEWAY_URL=http://localhost:8000 par défaut)
```

Variables modifiables (fichier `.env` à côté de `docker-compose.yml`, voir `.env.example`) : mots de passe, `GATEWAY_SECRET`, `RATE_LIMIT_MAX`, `RATE_LIMIT_LOGIN_MAX`. Les valeurs par défaut sont faites pour la démo locale uniquement.
