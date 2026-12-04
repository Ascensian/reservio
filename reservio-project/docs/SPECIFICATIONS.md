# Réservio V1 : spécifications

Plateforme de réservation de séjours : hébergements et activités. Le front, l’API REST et le microservice Catalogue sont trois applications **Next.js** indépendantes, dans `apps/client`, `apps/server` et `apps/catalogue`. Le client communique avec l’API (voir `docs/API.md`), qui délègue le catalogue au microservice. Les contrats HTTP sont partagés depuis `packages/contracts`. Les autres modules utilisent **Supabase (PostgreSQL)** ; Catalogue possède une base PostgreSQL dédiée.

L'architecture conserve un monolithe modulaire pour les modules métier hors Catalogue et extrait Catalogue comme premier microservice.

> - Aucun module ne lit les tables ni les classes internes d'un autre.
> - Les modules monolithiques utilisent un schéma Supabase par module, sans clé étrangère entre schémas. Le microservice Catalogue possède sa propre base PostgreSQL.
> - Dans le code : `modules/<module>/internal.ts` est privé et `index.ts` est l'interface publique. L’API appelle Catalogue par HTTP avec un jeton interservices ; aucune connexion directe à sa base.

## 1. Règles métier

| Règle | Énoncé | Où elle est appliquée |
|---|---|---|
| **R1** | Une offre ne peut être réservée qu'une fois par nuit | `reservation.nuitees_bloquees` avec `UNIQUE (offre_id, date_nuit)`, remplie dans la même transaction que la réservation (`reservation.creer_reservation`) |
| **R2** | Une réservation non payée expire 15 min après sa création | `expire_le` ; `reservation.expirer_reservations()` passe le statut à `EXPIREE` et libère les nuits. Appelée avant chaque création, paiement et lecture (et en option par pg_cron) |
| **R3** | Le prix est copié et figé au moment de la demande | `prix_unitaire_fige` et `montant_total` calculés à la création |
| **R4** | Annulation payée : 0 % à plus de 48 h, 50 % de 48 h à plus de 24 h, 100 % à 24 h ou moins ; sans pénalité en attente de paiement | `reservation.annuler_reservation()` (début = `date_debut` à 00 h 00, heure de Paris ; annulation refusée dès le début) |
| **R5** | Commission de 15 %, reversement au partenaire à J+2 | `paiement.reversements_partenaires`, planifié à la confirmation : `date_fin + 2 jours`, taux lu dans `partenaires.comptes.taux_commission` |
| **R6** | Aucune donnée de carte bancaire stockée | seule la référence du prestataire (`reference_externe_psp`) est enregistrée ; IBAN masqué |
| **R7** | Purge RGPD 3 ans après le dernier séjour | `clients.dernier_sejour_le` mis à jour à chaque confirmation et recalculé à chaque annulation ; `clients.purger_clients_inactifs()` **anonymise** les clients (l'id est conservé), chaque nuit via pg_cron (`003_purge_rgpd.sql`) |

## 2. Vue logique et flux

| Lien | Type | Contrat (code) |
|---|---|---|
| API / Partenaires → Catalogue | HTTP interservices | Routes `/api/offres` et `/api/partenaires/{id}/offres`, authentifiées par `CATALOGUE_SERVICE_TOKEN` |
| Réservation → Catalogue | client HTTP interne | `catalogue.lireOffreReservable()` |
| Réservation → Paiement | via un port | `PaiementPort` (défini par Réservation, implémenté par Paiement) |
| Réservation ⇢ Notifications, Paiement, Clients | événement | `ReservationConfirmee`, `ReservationAnnulee` |
| Paiement → Partenaires | appel d'interface *(ajout)* | `partenaires.lireTauxCommission()` (R5) |
| Notifications → Clients | appel d'interface *(ajout)* | `clients.lireClient()` : l'email du destinataire |
| Paiement → Prestataire de paiement | port sortant | `PrestatairePaiementGateway` (simulé en V1) |
| Notifications → Messagerie (Brevo) | port sortant | `MessageriePort` (simulé en V1) |

Les deux liens marqués *(ajout)* ne figurent pas sur le schéma V1. Ils découlent de `message.txt` : le taux de commission appartient à Partenaires, et l'historique des envois ne stocke que `destinataire_id`, pas l'email.

## 3. Modules

### Catalogue (`apps/catalogue`, PostgreSQL dédié)
Offres de type `HEBERGEMENT` (prix par nuit) ou `ACTIVITE` (prix par unité). Une offre retirée passe à `actif = false` (elle n'est jamais supprimée, pour l'historique). Recherche par ville et par type. Le schéma est défini dans `apps/catalogue/database/init.sql`, et les offres de démonstration dans `apps/catalogue/database/seed-demo.sql`; Compose les applique à la première initialisation du conteneur `catalogue-db`.

### Partenaires (`partenaires.comptes`)
Inscription avec raison sociale, email unique et IBAN (stocké masqué : `FR76 **** 1234`). Publication et retrait d'offres via le Catalogue. Taux de commission de 15 % par défaut (R5).

### Clients (`clients.utilisateurs`)
Inscription avec email unique, nom et téléphone. `auth_user_id` est prévu pour Supabase Auth, mais pas utilisé en V1. Gestion de R7 (voir le tableau des règles).

### Réservation (`reservation.reservations`, `reservation.nuitees_bloquees`) : cœur
```
EN_ATTENTE ──paiement réussi──▶ CONFIRMEE ──annulation──▶ ANNULEE
    │ └────annulation─────────────────────────────────────▶ ANNULEE
    └──15 min sans paiement──▶ EXPIREE
```
- **Hébergement** : de 1 à 30 nuits. **Activité** : un seul jour (`date_fin = date_debut + 1`), bloqué comme une nuit.
- Date de début : aujourd'hui ou plus tard (heure de Paris).
- Un paiement refusé laisse la réservation `EN_ATTENTE` : le client peut réessayer jusqu'à l'expiration.
- Si la réservation expire pendant le paiement, le client est remboursé intégralement.
- Si la connexion est coupée pendant la confirmation, le statut réel est relu avant tout remboursement. Relancer le paiement reprend la confirmation sans débiter deux fois.

### Paiement (`paiement.transactions`, `paiement.reversements_partenaires`)
- Une transaction par réservation (`reservation_id UNIQUE`). Une tentative en échec est réutilisée pour le nouvel essai.
- Statuts : `EN_COURS` → `SUCCES` ou `ECHEC` ; `REMBOURSE` après une annulation (remboursement total ou partiel).
- **Reversement** (R5) : à la confirmation, montant brut = montant total, commission = 15 %, net = 85 %, virement prévu à `date_fin + 2`.
- **Annulation** (R4 + R5) : sans pénalité, le reversement est supprimé. Avec pénalité, il est recalculé sur la pénalité (le partenaire reçoit 85 % de celle-ci).

### Notifications (`notifications.historique_envois`)
- Écoute `ReservationConfirmee` et `ReservationAnnulee`, lit l'email du client et envoie par email (Brevo, simulé en V1).
- Chaque envoi est journalisé (`ENVOYE` ou `ECHEC`). Un échec ne bloque jamais la réservation.

## 4. Exigences non fonctionnelles
| Exigence | Réponse V1 |
|---|---|
| Unicité stricte des réservations (R1) | contrainte UNIQUE en base, transaction SQL : aucune double réservation, même avec deux requêtes simultanées |
| Recherche rapide (lectures 100:1, p95 < 2 s) | index `(ville, actif)` |
| Sécurité | Supabase : RLS activé sans policy ; seul le serveur accède aux données. Catalogue : base privée, API protégée par `CATALOGUE_SERVICE_TOKEN`. Le client n'accède jamais directement aux bases |
| Remplaçabilité des systèmes externes | adaptateurs câblés dans `modules/bootstrap.ts` (Stripe et Brevo à brancher) |

## 5. Limites connues de la V1
- Les événements sont traités **en mémoire, dans la même requête** : si le serveur s'arrête entre la confirmation et la planification du reversement, celui-ci est perdu. Évolution prévue : table *outbox*.
- Si la base reste injoignable après un paiement et que le client ne relance jamais, la réservation expire sans remboursement automatique. Évolution prévue : tâche de rapprochement.
- Pas d'authentification (connexion de démonstration par email, sans mot de passe) : n'importe quel appelant peut agir pour n'importe quel `clientId`.
- Le statut `REMBOURSE` couvre aussi les remboursements partiels et les annulations sans remboursement (le schéma n'a pas de statut dédié).
