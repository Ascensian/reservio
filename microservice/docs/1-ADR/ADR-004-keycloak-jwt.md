# ADR-004 · Keycloak et JWT pour l'authentification et les rôles (dont Admin)

## Contexte
La V1 utilisait Supabase Auth avec des cookies de session lus par chaque route. En microservices, chaque requête doit porter une identité vérifiable **sans** appeler un service de session à chaque fois. La V2 ajoute le rôle **Admin**.

## Décision
- **Keycloak 26** (conteneur `keycloak`, realm `reservio` importé au démarrage depuis `keycloak/realm-reservio.json`) est le fournisseur d'identité.
- **Rôles du realm** : `client`, `partenaire`, `admin`. Ils sont dans le jeton (`realm_access.roles`).
- **Clients OIDC** :
  - `reservio-front` (public) : connexion du front, de Postman et de Swagger (flux *password* via la passerelle, ou OAuth2 dans Swagger) ;
  - `reservio-services` (confidentiel, compte de service) : utilisé par les services Clients et Partenaires pour **créer le compte Keycloak à l'inscription** (droits limités à `manage-users`/`view-users`).
- **Identifiant unique** : le `sub` du JWT est l'identifiant du client ou du partenaire dans sa base. Les comptes de démo du realm ont les mêmes UUID que les données de démo de la V1.
- **Validation** à la passerelle uniquement (RS256, JWKS, `iss = http://localhost:8080/realms/reservio`, `typ = Bearer`). Keycloak est configuré avec `KC_HOSTNAME` pour que l'émetteur soit identique, que le jeton soit demandé depuis l'hôte ou depuis le réseau Docker.
- **Contrôle d'accès à deux niveaux** :
  1. passerelle (grossier) : `/api/admin/*` → `admin`, `/api/pms/*` → `partenaire`, `/api/reservations/*` → `client`… ;
  2. service (fin) : propriétaire de la ressource, rôle exact par route (`exigerRole(req, "partenaire")`).
- **Inscription** : `POST /api/clients/inscription` ou `/api/partenaires/inscription` crée le compte Keycloak avec son rôle, puis le profil dans la base du service. Si le profil échoue, le compte Keycloak est supprimé (**compensation**).

## Rôle Admin : ce qu'il permet
| Domaine | Action (route) |
|---|---|
| Supervision | statistiques des réservations, état de santé de tous les services |
| Catalogue | voir toutes les offres, **suspendre / rétablir** une offre (modération) |
| Partenaires | lister, **modifier le taux de commission** (R5) |
| Clients | lister, **lancer la purge RGPD** (R7) |
| Paiement | transactions, reversements, **marquer un reversement comme viré** |
| Notifications, PMS | journal des envois, séjours et fermetures |

Dans le code : `exigerRole(req, "admin")` dans chaque controller, et les préfixes `/api/admin/*` dans `gateway/src/routes.ts`. Dans l'application : onglet **Administration** (`/client/admin`).

## Conséquences
- ✅ Standard (OIDC/OAuth2), testable dans Swagger (bouton Authorize) et Postman.
- ✅ Validation sans état et rapide (clés publiques en cache) : pas d'appel à Keycloak par requête.
- ❌ Un jeton reste valide jusqu'à son expiration (1 h en démo) même après la déconnexion : la déconnexion révoque seulement le *refresh token*.
- ❌ Le front garde les jetons dans `localStorage` (exposés en cas de faille XSS). La V1 utilisait des cookies HTTP-only ; en production on passerait par un BFF (*Backend For Frontend*) ou le flux *Authorization Code + PKCE*.
- ❌ Le flux *password* (ROPC) est déconseillé par OAuth 2.1 : il est gardé pour la simplicité de la démo (formulaire maison, Postman).
