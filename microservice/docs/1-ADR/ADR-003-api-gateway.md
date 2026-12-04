# ADR-003 · API Gateway : point d'entrée unique sur un réseau privé

## Contexte
Avec 7 services, exposer chacun sur Internet multiplierait la surface d'attaque, et chaque service devrait refaire la vérification des jetons, la limitation de débit et le CORS. Le front et Postman ont besoin d'une seule adresse.

## Décision
Un service **api-gateway** (Fastify, port 8000) est le seul point d'entrée de l'API :

1. **Routage HTTP** : `/api/<ressource>` → service propriétaire (table dans `gateway/src/routes.ts`). La passerelle retire `/api` : `/api/offres/123` → `http://catalogue:3000/offres/123`. Les routes `/api/admin/*` sont réparties vers le service concerné.
2. **Réseau privé** : les services et les bases sont uniquement sur le réseau Docker `prive` (`internal: true`), sans aucun port publié. Seuls le front, la passerelle, Keycloak et les outils de démo sont sur le réseau `public`. Les chemins `/internal/*` (appels entre services) sont refusés par la passerelle.
3. **Validation JWT** ([ADR-004](ADR-004-keycloak-jwt.md)) : signature RS256 vérifiée avec les clés publiques de Keycloak (JWKS en cache), émetteur et expiration contrôlés. Sans jeton : 401 `NON_CONNECTE` ; jeton invalide : 401 `JETON_INVALIDE` ; mauvais rôle : 403 `ACCES_INTERDIT`. Le jeton s'arrête à la passerelle : elle transmet l'identité vérifiée dans des en-têtes `X-User-*`, accompagnés d'un secret partagé (`X-Gateway-Secret`), après avoir supprimé ceux que le client aurait pu envoyer.
4. **Rate limiting** : 300 requêtes/minute par adresse IP (variable `RATE_LIMIT_MAX`), **10/minute** sur `POST /api/auth/connexion` (anti force brute). Réponse 429 `TROP_DE_REQUETES` avec les en-têtes `x-ratelimit-*`.
5. **Health check** : `GET /health` interroge chaque service (`/health` : base + bus) et Keycloak, et renvoie 200 `UP` ou 503 `DEGRADE` avec le détail et le temps de réponse de chacun. `GET /health/live` sert au healthcheck Docker de la passerelle.
6. **Swagger UI** (`/docs`) : regroupe la documentation OpenAPI de tous les services (sélecteur en haut à droite) ; « Try it out » passe par la passerelle, donc par la vérification JWT (bouton **Authorize**).
7. **Traçabilité** : un `X-Request-Id` est créé (ou repris) et transmis à chaque service, puis renvoyé au client.

## Alternatives écartées
- **Kong / Traefik / Nginx** : très bons en production, mais la configuration (plugins JWT, agrégation Swagger, format d'erreur maison) aurait été moins lisible pour la soutenance qu'environ 200 lignes de TypeScript commentées.
- **Laisser le front appeler les services** : pas de point central de sécurité, CORS sur chaque service.

## Conséquences
- ✅ Sécurité centralisée et démontrable (Postman dossier 2, Swagger).
- ✅ Les services restent simples : ils lisent l'identité dans `req.utilisateur` et vérifient seulement l'appartenance (« cette réservation est-elle à toi ? »).
- ❌ Point unique de défaillance : en production, il faudrait plusieurs instances derrière un équilibreur.
- ❌ `trustProxy` accepte `X-Forwarded-For` venant des adresses privées (le front Next.js est un proxy). Un client du même réseau privé pourrait donc choisir l'IP vue par le rate limiting ; en production, on restreindrait la confiance à l'IP du reverse proxy.
