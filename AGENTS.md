# AGENTS.md

> 📚 Documentation du projet : commencer par [`docs/deploiement.md`](docs/deploiement.md) (mise en production) et [`docs/adr/`](docs/adr/) (décisions d'architecture : HTTP, déploiement).

## Stack

- Angular 19 (prérendu), Tailwind, service worker (`ngsw-config.json`)
- Build de sortie dans `docs/citations/` (`outputPath` d'angular.json) — publié aussi en pages statiques (GitHub Pages)
- Production : conteneur Docker multi-stage (`Dockerfile.prod`) — build Angular → nginx statique (`nginx.conf` + `nginx.prod.conf`), orchestré par `docker-compose.yml` et `Taskfile.yml`

## Commandes

- **Dev** (WSL/PC) : `make install` (build image + npm install), `make start` (`--host 0.0.0.0`), `make build`, `make lint`, `make test`, `make e2e`
- **Prod** (serveur) : `task build-and-start`, `task update` (git pull + rebuild), `task status`, `task logs`, `task stop`

## Consignes de développement

1. **Build prod** : la sortie Angular va dans `docs/citations/browser` — tout chemin Docker (`COPY --from=build`) doit viser ce chemin, jamais `dist/`.
2. **Node ≥ 21** : `globalThis.navigator` est en lecture seule — ne plus jamais écrire `global.navigator = {}` (cf. `src/app/app.config.server.ts`).
3. **nginx** : les réglages http globaux vivent dans `nginx.conf` (fourni comme `/etc/nginx/nginx.conf`) — ne pas redéclarer `sendfile`, `gzip`, etc. dans `nginx.prod.conf` (doublons interdits → nginx refuse de démarrer). Les `add_header` d'une `location` désactivent l'héritage du `server` : répéter les en-têtes de sécurité dans la location.
4. **Tests avant push** : `make lint` passe, `docker compose build` passe.
5. **Déploiement** : toute évolution du `Dockerfile.prod` / compose / Taskfile doit être répercutée dans [`docs/deploiement.md`](docs/deploiement.md).
