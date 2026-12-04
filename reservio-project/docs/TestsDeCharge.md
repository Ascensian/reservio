# Tests de charge

Les tests utilisent [autocannon](https://github.com/mcollina/autocannon), lancé via `npx` (rien à installer).

## 1. Avant de commencer

Lancer l'ensemble en production, dans des terminaux séparés :

```bash
npm run docker:up                              # catalogue + base (port 3002)
npm run build:server && npm run start:server   # serveur (port 3001)
npm run build:client && npm run start:client   # client (port 3000)
```

Vérifier que tout répond (`"catalogue":"OK"` attendu) :

```bash
curl localhost:3001/api/sante
```

## 2. Tester le monolithe (aucun jeton requis)

```bash
npx autocannon -c 50 -d 15 http://127.0.0.1:3001/api/offres
```

`-c 50` est le nombre de connexions simultanées et `-d 15` la durée en secondes.

## 3. Tester le catalogue directement (jeton requis)

```bash
T=$(grep ^CATALOGUE_SERVICE_TOKEN .env | cut -d= -f2)
npx autocannon -c 50 -d 15 -H "Authorization: Bearer $T" http://127.0.0.1:3002/api/offres
```

## 4. Lire le résultat

- **Latency** : la médiane (50 %) montre le cas courant, le 97,5 % et le max les pires cas.
- **Req/Sec** : le débit ; retenir la moyenne (Avg).
- **errors / non 2xx** : doivent rester à 0 ; ils n'apparaissent que s'il y en a.

## 5. Faire monter la charge

Monter par paliers plutôt que de sauter à un très grand nombre de connexions :

```bash
for c in 20 50 100 200 400 800; do
  echo "== c=$c"
  npx autocannon -c $c -d 15 http://127.0.0.1:3001/api/offres | grep -E "Latency|Req/Sec|requests in|errors"
done
```

Le palier où la latence explose, où le débit ne monte plus ou où des erreurs (timeouts, connexions réinitialisées) apparaissent est la limite de la machine. Un essai à `-c 3000` a dépassé cette limite : 236 erreurs dont 125 timeouts, et un test interrompu avant la fin.

## 6. Comparer deux cas

Tester `/api/offres`, `/api/offres?ville=Saint-Malo` et `/api/offres/aaaaaaaa-0000-0000-0000-000000000001`. L'écart entre le monolithe (3001) et le catalogue direct (3002) représente le coût de la façade.

Fermer les autres applications lourdes pendant les mesures : autocannon tourne sur la même machine et consomme lui-même du processeur.
