# ADR-005 · Communication : HTTP synchrone + événements RabbitMQ (outbox)

## Contexte
La V1 reliait les modules de trois façons : appels d'interface, un port (`PaiementPort`) et des événements en mémoire (`ReservationConfirmee`, `ReservationAnnulee`). Ces trois liens doivent maintenant traverser le réseau.

## Décision
**1. HTTP synchrone (réseau privé) quand l'appelant a besoin de la réponse tout de suite :**

| Appelant → appelé | Route interne | Pourquoi synchrone |
|---|---|---|
| Réservation → Catalogue | `GET /offres/{id}` | prix et disponibilité de l'offre avant de créer (R3) |
| Réservation → PMS | `GET /internal/disponibilite` | dates fermées par le partenaire |
| Réservation → Paiement | `POST /internal/paiements` | le client attend « payé » ou « refusé (402) » |
| Réservation → Paiement | `POST /internal/remboursements` | cas rares : paiement arrivé après l'expiration |
| Paiement → Partenaires | `GET /internal/partenaires/{id}` | taux de commission (R5) |
| Notifications → Clients | `GET /internal/clients/{id}` | email du destinataire |
| PMS → Catalogue | `GET /offres/{id}` | vérifier que l'offre appartient au partenaire |

Client HTTP commun (`shared/appels.ts`) : délai maximal (5 s), un nouvel essai pour les lectures, et un **disjoncteur** (*circuit breaker*) qui coupe les appels pendant 15 s après 5 échecs consécutifs (503 immédiat plutôt que d'empiler des requêtes en attente).

**2. Événements asynchrones (RabbitMQ) quand l'émetteur n'a pas besoin d'attendre :**
- Échange `reservio.evenements` (type *topic*, durable). Une **file durable par service abonné** : `paiement.evenements`, `clients.evenements`, `notifications.evenements`, `pms.evenements`.
- `ReservationConfirmee` → Paiement (planifie le reversement), Clients (dernier séjour, R7), Notifications (email), PMS (planning).
- `ReservationAnnulee` → **Paiement (remboursement total moins la pénalité R4, recalcul du reversement)**, Clients, Notifications, PMS.
- Échec de traitement : rejoué 5 fois avec un délai croissant, puis envoyé dans la file des lettres mortes `reservio.dlq`. Traitements **idempotents** (`ON CONFLICT DO NOTHING`, contrôle de l'identifiant d'événement) : un message rejoué ne double rien.

**3. Transactional outbox (Réservation)** : l'événement est écrit dans la table `reservation.outbox` **dans la même transaction SQL** que le changement de statut. Un relais (toutes les 500 ms, `FOR UPDATE SKIP LOCKED`) le publie sur RabbitMQ, puis le marque comme publié.

## Conséquences
- ✅ Corrige la limite n° 1 de la V1 : un arrêt du service entre la confirmation et la publication ne perd plus l'événement (il reste dans l'outbox) ; un abonné arrêté retrouve ses messages dans sa file.
- ✅ L'annulation devient atomique côté Réservation ; le remboursement suit de façon fiable (au moins une fois, de manière idempotente).
- ❌ Cohérence **à terme** : juste après le paiement, la notification et le reversement apparaissent quelques centaines de millisecondes plus tard.
- ❌ Le paiement reste synchrone : si Paiement est arrêté, on ne peut plus payer (503), mais on peut toujours rechercher et réserver.
- ❌ Si le PMS est arrêté, la création de réservation renvoie 503 : on a choisi de ne pas réserver des dates sans savoir si le partenaire les a fermées.
- L'ordre des messages est garanti par file (`prefetch = 1`), donc Confirmée est traité avant Annulée pour une même réservation.
