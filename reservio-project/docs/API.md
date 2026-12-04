# Réservio : API REST

Base URL du serveur en développement : `http://localhost:3001/api`. Le client
appelle `/api/*` sur sa propre origine (`http://localhost:3000`) ; le handler
`apps/client/app/api/[...path]/route.ts` relaie les requêtes vers
`API_GATEWAY_TARGET_URL` (URL de base du serveur, sans suffixe `/api`). L’API
est déployée séparément du client dans `apps/server`. Son middleware applique
CORS et ajoute un identifiant unique dans `X-Request-Id`. Les routes Catalogue
de `apps/server` délèguent au microservice `apps/catalogue`, qui possède sa
propre base PostgreSQL et exige `CATALOGUE_SERVICE_TOKEN`. Les anciens chemins
`/server/api/*` ne sont pas exposés.
Le serveur exige que l’origine du client figure dans `CORS_ORIGINS` (par
défaut `http://localhost:3000`), même si le relais vers l’API est effectué
côté serveur. Le gateway transmet les cookies HTTP-only et les réponses
`Set-Cookie`. En production, utiliser HTTPS.
Les routes privées vérifient la session Supabase et l'appartenance de la ressource côté serveur.
Les modifications exigent un en-tête `Origin` correspondant à l'application ou à une origine CORS autorisée.
La passerelle ne fournit pas de limitation de débit ; la vérification des
sessions et des droits reste dans les routes métier.

## Erreurs
Toutes les erreurs ont la même forme :
```json
{ "erreur": { "code": "DATES_INDISPONIBLES", "message": "Au moins une des dates demandées est déjà réservée." } }
```
| HTTP | Quand | Exemples de `code` |
|---|---|---|
| 400 | paramètre invalide | `PARAMETRE_INVALIDE`, `JSON_INVALIDE`, `DATES_INVALIDES` |
| 401 | session absente ou identifiants invalides | `NON_CONNECTE`, `IDENTIFIANTS_INVALIDES` |
| 402 | paiement refusé (réessayable) | voir l'étape 2 ci-dessous |
| 403 | accès ou origine interdit | `ACCES_INTERDIT`, `ORIGINE_INTERDITE` |
| 404 | introuvable | `CLIENT_INTROUVABLE`, `OFFRE_INDISPONIBLE`, `RESERVATION_INTROUVABLE`, `PARTENAIRE_INTROUVABLE` |
| 409 | conflit métier | `DATES_INDISPONIBLES`, `RESERVATION_EXPIREE`, `RESERVATION_NON_PAYABLE`, `RESERVATION_NON_CONFIRMABLE`, `DEJA_REMBOURSEE`, `SEJOUR_COMMENCE`, `DOUBLON` |
| 500 | erreur serveur | `ERREUR_INTERNE` |
| 503 | service indisponible ou configuration Auth à vérifier | `CATALOGUE_INDISPONIBLE`, `CONFIGURATION_AUTH`, `PROFIL_NON_CREE` |

Les montants sont en **euros** (nombres à 2 décimales). Les dates sont au format `AAAA-MM-JJ`.

## Parcours de réservation (2 étapes)
```
POST /reservations           → 201, statut EN_ATTENTE, expireLe = maintenant + 15 min (R2)
POST /reservations/{id}/paiement
     ├─ 200 → statut CONFIRMEE  (email de confirmation, reversement partenaire planifié)
     └─ 402 → paiement refusé, la réservation reste EN_ATTENTE : on peut réessayer jusqu'à expireLe
Après 15 min sans paiement   → statut EXPIREE, les dates sont libérées
POST /reservations/{id}/annulation → statut ANNULEE (R4 : voir les pénalités ci-dessous)
```
Paiement simulé : tout montant supérieur à 3 000 € est refusé, pour tester le cas 402.

## Endpoints

### Authentification
| Méthode | URL | Corps | Réponse |
|---|---|---|---|
| POST | `/inscription` | `{ role: "client" \| "partenaire", nom, email, password, telephone?, iban? }` | 201 `{ role, id, nom, email }` et cookies de session |
| POST | `/connexion` | `{ role: "client" \| "partenaire", email, password }` | `{ role, id, nom, email }` et cookies de session |
| GET | `/session` | — | session courante ou `null` |
| POST | `/deconnexion` | — | `{ ok: true }` et suppression de la session |

Supabase Auth gère les JWT et les mots de passe. Les jetons sont conservés dans
des cookies HTTP-only, non dans le stockage local. Les comptes de démonstration
préexistants ne sont pas des comptes Auth et ne peuvent pas être récupérés
automatiquement. Inscrivez de nouveaux comptes avec d'autres adresses email.
Si `PROFIL_NON_CREE` est renvoyé, le compte Auth a été créé sans son profil :
faites vérifier la situation par un administrateur avant de réessayer.

### Catalogue
| Méthode | URL | Corps | Réponse |
|---|---|---|---|
| GET | `/offres?ville=&type=` | — | `Offre[]` (offres actives ; `type` = `HEBERGEMENT` ou `ACTIVITE`) |
| GET | `/offres/{id}` | — | `Offre` |

`Offre = { id, partenaireId, type, titre, ville, prix, actif, misAJourLe }`. `prix` est par nuit (hébergement) ou par unité (activité).

### Clients
| Méthode | URL | Corps | Réponse |
|---|---|---|---|
| GET | `/clients/{id}` | — | `Client` |
| GET | `/clients/{id}/reservations` | — | `Reservation[]` |
| GET | `/clients/{id}/notifications` | — | `Envoi[]` (historique des messages) |

`Client = { id, email, nom, telephone, dernierSejourLe, creeLe }`
Les routes client sont accessibles uniquement au client concerné.

### Réservations
| Méthode | URL | Corps | Réponse |
|---|---|---|---|
| POST | `/reservations` | `{ clientId, offreId, dateDebut, dateFin? }` | 201 `Reservation` |
| GET | `/reservations/{id}` | — | `Reservation` |
| POST | `/reservations/{id}/paiement` | — | 200 / 402 `{ reservation, paiement }` |
| POST | `/reservations/{id}/annulation` | — | `Reservation` |

- **Hébergement** : `dateFin` obligatoire (jour du départ), entre 1 et 30 nuits.
- **Activité** : `dateFin` est ignorée ; la réservation porte sur le seul jour `dateDebut`.
- Pour une réservation confirmée, la pénalité est de 0 % à plus de 48 h du début,
  50 % à 48 h ou moins et à plus de 24 h, puis 100 % à 24 h ou moins. Le début
  est fixé à minuit, heure de Paris ; une annulation dès le début est refusée.
  Une réservation en attente de paiement est annulée sans pénalité.

`Reservation = { id, clientId, offreId, dateDebut, dateFin, nuits, prixUnitaireFige, montantTotal, statut, expireLe, annuleeLe, penaliteAnnulation, creeLe }`
`statut` ∈ `EN_ATTENTE`, `CONFIRMEE`, `EXPIREE`, `ANNULEE`.
`paiement` = `{ statut: "SUCCES", transactionId }` ou `{ statut: "ECHEC", motif }`.
Les réservations, leur paiement et leur annulation sont réservés au client propriétaire.

### Partenaires
| Méthode | URL | Corps | Réponse |
|---|---|---|---|
| GET | `/partenaires` | — | liste publique `{ id, raisonSociale, emailContact }[]` |
| GET | `/partenaires/{id}` | — | `Partenaire` |
| GET | `/partenaires/{id}/offres` | — | `Offre[]` (actives et désactivées) |
| POST | `/partenaires/{id}/offres` | `{ type, titre, ville, prix }` | 201 `Offre` |
| DELETE | `/partenaires/{id}/offres/{offreId}` | — | `Offre` désactivée (`actif: false`) |
| GET | `/partenaires/{id}/reversements` | — | `Reversement[]` (R5) |

`Partenaire = { id, raisonSociale, emailContact, ibanMasque, tauxCommission, creeLe }`
`Reversement = { id, reservationId, montantBrut, commissionRetenue, montantNetPartenaire, datePrevueVirement, statut }`
Les autres routes partenaires sont réservées au partenaire concerné.

## Données de test (`supabase/seed.sql`)
| Quoi | id |
|---|---|
| Client Camille Martin | `cccccccc-0000-0000-0000-000000000001` |
| Chalet (hébergement, 140 €/nuit) | `aaaaaaaa-0000-0000-0000-000000000001` |
| Studio (hébergement, 65 €/nuit) | `aaaaaaaa-0000-0000-0000-000000000002` |
| Kayak (activité, 45 €) | `aaaaaaaa-0000-0000-0000-000000000003` |
| Partenaire Gîtes du Vercors | `11111111-1111-1111-1111-111111111111` |

Les comptes du jeu de données sont uniquement des profils de démonstration et ne
permettent plus de se connecter. Les offres restent utilisables par les nouveaux comptes.
