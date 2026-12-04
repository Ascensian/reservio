# 2 · Diagrammes : Réservio V2

Diagrammes en Mermaid (rendus par GitHub et par VS Code avec l'extension *Markdown Preview Mermaid Support*).

## 2.1 Contexte (C4 niveau 1)

```mermaid
flowchart LR
  voyageur([Client voyageur])
  partenaire([Partenaire hébergeur / prestataire])
  admin([Administrateur Réservio])
  reservio[[Réservio V2<br/>plateforme de réservation]]
  psp[(Prestataire de paiement<br/>Stripe — simulé)]
  brevo[(Messagerie Brevo<br/>simulée)]
  voyageur -- recherche, réserve, paie, annule --> reservio
  partenaire -- publie des offres, gère son planning PMS --> reservio
  admin -- modère, supervise, reverse --> reservio
  reservio -- encaisse / rembourse --> psp
  reservio -- emails --> brevo
```

## 2.2 Conteneurs (C4 niveau 2) et réseaux Docker

```mermaid
flowchart TB
  subgraph hote[Poste de démo]
    navigateur[Navigateur]
    postman[Postman / Swagger / k6]
  end

  subgraph public[Réseau Docker « public »]
    front[frontend<br/>Next.js :3000]
    gw[api-gateway<br/>Fastify :8000<br/>routage · JWT · rate limit · health · Swagger]
    kc[keycloak :8080<br/>realm reservio]
    adminer[adminer :8081]
    mqui[rabbitmq UI :15672]
  end

  subgraph prive[Réseau Docker « prive » — internal, aucun port publié]
    cat[catalogue] --- catdb[(catalogue_db)]
    cli[clients] --- clidb[(clients_db)]
    par[partenaires] --- pardb[(partenaires_db)]
    res[reservation] --- resdb[(reservation_db<br/>+ outbox)]
    pai[paiement] --- paidb[(paiement_db)]
    noti[notifications] --- notidb[(notifications_db)]
    pms[pms] --- pmsdb[(pms_db)]
    mq{{RabbitMQ<br/>reservio.evenements}}
  end

  navigateur --> front -- /api/* --> gw
  postman --> gw
  gw -- JWKS --> kc
  gw -- HTTP privé --> cat & cli & par & res & pai & noti & pms
  cli & par -- création de compte --> kc
  res -- outbox --> mq
  mq --> pai & cli & noti & pms
  adminer -.-> catdb & resdb
```

## 2.3 Composants d'un microservice (C4 niveau 3, exemple : Réservation)

```mermaid
flowchart LR
  gw[API Gateway] -->|X-User-*| ctrl[controller.ts<br/>routes + schémas OpenAPI]
  ctrl --> dom[domaine.ts<br/>R1 à R4]
  dom --> repo[repository.ts<br/>SQL]
  repo --> db[(reservation_db<br/>fonctions SQL V1)]
  dom -->|shared/appels.ts<br/>timeout · retry · disjoncteur| cat[catalogue]
  dom --> pmsS[pms]
  dom --> paiS[paiement]
  relais[relais outbox<br/>toutes les 500 ms] --> db
  relais -->|shared/bus.ts| mq{{RabbitMQ}}
```

## 2.4 Séquence : authentification et contrôle d'accès

```mermaid
sequenceDiagram
  autonumber
  actor U as Utilisateur
  participant F as Front / Postman
  participant G as API Gateway
  participant K as Keycloak
  participant S as Microservice
  U->>F: email + mot de passe
  F->>G: POST /api/auth/connexion
  G->>K: token (grant password, client reservio-front)
  K-->>G: access_token JWT (RS256, rôles) + refresh_token
  G-->>F: accessToken, session { id, rôle }
  F->>G: GET /api/reservations/mes-reservations<br/>Authorization: Bearer JWT
  G->>G: rate limit (IP)
  G->>G: vérifie signature (JWKS en cache), iss, exp, rôle
  alt jeton absent / invalide
    G-->>F: 401 NON_CONNECTE / JETON_INVALIDE
  else rôle insuffisant
    G-->>F: 403 ACCES_INTERDIT
  else OK
    G->>S: GET /reservations/mes-reservations<br/>X-User-Id, X-User-Roles, X-Gateway-Secret
    S-->>G: 200 [...]
    G-->>F: 200 [...] + X-Request-Id
  end
```

## 2.5 Séquence : réserver puis payer

```mermaid
sequenceDiagram
  autonumber
  participant G as API Gateway
  participant R as Réservation
  participant C as Catalogue
  participant P as PMS
  participant $ as Paiement
  participant DB as reservation_db
  participant MQ as RabbitMQ
  G->>R: POST /reservations
  R->>C: GET /offres/{id}
  C-->>R: offre (prix, partenaire, réservable)
  R->>P: GET /internal/disponibilite
  P-->>R: disponible ?
  R->>DB: creer_reservation() : prix figé R3 + nuits UNIQUE R1
  R-->>G: 201 EN_ATTENTE (expire dans 15 min, R2)
  G->>R: POST /reservations/{id}/paiement
  R->>$: POST /internal/paiements
  $-->>R: SUCCES (ou ECHEC → 402)
  R->>DB: BEGIN · confirmer · INSERT outbox · COMMIT
  R-->>G: 200 CONFIRMEE
  loop relais outbox (500 ms)
    R->>MQ: publie ReservationConfirmee
  end
  par abonnés
    MQ-->>$: planifier le reversement (R5, J+2)
    MQ-->>P: ajouter le séjour au planning
  and
    MQ-->>Notifications: email de confirmation
    MQ-->>Clients: dernier séjour (R7)
  end
```

## 2.6 Séquence : annulation (saga par chorégraphie)

```mermaid
sequenceDiagram
  autonumber
  participant R as Réservation
  participant MQ as RabbitMQ
  participant $ as Paiement
  participant P as PMS
  participant N as Notifications
  participant Cl as Clients
  R->>R: BEGIN · annuler_reservation() (pénalité R4) · INSERT outbox ReservationAnnulee · COMMIT
  R->>MQ: ReservationAnnulee { montantTotal, penalite, etaitPayee, dernierSejourClient }
  MQ-->>$: rembourse (total − pénalité), recalcule ou supprime le reversement
  MQ-->>P: séjour → ANNULE
  MQ-->>N: email d'annulation
  MQ-->>Cl: dernier séjour recalculé (R7)
```

## 2.7 États

```mermaid
stateDiagram-v2
  direction LR
  state "Réservation" as R {
    [*] --> EN_ATTENTE
    EN_ATTENTE --> CONFIRMEE: paiement réussi
    EN_ATTENTE --> EXPIREE: 15 min sans paiement (R2)
    EN_ATTENTE --> ANNULEE: annulation (sans pénalité)
    CONFIRMEE --> ANNULEE: annulation (R4)
  }
  state "Séjour PMS" as S {
    [*] --> PREVU
    PREVU --> ARRIVE: check-in
    ARRIVE --> PARTI: check-out
    PREVU --> ANNULE: ReservationAnnulee
  }
```

## 2.8 Déploiement (Docker Compose)

```mermaid
flowchart LR
  subgraph docker[Docker Desktop — projet reservio-v2]
    direction TB
    a[1 · bases PostgreSQL ×7 + RabbitMQ + Keycloak<br/>healthchecks]
    b[2 · 7 microservices<br/>attendent leur base healthy, migrent leur SQL]
    c[3 · api-gateway<br/>attend tous les services healthy]
    d[4 · frontend]
    a --> b --> c --> d
  end
```
