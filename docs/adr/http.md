# ADR : Configuration HTTP du conteneur nginx

**Statut** : accepté (2026-12-02)
**Contexte** : mise en production sur le serveur dédié — un conteneur statique (build Angular prérendu servi par nginx), derrière le reverse-proxy principal. Voir [`deployment.md`](deployment.md) pour la répartition HTTP/TLS.

## Décisions

### Un `nginx.conf` dédié (remplace la conf stock)

L'image officielle `nginx:alpine` embarque un `nginx.conf` qui définit déjà `sendfile`, `gzip`, `keepalive_timeout`… Or nginx interdit les **doublons de directives simples** : ajouter `gzip_types` dans `conf.d/default.conf` fait échouer le démarrage (`"sendfile" directive is duplicate`). On fournit donc notre propre `/etc/nginx/nginx.conf` (`nginx.conf` à la racine, copié par `Dockerfile.prod`) pour contrôler tous les réglages http globaux, et `nginx.prod.conf` ne contient que les maps et les `server`.

### gzip étendu

```nginx
gzip on; gzip_vary on; gzip_comp_level 5; gzip_min_length 1024;
```

Types : textes web **+ `image/svg+xml` et les fonts** (absents de la conf stock). Niveau 5 = meilleur rapport CPU/gain. `gzip_vary` annonce `Vary: Accept-Encoding` aux proxys. Mesuré : `main-*.js` 81 → 24 kB (-70 %), `index.html` 19 → 5 kB (-73 %).

Brotli volontairement écarté : le nginx officiel n'embarque pas le module et Angular n'émet pas de `.gz` précompressés ; gzip niveau 5 suffit pour ce volume de trafic.

### Cache par famille de fichiers (map `$cache_control`)

| Fichiers | Politique |
|---|---|
| Bundles hashés `*-XXXXXXXX.js/css/mjs` | `public, max-age=31536000, immutable` |
| `.html` | `no-cache` (revalidation) |
| `ngsw.json`, `.webmanifest` | `no-cache` — le service worker doit voir les nouvelles versions |
| Images/fonts | `public, max-age=2592000` (30 j, assets publics non hashés) |

ETag laissé actif (défaut) : redondant pour les bundles hashés mais utile pour le HTML.

### En-têtes de sécurité

```
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
Cross-Origin-Opener-Policy: same-origin
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline';
  style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self';
  connect-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self';
  frame-ancestors 'none'; form-action 'self'; upgrade-insecure-requests
```

- **CSP `'unsafe-inline'` sur script-src/style-src** : assumé. Le HTML prérendu d'Angular 19 contient des `<script>` inline (bootstrap jsaction, état d'hydratation) et des `<style>` inline (Tailwind critique + styles de composants injectés au runtime). Une CSP stricte exigerait de générer les hashes à chaque build — fragile. En compensation : `object-src 'none'`, `base-uri`, `frame-ancestors`, `form-action` verrouillés, et l'app ne charge **aucune** ressource externe (`default-src 'self'`).
- **HSTS** servi par le conteneur : le trafic ne passe qu'en HTTPS derrière le reverse-proxy.
- **Piège nginx** : les `add_header` d'une `location` désactivent l'héritage de ceux du `server` — tous les en-têtes sont donc déclarés dans `location /` (sinon HSTS disparaît des réponses).

### Durcissement divers

- `limit_except GET HEAD { deny all; }` — site de lecture, POST renvoie 403
- `client_max_body_size 1m` — aucun upload légitime
- `server_tokens off`
- `/healthz` (200 texte brut, sans access_log) — sonde du healthcheck Docker
- I/O : `sendfile` + `tcp_nopush` + `tcp_nodelay`, `open_file_cache` (descripteurs mis en cache, évite open/stat répétés), keep-alive 65 s / 1000 requêtes

### Fallback SPA

`try_files $uri $uri/ /index.html` : les routes prérendues sont servies telles quelles (fichiers statiques), les autres retombent sur le shell `index.html`.

## Conséquences

- Toute nouvelle directive http globale va dans `nginx.conf`, jamais dans `nginx.prod.conf`.
- Toute modification se valide par `docker compose build` + run local (healthz, GET 200, POST 403, présence des en-têtes, gzip).
- Évolutions envisageables : brotli précompressé (image custom `ngx_brotli` + `gzip_static on`), HTTP/3 si le pare-feu de l'hôte ouvre l'UDP 443.
