# Réservio V1 : spécifications

Plateforme de réservation de séjours (gîtes, chalets, chambres d'hôtel). Ces spécifications suivent la **vue logique C4 niveau 3** : six modules dans **une** application (monolithe modulaire).

> **Règle d'architecture (vérifiée au jour 5) :** aucun module n'accède aux tables ni aux classes internes d'un autre.
> Les modules communiquent uniquement par **appel d'interface**, **via un port** ou par **événement**.

## 1. Acteurs

| Acteur | Description |
|---|---|
| Client (voyageur) | Recherche une offre, réserve un séjour, paie, annule |
| Partenaire (hébergeur) | S'inscrit et publie ses offres de séjour |
| Prestataire de paiement | Système externe qui encaisse et rembourse (ex. Stripe) |
| Messagerie | Système externe qui envoie les emails (ex. Brevo) |

## 2. Vue logique et flux

```
Partenaires ──publie l'offre──▶ Catalogue ◀──lit l'offre── Réservation ──PaiementPort──▶ Paiement ──▶ [Prestataire de paiement]
                                                               │
                                                  ReservationConfirmee (événement)
                                                               ▼
                                                         Notifications ──▶ [Messagerie]
Clients (autonome)
```

| Lien | Type | Contrat (code) |
|---|---|---|
| Partenaires → Catalogue | appel d'interface | `catalogue.publierOffre()` |
| Réservation → Catalogue | appel d'interface | `catalogue.lireOffre()` |
| Réservation → Paiement | via un port | `PaiementPort` (défini par Réservation, implémenté par Paiement) |
| Réservation ⇢ Notifications | événement | `ReservationConfirmee` (+ `ReservationAnnulee`, extension) |
| Paiement → Prestataire | port sortant | `PrestatairePaiementGateway` |
| Notifications → Messagerie | port sortant | `MessageriePort` |

## 3. Modules

### 3.1 Catalogue
**Responsabilité :** référentiel des offres de séjour publiées.

| Cas d'utilisation | Règles |
|---|---|
| Publier une offre (appelé par Partenaires) | titre et ville obligatoires ; prix/nuit > 0 ; capacité 1 à 20 |
| Retirer une offre | seul le partenaire propriétaire peut la retirer ; statut `RETIREE` |
| Rechercher des offres | filtres ville, nombre de voyageurs ; seules les offres `PUBLIEE` |
| Lire une offre (appelé par Réservation) | renvoie `null` si l'offre est retirée ou absente |

**Données :** `Offre(id, partenaireId, titre, ville, description, prixNuitCents, capaciteMax, statut, publieeLe)`.

### 3.2 Partenaires
**Responsabilité :** comptes des hébergeurs.

| Cas d'utilisation | Règles |
|---|---|
| Inscrire un partenaire | raison sociale obligatoire ; email valide ; SIRET de 14 chiffres, unique |
| Publier une offre | le partenaire doit exister ; délègue à `catalogue.publierOffre()` |

**Données :** `Partenaire(id, raisonSociale, email, siret, inscritLe)`.

### 3.3 Clients
**Responsabilité :** comptes des voyageurs.

| Cas d'utilisation | Règles |
|---|---|
| Inscrire un client | prénom, nom obligatoires ; email valide et unique (stocké en minuscules) |
| Consulter un client | — |

**Données :** `Client(id, prenom, nom, email, telephone?, inscritLe)`.

La vue logique ne relie Clients à aucun autre module. C'est donc la **couche application** (`app/actions.ts`) qui lit le contact du client et le transmet à Réservation, sans dépendance directe entre ces deux modules.

### 3.4 Réservation (cœur)
**Responsabilité :** cycle de vie d'une réservation de séjour.

**Réserver un séjour :**
1. Lire l'offre via Catalogue : elle doit être publiée.
2. Contrôler les règles :
   - date d'arrivée non passée ; départ ≥ arrivée + 1 nuit ; **30 nuits maximum** ;
   - 1 ≤ voyageurs ≤ capacité de l'offre ;
   - **logement entier** : aucun chevauchement avec une réservation `CONFIRMEE` ou `EN_ATTENTE_PAIEMENT` de la même offre.
3. Créer la réservation `EN_ATTENTE_PAIEMENT`. Montant = nuits × prix/nuit ; le titre, la ville et le prix sont **copiés** au moment de la réservation.
4. Payer via `PaiementPort` :
   - accepté → `CONFIRMEE` puis publication de `ReservationConfirmee` ;
   - refusé → `PAIEMENT_REFUSE` (aucun événement).

**Annuler :**
- seule une réservation `CONFIRMEE` dont le séjour n'a pas commencé peut l'être ;
- remboursement **intégral** si l'annulation a lieu ≥ 7 jours avant l'arrivée, **aucun** sinon ;
- publication de `ReservationAnnulee`.

```
EN_ATTENTE_PAIEMENT ──paiement accepté──▶ CONFIRMEE ──annulation──▶ ANNULEE
        └──────────paiement refusé──────▶ PAIEMENT_REFUSE
```

**Données :** `Reservation(id, clientId, contact{nom,email}, offreId, offreTitre, ville, prixNuitCents, dateArrivee, dateDepart, nuits, voyageurs, montantCents, statut, transactionId?, motifRefus?, creeLe, annuleeLe?)`.

### 3.5 Paiement
**Responsabilité :** implémenter `PaiementPort` et tracer les transactions avec le prestataire externe.

| Opération | Règles |
|---|---|
| `payer(demande)` | crée une transaction ; capture chez le prestataire ; `CAPTUREE` ou `REFUSEE` (+ motif) |
| `rembourser(transactionId, montant)` | montant ≤ montant payé − déjà remboursé ; statut `REMBOURSEE` ou `PARTIELLEMENT_REMBOURSEE` |

Le prestataire **simulé** refuse tout paiement supérieur à 3 000 €, pour tester le cas d'échec.

**Données :** `Transaction(id, reservationId, montantCents, montantRembourseCents, devise, statut, referencePrestataire?, motifRefus?, creeLe)`.

### 3.6 Notifications
**Responsabilité :** informer le client, de façon **asynchrone et découplée**, en réaction aux événements.

| Événement | Message |
|---|---|
| `ReservationConfirmee` | email de confirmation : offre, dates, nuits, voyageurs, montant payé |
| `ReservationAnnulee` | email d'annulation : montant remboursé ou « aucun remboursement » |

L'échec d'un envoi est enregistré (`ECHEC`) et ne bloque **jamais** la réservation.

**Données :** `Notification(id, evenement, canal, destinataire, sujet, corps, statut, messageId?, erreur?, creeLe)`.

## 4. Exigences non fonctionnelles

| Exigence | Réponse V1 |
|---|---|
| Isolation des modules | données privées (`internal.ts`), API publique (`index.ts`) ; règle ESLint `no-restricted-imports` |
| Remplaçabilité des systèmes externes | adaptateurs derrière des ports, câblés dans `modules/bootstrap.ts` |
| Montants | entiers en centimes (aucun flottant) ; devise EUR |
| Cohérence des réservations | contrôle de chevauchement. En base : contrainte d'exclusion PostgreSQL (`supabase/schema.sql`) |
| Données personnelles (RGPD) | contact copié dans la réservation pour les obligations comptables ; à purger selon la durée de conservation |
| Évolutivité | chaque module peut être extrait en service : ses contrats (interface, port, événement) restent identiques |

## 5. Hors périmètre V1
Avis clients, tarifs saisonniers, multi-devises, gestion des chambres multiples par offre, authentification (Supabase Auth prévu), back-office d'administration.
