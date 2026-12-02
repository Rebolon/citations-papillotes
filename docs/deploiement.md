# Déploiement en production

> Architecture et décisions : [`adr/deployment.md`](adr/deployment.md) (HTTP seul derrière le reverse-proxy principal) et [`adr/http.md`](adr/http.md) (config nginx).

## Vue d'ensemble

Un seul conteneur Docker multi-stage (`Dockerfile.prod`) : build Angular (`node:lts-alpine`) puis nginx statique (`nginx:alpine`) servant `docs/citations/browser`. Le conteneur écoute en **HTTP pur sur le port interne 80**, exposé sur **8081**. Le SSL est terminé par le reverse-proxy principal de l'hôte avec le certificat wildcard `*.rhone-web.fr` — **aucun certificat dans le conteneur** (cf. [`adr/deployment.md`](adr/deployment.md)).

```
Internet ──HTTPS 443──► reverse-proxy principal (TLS *.rhone-web.fr)
                              │
                              └──HTTP──► conteneur nginx (port hôte 8081 → 80)
                                            └─ pages prérendues + fallback SPA
```

## Première installation (une seule fois)

```bash
# 1. Cloner le dépôt sur l'hôte
cd /volume1/docker   # emplacement au choix
git clone <url-du-repo> citations-papillotes
cd citations-papillotes

# 2. Build de l'image et démarrage
task build-and-start
```

Le build télécharge `node:lts-alpine` et `nginx:alpine`, installe les dépendances (`npm ci`), lance `ng build --configuration production`, puis sert le résultat.

Si `task` n'est pas encore installé sur l'hôte : voir l'installation de [go-task](https://taskfile.dev) (binaire unique). Le `Taskfile.yml` détecte automatiquement `docker compose` vs `docker-compose` et expose la variable `SUDO` (mettre `sudo` si l'utilisateur n'est pas dans le groupe docker).

## Configuration du reverse-proxy principal

Dans l'interface d'administration de l'hôte (Panneau de configuration → Portail → Reverse Proxy) :

1. Créer une entrée :
   - **Source** : `citations.rhone-web.fr`, HTTPS, port 443 — assigner le certificat `*.rhone-web.fr`, activer HSTS
   - **Destination** : `http://localhost:8081` (protocole HTTP — le conteneur ne fait pas de TLS)
2. Activer la redirection HTTP → HTTPS pour ce vhost.

⚠️ Ne pas exposer le port 8081 vers Internet : le pare-feu de l'hôte doit le limiter au LAN/localhost. Seuls 80/443 sont publics.

## Mises à jour

```bash
task update   # git pull + rebuild + relance
```

`update` = `git pull` puis `task build-and-start` (compose `up -d --build`). Le healthcheck (`/healthz`) repasse vert en ~10 s.

## Diagnostic

```bash
task status                    # état du conteneur + healthcheck
task logs                      # logs nginx en direct
task stop                      # arrêt
docker compose build --no-cache  # rebuild propre (ex. après montée de node:lts)
```

Tests rapides après démarrage (depuis l'hôte) :

```bash
curl http://localhost:8081/healthz          # → ok
curl -s http://localhost:8081/ | head       # → HTML prérendu + en-têtes HSTS/CSP
```

## Cas connus

- **`Bind mount failed: '…/certs' does not exist`** : ancienne version du compose qui montait un dossier certs — obsolète depuis le passage au reverse-proxy ([`adr/deployment.md`](adr/deployment.md)). Faire `git pull`.
- **Ports 80/443 occupés** par l'hôte : c'est attendu, le conteneur n'utilise que 8081.
- **Renouvellement du wildcard** : géré par l'hôte, rien à faire côté conteneur (aucun certificat monté).
