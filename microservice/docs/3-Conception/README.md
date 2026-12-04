# 3 · Conception : Réservio V2

## 3.1 Arborescence du code (dossier `microservice/`)

```
microservice/
├── docker-compose.yml          18 conteneurs, réseaux public / prive
├── package.json                dépendances communes des images Node
├── shared/                     noyau commun (aucune donnée métier)
│   ├── kernel.ts               ErreurMetier, dates, montants
│   ├── http.ts                 socle Fastify : erreurs, OpenAPI, /health, identité X-User-*
│   ├── db.ts                   pool PostgreSQL, transactions, migrations au démarrage
│   ├── bus.ts                  RabbitMQ : publier / abonner, rejeu, DLQ
│   ├── appels.ts               HTTP entre services : timeout, retry, disjoncteur
│   └── keycloak.ts             création de comptes à l'inscription
├── gateway/                    API Gateway (Dockerfile, src/server.ts, routes.ts, auth.ts)
├── services/<service>/         ×7 : catalogue, clients, partenaires, reservation, paiement, notifications, pms
│   ├── Dockerfile
│   ├── sql/                    schéma + fonctions + données de démo de SA base
│   └── src/
│       ├── server.ts           démarrage : migrations, abonnements, health
│       ├── controller.ts       LE controller : routes HTTP du service
│       ├── domaine.ts          règles métier (services qui en ont besoin)
│       └── repository.ts       seul code qui touche la base
├── keycloak/realm-reservio.json  realm, rôles, clients OIDC, comptes de démo
├── frontend/                   Next.js (écrans V1 + PMS + Administration)
├── load-tests/                 k6 : benchmark.js, rate-limit.js
├── postman/                    collection de démo (45 requêtes, 60 assertions)
└── docs/                       1-ADR, 2-Diagrammes, 3-Conception
```

## 3.2 Catalogue des routes (via http://localhost:8000)

Légende accès : 🌐 public · 👤 client · 🏠 partenaire · 🛡️ admin.

| Service | Méthode | Route | Accès |
|---|---|---|---|
| gateway | POST | `/api/auth/connexion` · `/api/auth/rafraichir` · `/api/auth/deconnexion` | 🌐 |
| gateway | GET | `/api/auth/session` · `/health` · `/docs` | 🌐 |
| catalogue | GET | `/api/offres?ville=&type=` · `/api/offres/{id}` | 🌐 |
| catalogue | GET / POST / DELETE | `/api/offres/mes-offres` · `/api/offres` · `/api/offres/{id}` | 🏠 |
| catalogue | GET / PATCH | `/api/admin/offres` · `/api/admin/offres/{id}` `{ suspendue }` | 🛡️ |
| clients | POST | `/api/clients/inscription` | 🌐 |
| clients | GET | `/api/clients/moi` | 👤 |
| clients | GET / POST | `/api/admin/clients` · `/api/admin/clients/purge-rgpd` | 🛡️ |
| partenaires | POST / GET | `/api/partenaires/inscription` · `/api/partenaires` | 🌐 |
| partenaires | GET | `/api/partenaires/moi` | 🏠 |
| partenaires | GET / PATCH | `/api/admin/partenaires` · `/api/admin/partenaires/{id}` `{ tauxCommission }` | 🛡️ |
| reservation | POST | `/api/reservations` `{ offreId, dateDebut, dateFin? }` | 👤 |
| reservation | GET | `/api/reservations/mes-reservations` · `/api/reservations/{id}` | 👤 |
| reservation | POST | `/api/reservations/{id}/paiement` (200 / 402) · `/api/reservations/{id}/annulation` | 👤 |
| reservation | GET | `/api/admin/reservations?statut=` · `/api/admin/statistiques` | 🛡️ |
| paiement | GET | `/api/paiements/reversements` | 🏠 |
| paiement | GET / POST | `/api/admin/transactions` · `/api/admin/reversements` · `/api/admin/reversements/{id}/virement` | 🛡️ |
| notifications | GET | `/api/notifications/mes-messages` | 👤 |
| notifications | GET | `/api/admin/notifications` | 🛡️ |
| pms | GET | `/api/pms/tableau-de-bord` · `/api/pms/planning?du=&au=` | 🏠 |
| pms | POST / DELETE | `/api/pms/fermetures` · `/api/pms/fermetures/{id}` | 🏠 |
| pms | POST | `/api/pms/sejours/{reservationId}/arrivee` · `/depart` | 🏠 |
| pms | GET | `/api/admin/pms/sejours` · `/api/admin/pms/fermetures` | 🛡️ |

Routes **internes** (réseau privé, refusées par la passerelle) : `GET /internal/clients/{id}`, `GET /internal/partenaires/{id}`, `POST /internal/paiements`, `POST /internal/remboursements`, `GET /internal/disponibilite`.

Format d'erreur unique : `{ "erreur": { "code": "DATES_INDISPONIBLES", "message": "…" } }` (400, 401, 402, 403, 404, 409, 429, 503).

## 3.3 Catalogue des événements

| Événement | Émetteur | Contenu | Abonnés |
|---|---|---|---|
| `ReservationConfirmee` | reservation (outbox) | reservationId, clientId, offreId, partenaireId, offreTitre, ville, dateDebut, dateFin, montantTotal | paiement, clients, notifications, pms |
| `ReservationAnnulee` | reservation (outbox) | reservationId, clientId, partenaireId, offreId, offreTitre, etaitPayee, montantTotal, penalite, montantRembourse, dernierSejourClient | paiement, clients, notifications, pms |

Chaque message porte `id` (identifiant de la ligne d'outbox), `type` et `occurredAt`.

## 3.4 Données (une base par service)

| Base | Tables | Points clés |
|---|---|---|
| catalogue_db | `catalogue.offres` | `suspendue_par_admin` (nouveau), index `(ville, actif)` |
| clients_db | `clients.utilisateurs` | `id` = sub Keycloak ; fonctions `enregistrer_sejour`, `purger_clients_inactifs` (R7) |
| partenaires_db | `partenaires.comptes` | `id` = sub Keycloak ; `taux_commission` (R5), IBAN masqué (R6) |
| reservation_db | `reservations`, `nuitees_bloquees`, `outbox` | `UNIQUE (offre_id, date_nuit)` (R1) ; copie titre/ville/partenaire de l'offre |
| paiement_db | `transactions`, `reversements_partenaires` | `reservation_id UNIQUE` ; `montant_rembourse` (nouveau) |
| notifications_db | `historique_envois` | `evenement_id` : un événement rejoué n'envoie pas deux emails |
| pms_db | `sejours`, `fermetures` | statut `PREVU → ARRIVE → PARTI` / `ANNULE` |

## 3.5 Règles métier : où elles vivent en V2

| Règle | Service | Mise en œuvre |
|---|---|---|
| R1 une nuit réservée une fois | reservation | contrainte UNIQUE + fonction SQL transactionnelle (inchangé V1) |
| R2 expiration 15 min | reservation | `expirer_reservations()` avant chaque opération + tâche toutes les 30 s |
| R3 prix figé | reservation | prix lu chez Catalogue puis copié à la création |
| R4 pénalités 0 / 50 / 100 % | reservation (calcul) + paiement (remboursement) | `annuler_reservation()` puis événement `ReservationAnnulee` |
| R5 commission, virement J+2 | paiement (+ partenaires pour le taux) | à `ReservationConfirmee` ; recalcul à l'annulation |
| R6 aucune donnée de carte | paiement | seule `reference_externe_psp` est stockée |
| R7 purge RGPD 3 ans | clients | tâche quotidienne + bouton admin |
| *Nouvelle* fermeture partenaire | pms + reservation | `GET /internal/disponibilite` avant la création |
| *Nouvelle* modération | catalogue | offre suspendue = non réservable, absente du catalogue public |

## 3.6 Sécurité (synthèse)

1. Seuls le front (3000), la passerelle (8000), Keycloak (8080) et les outils de démo sont publiés ; services et bases sont sur un réseau `internal`.
2. JWT RS256 vérifié par la passerelle (JWKS) ; rôles `client`, `partenaire`, `admin`.
3. Les services ne font confiance aux en-têtes `X-User-*` que s'ils sont accompagnés du secret de la passerelle (`GATEWAY_SECRET`) ; la passerelle efface ceux envoyés par le client.
4. Contrôle d'appartenance dans les services (une réservation n'est visible que par son client ou un admin).
5. Rate limiting 300 req/min/IP, 10 connexions/min/IP.
6. Validation des entrées par JSON Schema sur chaque route (400 `PARAMETRE_INVALIDE`).
7. Les mots de passe ne passent jamais par les bases des services : ils sont uniquement dans Keycloak.

## 3.7 Test de charge (k6)

`docker compose --profile outils run --rm k6 run /scripts/benchmark.js` : 50 visiteurs (catalogue), 10 clients connectés, 5 utilisateurs qui créent et annulent des réservations. Seuils : moins de 1 % d'erreurs, p95 catalogue < 500 ms, p95 création de réservation < 1,5 s.

Mesure de référence (poste de développement, durée 20 s) : **2 780 requêtes, 0 % d'erreur, p95 catalogue 5 ms, p95 création de réservation 105 ms**.

`rate-limit.js` : 400 requêtes depuis une seule IP → **300 acceptées, 100 refusées (429)**.

## 3.8 Limites connues et évolutions

- Passerelle et RabbitMQ en une seule instance (à doubler en production).
- Jetons dans `localStorage` et flux *password* : à remplacer par *Authorization Code + PKCE* ou un BFF.
- Pas de traçage distribué (OpenTelemetry) ; le `X-Request-Id` permet de suivre une requête dans les journaux (`docker compose logs`).
- Reprise des données de la V1 (Supabase) non automatisée : la V2 démarre avec les données de démo.
