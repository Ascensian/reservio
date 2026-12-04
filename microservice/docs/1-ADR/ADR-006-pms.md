# ADR-006 · Nouveau microservice PMS (Property Management System)

## Contexte
Conseil de l'enseignant : intégrer un **PMS**, l'outil de gestion quotidienne d'un hébergeur (planning d'occupation, fermetures, arrivées et départs). En V1, un partenaire ne pouvait que publier ou retirer une offre ; rien ne l'empêchait de recevoir une réservation pendant des travaux.

## Décision
Créer un service `pms` avec sa base `pms_db` :

| Fonction | Route (rôle partenaire) | Détail |
|---|---|---|
| Tableau de bord | `GET /api/pms/tableau-de-bord` | arrivées et départs du jour, séjours en cours, nuits réservées et CA à 30 jours |
| Planning | `GET /api/pms/planning?du&au` | séjours et fermetures sur une période |
| Fermer des dates | `POST /api/pms/fermetures` | refusé (409 `SEJOURS_EXISTANTS`) si un séjour confirmé chevauche ces dates |
| Rouvrir | `DELETE /api/pms/fermetures/{id}` | |
| Check-in / check-out | `POST /api/pms/sejours/{id}/arrivee` puis `/depart` | `PREVU → ARRIVE → PARTI` ; arrivée possible à partir du premier jour |

Intégration :
- **Événements** : `ReservationConfirmee` ajoute un séjour `PREVU` ; `ReservationAnnulee` le passe à `ANNULE`.
- **Appel synchrone** : avant de créer une réservation, Réservation demande au PMS si les dates sont ouvertes (`GET /internal/disponibilite`). Une fermeture renvoie 409 `DATES_INDISPONIBLES` avec le motif.
- Une fermeture de démonstration existe : chalet du 1er au 8 mars 2027, « Travaux de rénovation ».

## Conséquences
- ✅ Nouvelle valeur métier pour les partenaires, démontrable dans l'application (onglet **Planning PMS**) et dans Postman.
- ✅ Illustre les deux styles de communication ([ADR-005](ADR-005-communication.md)).
- ❌ Fenêtre de concurrence : une réservation EN_ATTENTE (pas encore confirmée) n'est pas connue du PMS ; une fermeture créée à ce moment-là ne la bloque pas. La nuit reste protégée contre la double réservation (R1, dans reservation_db).
- Évolution possible : connecteurs vers des PMS du marché (channel manager, iCal) dans ce même service, sans toucher aux autres.
