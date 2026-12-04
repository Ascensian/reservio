# Réservio : API REST

Base URL en développement : `http://localhost:3000/api` (ou `http://localhost:8080/api` par la gateway, avec Docker). JSON en entrée et en sortie.
CORS : l'origine du front doit figurer dans `CORS_ORIGINS` (par défaut `http://localhost:5173`, le port de Vite).

**Authentification** : `POST /connexion` ouvre une session Supabase Auth, gardée dans des cookies `httpOnly` que le navigateur renvoie tout seul. Accès indiqué pour chaque route :
- **public** : sans connexion ;
- **client** / **partenaire** : le compte connecté doit être celui de l'URL (ou celui qui a fait la réservation).

Une autre origine (`CORS_ORIGINS`) ne peut appeler que les routes publiques : les cookies de session n'y sont pas acceptés.

## Erreurs
Toutes les erreurs ont la même forme :
```json
{ "erreur": { "code": "DATES_INDISPONIBLES", "message": "Au moins une des dates demandées est déjà réservée." } }
```
| HTTP | Quand | Exemples de `code` |
|---|---|---|
| 400 | paramètre invalide | `PARAMETRE_INVALIDE`, `JSON_INVALIDE`, `DATES_INVALIDES`, `MOT_DE_PASSE_INVALIDE` |
| 401 | pas connecté | `NON_CONNECTE`, `IDENTIFIANTS_INVALIDES` |
| 402 | paiement refusé (réessayable) | voir l'étape 2 ci-dessous |
| 403 | connecté, mais avec un autre compte | `ACCES_REFUSE`, `COMPTE_INTROUVABLE` (identifiant sans profil) |
| 404 | introuvable | `CLIENT_INTROUVABLE`, `OFFRE_INDISPONIBLE`, `RESERVATION_INTROUVABLE`, `PARTENAIRE_INTROUVABLE` |
| 409 | conflit métier | `DATES_INDISPONIBLES`, `RESERVATION_EXPIREE`, `RESERVATION_NON_PAYABLE`, `RESERVATION_NON_CONFIRMABLE`, `DEJA_REMBOURSEE`, `SEJOUR_COMMENCE`, `DOUBLON` |
| 413 | corps de plus de 1 Mo (gateway) | `REQUETE_TROP_GRANDE` |
| 429 | trop de tentatives de connexion, ou trop de requêtes (gateway) | `TROP_DE_TENTATIVES`, `TROP_DE_REQUETES` |
| 500 | erreur serveur | `ERREUR_INTERNE` |
| 503 | un service ne répond pas (gateway) | `SERVICE_INDISPONIBLE` |

Les montants sont en **euros** (nombres à 2 décimales). Les dates sont au format `AAAA-MM-JJ`.

## Parcours de réservation (2 étapes)
```
POST /reservations           → 201, statut EN_ATTENTE, expireLe = maintenant + 15 min (R2)
POST /reservations/{id}/paiement
     ├─ 200 → statut CONFIRMEE  (email de confirmation, reversement partenaire planifié)
     └─ 402 → paiement refusé, la réservation reste EN_ATTENTE : on peut réessayer jusqu'à expireLe
Après 15 min sans paiement   → statut EXPIREE, les dates sont libérées
POST /reservations/{id}/annulation → statut ANNULEE (pénalité 0 % > 48 h avant, 50 % < 48 h : R4)
```
Paiement simulé : tout montant supérieur à 3 000 € est refusé, pour tester le cas 402.

## Endpoints

### Connexion (public)
| Méthode | URL | Corps | Réponse |
|---|---|---|---|
| GET | `/connexion` | — | `Session`, ou `null` si personne n'est connecté |
| POST | `/connexion` | `{ email, motDePasse }` | `Session` et cookies de session, ou 401 `IDENTIFIANTS_INVALIDES` |
| DELETE | `/connexion` | — | `null`, cookies effacés |

`Session = { role: "client" | "partenaire", id, nom, email }`. Un identifiant correspond à un seul profil, client ou partenaire.

### Catalogue (public)
| Méthode | URL | Corps | Réponse |
|---|---|---|---|
| GET | `/offres?q=&ville=&type=&prixMin=&prixMax=&dateDebut=&dateFin=` | — | `Offre[]` (offres actives qui remplissent tous les critères donnés) |
| GET | `/offres/{id}` | — | `Offre` |

`Offre = { id, partenaireId, type, titre, ville, prix, actif, misAJourLe }`. `prix` est par nuit (hébergement) ou par unité (activité).

Critères, tous facultatifs :
- `q` : des mots du titre ou de la ville, sans tenir compte des accents ni des majuscules. `ville` : la ville seulement.
- `type` : `HEBERGEMENT` ou `ACTIVITE`. `prixMin`, `prixMax` : en euros, bornes comprises.
- `dateDebut`, `dateFin` : offres libres à ces dates. `dateFin` est le jour du départ (lendemain de `dateDebut` par défaut), 30 nuits au maximum. Un hébergement doit être libre toutes les nuits, une activité au moins un jour.

La disponibilité peut avoir un léger retard : `POST /reservations` a le dernier mot (`DATES_INDISPONIBLES`).

### Clients (accès client, sauf l'inscription)
| Méthode | URL | Corps | Réponse |
|---|---|---|---|
| POST | `/clients` | `{ email, motDePasse, nom, telephone? }` | 201 `Client` (public ; se connecter ensuite) |
| GET | `/clients/{id}` | — | `Client` |
| GET | `/clients/{id}/reservations` | — | `Reservation[]` |
| GET | `/clients/{id}/notifications` | — | `Envoi[]` (historique des messages) |

`Client = { id, email, nom, telephone, dernierSejourLe, creeLe }`

### Réservations (accès client)
| Méthode | URL | Corps | Réponse |
|---|---|---|---|
| POST | `/reservations` | `{ offreId, dateDebut, dateFin? }` | 201 `Reservation` pour le client connecté |
| GET | `/reservations/{id}` | — | `Reservation` |
| POST | `/reservations/{id}/paiement` | — | 200 / 402 `{ reservation, paiement }` |
| POST | `/reservations/{id}/annulation` | — | `Reservation` |

- **Hébergement** : `dateFin` obligatoire (jour du départ), entre 1 et 30 nuits.
- **Activité** : `dateFin` est ignorée ; la réservation porte sur le seul jour `dateDebut`.

`Reservation = { id, clientId, offreId, dateDebut, dateFin, nuits, prixUnitaireFige, montantTotal, statut, expireLe, annuleeLe, penaliteAnnulation, creeLe }`
`statut` ∈ `EN_ATTENTE`, `CONFIRMEE`, `EXPIREE`, `ANNULEE`.
`paiement` = `{ statut: "SUCCES", transactionId }` ou `{ statut: "ECHEC", motif }`.

### Partenaires (accès partenaire, sauf la liste et l'inscription)
| Méthode | URL | Corps | Réponse |
|---|---|---|---|
| GET | `/partenaires` | — | `{ id, raisonSociale, emailContact }[]` (public) |
| POST | `/partenaires` | `{ raisonSociale, emailContact, motDePasse, iban? }` | 201 `Partenaire` (public ; seul l'IBAN masqué est stocké) |
| GET | `/partenaires/{id}` | — | `Partenaire` |
| GET | `/partenaires/{id}/offres` | — | `Offre[]` (actives et désactivées) |
| POST | `/partenaires/{id}/offres` | `{ type, titre, ville, prix }` | 201 `Offre` |
| DELETE | `/partenaires/{id}/offres/{offreId}` | — | `Offre` désactivée (`actif: false`) |
| GET | `/partenaires/{id}/reversements` | — | `Reversement[]` (R5) |

`Partenaire = { id, raisonSociale, emailContact, ibanMasque, tauxCommission, creeLe }`
`Reversement = { id, reservationId, montantBrut, commissionRetenue, montantNetPartenaire, datePrevueVirement, statut }`

## Données de test (`supabase/seed.sql`)
| Quoi | id |
|---|---|
| Client Camille Martin | `cccccccc-0000-0000-0000-000000000001` |
| Chalet (hébergement, 140 €/nuit) | `aaaaaaaa-0000-0000-0000-000000000001` |
| Studio (hébergement, 65 €/nuit) | `aaaaaaaa-0000-0000-0000-000000000002` |
| Kayak (activité, 45 €) | `aaaaaaaa-0000-0000-0000-000000000003` |
| Partenaire Gîtes du Vercors | `11111111-1111-1111-1111-111111111111` |

Ces comptes n'ont pas de mot de passe. Pour leur en donner un (ou le changer), depuis `reservio-project` :
```bash
node --env-file=.env.local scripts/creer-identifiant.mjs client camille.martin@example.com "<mot de passe>"
node --env-file=.env.local scripts/creer-identifiant.mjs partenaire contact@gites-vercors.example "<mot de passe>"
```

```bash
curl -c cookies.txt -X POST http://localhost:3000/api/connexion -H "Content-Type: application/json" \
  -d '{"email":"camille.martin@example.com","motDePasse":"<mot de passe>"}'
curl -b cookies.txt -X POST http://localhost:3000/api/reservations -H "Content-Type: application/json" \
  -d '{"offreId":"aaaaaaaa-0000-0000-0000-000000000001","dateDebut":"2027-02-10","dateFin":"2027-02-13"}'
curl -b cookies.txt -X POST http://localhost:3000/api/reservations/<id>/paiement
```
