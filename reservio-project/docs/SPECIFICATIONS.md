# Réservio V1 : spécifications

Plateforme de réservation de séjours : hébergements et activités. Le backend est une application **Next.js** qui expose une **API REST** ; le front responsive (React, dossier `app/client`) est dans le même projet et passe uniquement par cette API (voir `docs/API.md`). Les données sont stockées dans **Supabase (PostgreSQL)**.

L'architecture suit la **vue logique C4 niveau 3** : six modules dans une seule application (monolithe modulaire).

> **Règle du jour 5 :** aucun module n'accède aux tables ni aux classes internes d'un autre.
> - En base : **un schéma PostgreSQL par module**, sans clé étrangère entre schémas.
> - Dans le code : `modules/<module>/internal.ts` est privé, `index.ts` est l'interface publique. Une règle ESLint bloque tout import interdit, et seul `modules/shared/db.ts` peut importer le client Supabase.

## 1. Règles métier

| Règle | Énoncé | Où elle est appliquée |
|---|---|---|
| **R1** | Une offre ne peut être réservée qu'une fois par nuit | `reservation.nuitees_bloquees` avec `UNIQUE (offre_id, date_nuit)`, remplie dans la même transaction que la réservation (`reservation.creer_reservation`) |
| **R2** | Une réservation non payée expire 15 min après sa création | `expire_le` ; `reservation.expirer_reservations()` passe le statut à `EXPIREE` et libère les nuits. Appelée avant chaque création, paiement et lecture et chaque minute par pg_cron |
| **R3** | Le prix est copié et figé au moment de la demande | `prix_unitaire_fige` et `montant_total` calculés à la création |
| **R4** | Annulation : pénalité de 0 % plus de 48 h avant le début, 50 % à moins de 48 h | `reservation.annuler_reservation()` (début = `date_debut` à 00 h 00, heure de Paris) |
| **R5** | Commission de 15 %, reversement au partenaire à J+2 | `paiement.reversements_partenaires`, planifié à la confirmation : `date_fin + 2 jours`, taux lu dans `partenaires.comptes.taux_commission` |
| **R6** | Aucune donnée de carte bancaire stockée | seule la référence du prestataire (`reference_externe_psp`) est enregistrée ; IBAN masqué |
| **R7** | Purge RGPD 3 ans après le dernier séjour | `clients.dernier_sejour_le` mis à jour à chaque confirmation et recalculé à chaque annulation ; `clients.purger_clients_inactifs()` **anonymise** les clients (l'id est conservé) et supprime leur identifiant de connexion, chaque nuit via pg_cron (`003_purge_rgpd.sql`) |

## 2. Vue logique et flux

| Lien | Type | Contrat (code) |
|---|---|---|
| Partenaires ⇢ Catalogue, Réservation | événement | `OffrePubliee`, `OffreRetiree` : chacun garde sa copie des offres |
| Réservation ⇢ Catalogue | événement | `NuiteesBloquees`, `NuiteesLiberees`, `NuiteesSynchronisees` : recherche par dates |
| Réservation → Paiement | via un port | `PaiementPort` (défini par Réservation, implémenté par Paiement) |
| Réservation ⇢ Notifications, Paiement, Clients | événement | `ReservationConfirmee`, `ReservationAnnulee`, `ReservationExpiree` |
| Paiement → Partenaires | appel d'interface *(ajout)* | `partenaires.lireTauxCommission()` (R5) |
| Notifications → Clients | appel d'interface *(ajout)* | `clients.lireClient()` : l'email du destinataire |
| Paiement → Prestataire de paiement | port sortant | `PrestatairePaiementGateway` (simulé en V1) |
| Notifications → Messagerie (Brevo) | port sortant | `MessageriePort` (simulé en V1) |

**Événements (outbox).** Des triggers SQL écrivent chaque événement dans `partenaires.outbox` ou `reservation.outbox`, dans la même transaction que la donnée (`005_outbox_evenements.sql`). `modules/shared/outbox.ts` les livre juste après la requête, puis toutes les 10 s pour ce qui reste : aux modules et, si `KAFKA_BROKERS` est défini, à Kafka pour le service Catalogue. Un événement peut être livré deux fois : chaque abonné est idempotent. Un échec est réessayé sans fin, et retient les événements suivants qui ont la même clé (même offre ou même client) pour garder l'ordre.

Les deux liens marqués *(ajout)* ne figurent pas sur le schéma V1. Ils découlent de `message.txt` : le taux de commission appartient à Partenaires, et l'historique des envois ne stocke que `destinataire_id`, pas l'email.

## 3. Modules

### Catalogue (`catalogue.offres`, `catalogue.nuitees_prises`)
Recherche par mots, ville, type, prix et dates. Ses tables sont des copies, écrites seulement par les événements. Le service `services/catalogue` fait le même travail sur Elasticsearch ; ce module le remplace s'il est en panne, ou sans Docker.

### Partenaires (`partenaires.comptes`, `partenaires.offres`)
Propriétaire des offres : `HEBERGEMENT` (prix par nuit) ou `ACTIVITE` (prix par unité). Une offre retirée passe à `actif = false` (elle n'est jamais supprimée, pour l'historique).
Inscription avec raison sociale, email unique et IBAN (stocké masqué : `FR76 **** 1234`). Taux de commission de 15 % par défaut (R5). `auth_user_id` relie le compte à son identifiant Supabase Auth (`004_authentification.sql`).

### Clients (`clients.utilisateurs`)
Inscription avec email unique, nom et téléphone. `auth_user_id` relie le profil à son identifiant Supabase Auth. Gestion de R7 (voir le tableau des règles).

### Réservation (`reservation.reservations`, `reservation.nuitees_bloquees`, `reservation.offres`) : cœur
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
- **Remboursement** : déclenché par `ReservationAnnulee`, et par `ReservationExpiree` si un paiement a été pris sans confirmation.
- **Annulation** (R4 + R5) : sans pénalité, le reversement est supprimé. Avec pénalité, il est recalculé sur la pénalité (le partenaire reçoit 85 % des 50 %).

### Notifications (`notifications.historique_envois`)
- Écoute `ReservationConfirmee` et `ReservationAnnulee`, lit l'email du client et envoie par email (Brevo, simulé en V1).
- Chaque envoi est journalisé (`ENVOYE` ou `ECHEC`). Un échec ne bloque jamais la réservation.

## 4. Exigences non fonctionnelles
| Exigence | Réponse V1 |
|---|---|
| Unicité stricte des réservations (R1) | contrainte UNIQUE en base, transaction SQL : aucune double réservation, même avec deux requêtes simultanées |
| Recherche rapide (lectures 100:1, p95 < 2 s) | index `(ville, actif)`, ou Elasticsearch avec la gateway |
| Sécurité | RLS activé sans aucune policy ; seule la clé secrète du serveur (service_role) accède aux données. Le front n'a jamais accès direct à la base |
| Authentification et droits d'accès | Supabase Auth (email et mot de passe), session en cookies `httpOnly`. `modules/shared/auth.ts` ne connaît que les identifiants ; chaque route privée vérifie le compte connecté (`api/_lib/session.ts`) |
| Remplaçabilité des systèmes externes | adaptateurs câblés dans `modules/bootstrap.ts` (Stripe et Brevo à brancher) |

## 5. Limites connues de la V1
- Les copies des offres et des disponibilités peuvent avoir un léger retard (cohérence à terme). Une offre retirée peut donc encore être réservée pendant ce délai.
- Les événements sont livrés par l'application : si elle est arrêtée, ils attendent son redémarrage.
- L'email n'est pas vérifié à l'inscription et il n'y a pas de « mot de passe oublié » : il faut d'abord une vraie messagerie. Un administrateur peut changer un mot de passe avec `scripts/creer-identifiant.mjs`.
- Un identifiant correspond à un seul profil : pour être client et partenaire, il faut deux emails.
- Le statut `REMBOURSE` couvre aussi les remboursements partiels (le schéma n'a pas de statut dédié).
