# ADR : Site servi en HTTP seul, SSL terminé par le reverse-proxy principal

**Statut** : accepté (2026-12-02)
**Contexte** : déploiement de l'app Angular prérendue sur le serveur dédié. Les ports 80/443 de l'hôte sont occupés par le reverse-proxy principal (nginx de l'hôte), qui gère déjà les autres sites hébergés et le certificat wildcard `*.rhone-web.fr` (émission, renouvellement, reconfiguration).

## Décision

Le conteneur nginx sert **uniquement du HTTP** sur son port interne 80, exposé sur **8081** côté hôte. Il ne monte **aucun certificat**. Le TLS est terminé par le reverse-proxy principal :

```
Internet ──HTTPS 443──► reverse-proxy principal (TLS *.rhone-web.fr)
                              │
                              └──HTTP──► conteneur nginx (hôte 8081 → 80)
```

- Entrée reverse-proxy : `citations.rhone-web.fr` (HTTPS 443, certificat wildcard, HSTS) → `http://localhost:8081`
- Redirection HTTP → HTTPS assurée par le reverse-proxy (pas de bloc `listen 80 → 301` dans le conteneur)
- L'en-tête `Strict-Transport-Security` reste émis par le conteneur : tout le trafic applicatif traverse le reverse-proxy en HTTPS

## Raisons

1. **Cycle de vie du certificat** : le wildcard est émis, renouvelé et reconfiguré par l'hôte (ACME + hook du serveur). Au renouvellement et à chaque reconfiguration de l'hôte, les fichiers de certificats changent d'emplacement et les vhosts sont régénérés — tout certificat copié dans le conteneur (volume bind-mount) devient **silencieusement invalide** après le premier renouvellement ou reboot de l'hôte : le site marche en `curl -k` mais tous les navigateurs rejettent la connexion. C'est un piège éprouvé sur le même serveur avec un autre projet (site cassé après un simple reboot de l'hôte).
2. **Responsabilité unique** : la terminaison TLS, le renouvellement et la redirection 80→443 appartiennent à un seul composant (le reverse-proxy), comme pour les autres sites hébergés. Pas de double TLS (hôte + conteneur) ni de divergence de configuration.
3. **Conteneur immuable** : l'image ne dépend d'aucun état externe (pas de volume `certs/` à créer ni maintenir) — `git pull && task update` suffit, sur une machine vierge comme après un crash.
4. **Contrainte de ports** : 80/443 sont pris par l'hôte ; 8081 est hors conflit.

## Conséquences

- Le conteneur n'a **aucune** configuration TLS (pas de `ssl_certificate`, pas de port 443 interne) — cf. `nginx.prod.conf`.
- Le port 8081 ne doit **jamais** être exposé vers Internet (pare-feu de l'hôte limité au LAN/localhost).
- `upgrade-insecure-requests` (CSP) et HSTS supposent que le seul chemin public est HTTPS via le reverse-proxy — respecté par construction.
- Déploiement initial documenté dans [`../deploiement.md`](../deploiement.md) : une seule étape (`task build-and-start`) + l'entrée reverse-proxy.
- Si un jour le site devait s'auto-héberger en TLS (indépendance du reverse-proxy), il faudrait un mécanisme de synchronisation des certificats renouvelés vers le conteneur + un redémarrage automatique — coût élevé, non justifié aujourd'hui.
