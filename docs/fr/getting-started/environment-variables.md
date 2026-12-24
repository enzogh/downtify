---
icon: lucide/settings
---

# Variables d’environnement

Toutes les variables d’environnement sont facultatives. Castify fonctionne tout de suite sans aucune d’elles.

## Essentielles

| Variable | Valeur par défaut | Description |
|----------|---------|-------------|
| `DOWNTIFY_PORT` | _(non définie)_ | Port sur lequel le serveur écoute (dans le conteneur). Non définie : le port choisi dans **Paramètres → Serveur → Port**, sinon `8000`. Définie, elle l’emporte et le champ des Paramètres est verrouillé. Modifiez la partie gauche de l’association de ports pour exposer un autre port de l’hôte. Voir [Changer le port](../features/server.md#changing-the-port). |
| `DOWNLOAD_DIR` | `/downloads` | Répertoire où les fichiers audio sont enregistrés. À modifier si vous montez votre bibliothèque à un autre chemin. |
| `HOST` | `0.0.0.0` | Adresse d’écoute du serveur web. |
| `DOWNTIFY_LOG_LEVEL` | `info` | Niveau de journalisation de l’application (`debug`, `info`, `warning`, …). |
| `TZ` | `UTC` | Fuseau horaire local (nom IANA, par ex. `America/Sao_Paulo`), utilisé pour interpréter `DOWNTIFY_MONITOR_SYNC_TIME` ci-dessous. |

## Base de données

Par défaut, Downtify conserve ses données dans des fichiers SQLite sous `DATABASE_DIR`. Définissez `DATABASE_URL` pour utiliser PostgreSQL à la place ; la page [Base de données](../database.md) explique la mise en place, les migrations et où est stocké quoi.

| Variable | Valeur par défaut | Description |
|----------|---------|-------------|
| `DATABASE_URL` | _(non définie)_ | URL de connexion PostgreSQL, `postgresql://utilisateur:mot-de-passe@hôte:5432/nom` (`postgres://` fonctionne aussi). Non définie : SQLite. Définie : les magasins qui seraient sinon des fichiers SQLite (bibliothèque, surveillance, comptes, activité, Doctor) utilisent PostgreSQL. Une valeur avec un autre schéma est rejetée. L’URL n’est jamais affichée dans les messages d’erreur. |
| `DB_POOL_MIN` | `2` | Connexions que le pool PostgreSQL garde ouvertes. Doit être `0` ou plus. |
| `DB_POOL_MAX` | `20` | Nombre maximal de connexions ouvertes par le pool PostgreSQL. Doit être au moins `1` et au moins `DB_POOL_MIN`. |
| `DB_POOL_TIMEOUT` | `10` | Secondes qu’une requête attend une connexion libre avant d’échouer. |
| `DB_SEARCH_PATH` | _(non définie)_ | Schéma PostgreSQL à utiliser, pour une base partagée avec d’autres applications. Un simple identifiant seulement : lettres, chiffres et tirets bas, sans commencer par un chiffre. Non définie : le schéma par défaut du serveur (`public`). |
| `DATABASE_DIR` | `/data` | Répertoire des réglages, des caches et des fichiers SQLite. Il reste utilisé avec PostgreSQL, pour tout ce qui n’est pas une table de base de données. |
| `YTDLP_DIR` | `DATABASE_DIR/ytdlp` | Où yt-dlp télécharge, convertit et étiquette les morceaux de YouTube et SoundCloud, hors du dossier de musique. `in-progress/` contient les téléchargements inachevés (supprimés en cas d’échec et au démarrage) ; un morceau terminé passe par `completed/` vers la bibliothèque. Navidrome ne voit jamais un fichier à moitié écrit. Sur le même disque que `DOWNLOAD_DIR`, le déplacement est instantané ; sur un autre disque, le morceau est copié puis renommé à sa place. |
| `POSTGRES_PASSWORD` | `downtify` | Docker Compose uniquement (lue par le `docker-compose.yml` du dépôt, pas par le serveur) : le mot de passe de l’utilisateur `downtify` dans le service `postgres` fourni, que `DATABASE_URL` utilise aussi. Mettez-le dans un fichier `.env` à côté du fichier Compose avant le premier démarrage. PostgreSQL ne l’applique qu’à la création de son volume de données : le modifier ensuite ne change pas le mot de passe d’une base existante. |

```yaml
environment:
  - DATABASE_URL=postgresql://downtify:change-me@postgres:5432/downtify
```

## Surveillance de playlists

| Variable | Valeur par défaut | Description |
|----------|---------|-------------|
| `DOWNTIFY_MONITOR_SYNC_TIME` | _(non définie)_ | Heure de la journée (`HH:MM` sur 24 h, dans le fuseau de `TZ` ci-dessus) à laquelle doivent s’exécuter les synchronisations de la [Surveillance de playlists](../features/playlist-monitor.md#choosing-a-daily-sync-time) dont l’intervalle est d’un jour ou plus (chaque jour, semaine, 2 semaines, mois). Laissez-la non définie pour synchroniser exactement un intervalle après la vérification précédente, quelle que soit l’heure. |

```yaml
environment:
  - TZ=America/Sao_Paulo
  - DOWNTIFY_MONITOR_SYNC_TIME=03:00
```

## Applications mobiles et connexion

Voir [Applications mobiles](../features/mobile-apps.md) et [Utilisateurs et connexion](../features/users.md). La connexion est obligatoire sauf si `DOWNTIFY_DISABLE_AUTH` vaut `true` ; `DOWNTIFY_REQUIRE_SIGN_IN` des versions antérieures n’est plus utilisée (un avertissement est consigné tant qu’elle est définie).

| Variable | Valeur par défaut | Description |
|----------|---------|-------------|
| `DOWNTIFY_DISABLE_AUTH` | `false` | `true` désactive les comptes : personne ne se connecte, et quiconque atteint le serveur l’utilise en tant qu’administrateur. La page de connexion, les boutons de déconnexion, **Paramètres → Utilisateurs** et la partie compte de **Paramètres → Général** disparaissent. Les applications associées continuent de fonctionner. Remettez `false` (ou supprimez-la) et la connexion est de nouveau exigée, avec les comptes tels qu’ils étaient. Voir [Utilisateurs et connexion](../features/users.md#turning-accounts-off). |
| `DOWNTIFY_DISABLE_LOCAL_LOGIN` | `false` | `true` disables username/password login in the web UI and `POST /api/auth/token`. OIDC and app pairing remain available; current sessions and device tokens are not revoked. Requires all three OIDC credentials below. |
| `DOWNTIFY_OIDC_ISSUER` | _(unset)_ | The exact OIDC issuer URL. Enables OIDC when used with client ID and secret. |
| `DOWNTIFY_OIDC_CLIENT_ID` | _(unset)_ | OIDC confidential client ID. |
| `DOWNTIFY_OIDC_CLIENT_SECRET` | _(unset)_ | OIDC confidential client secret. |
| `DOWNTIFY_OIDC_REDIRECT_URI` | _(derived)_ | Public callback URL registered with the identity provider, normally `https://music.example.com/api/auth/oidc/callback`. Set explicitly behind a reverse proxy if needed. |
| `DOWNTIFY_OIDC_SCOPES` | `openid profile email` | Space-separated OIDC scopes. |
| `DOWNTIFY_OIDC_USERNAME_CLAIM` | `preferred_username` | Claim used for new account names, falling back to `email` and then `sub`. |
| `DOWNTIFY_OIDC_GROUPS_CLAIM` | `groups` | Claim containing group names; dotted paths are supported. |
| `DOWNTIFY_OIDC_ALLOWED_GROUPS` | _(empty)_ | Comma-separated group allowlist; unset means any authenticated provider identity may sign in. |
| `DOWNTIFY_OIDC_ADMIN_GROUPS` | _(empty)_ | Comma-separated groups mapped to Castify admins. Other OIDC users are normal users. |
| `DOWNTIFY_OIDC_ADMIN_CLAIM` | _(empty)_ | Claim that makes an identity an admin when `true` (e.g. `is_superuser` from an Authentik scope mapping). Admins may sign in outside `DOWNTIFY_OIDC_ALLOWED_GROUPS`. |
| `DOWNTIFY_TRUSTED_PROXIES` | _(non définie)_ | Adresses ou réseaux de votre proxy inverse, séparés par des virgules (par ex. `172.18.0.0/16,10.0.0.5`). Seules les requêtes issues de ceux-ci voient leurs en-têtes `X-Forwarded-For`, `X-Forwarded-Proto` et `X-Forwarded-Host` pris en compte — pour l’adresse client sur laquelle les tentatives de connexion et d’association sont limitées, l’indicateur secure du cookie de connexion et la vérification de même origine. Non définie : ces en-têtes sont ignorés. |
| `DOWNTIFY_DIRECT_STREAM_URL` | _(non définie)_ | Une autre adresse de ce serveur qui contourne le CDN ou le tunnel placé devant (p. ex. `https://audio.example.com`, un enregistrement DNS simple). Les requêtes audio d'un utilisateur connecté arrivant sur un autre nom d'hôte y sont redirigées avec une URL signée, valable pour cette session de navigateur ou cette application appairée (se déconnecter ou désappairer l'annule) : seuls la page et l'API passent par le CDN. Les adresses IP et `localhost` ne sont jamais redirigées. Le proxy devant cette adresse doit transmettre l'en-tête `Host` et uniquement les chemins audio : `/downloads/`, `/media/`, `/api/v1/tracks/<id>/stream`, `/api/stream/file`, `/api/stream/live`. |
| `DOWNTIFY_SUBSONIC_URL` | _(non définie)_ | Adresse publique d’un [Navidrome](https://www.navidrome.org/) qui lit le même dossier de musique (p. ex. `https://subsonic.example.com`). Avec elle et l’identifiant admin ci-dessous, chaque utilisateur active lui-même son accès Subsonic dans **Paramètres › Applications** : un compte Navidrome à son nom (jamais admin), un mot de passe affiché une seule fois, et ses propres playlists et titres likés recopiés en playlists privées (toutes les 10 minutes). `DOWNTIFY_SUBSONIC_NAVIDROME_URL` (facultatif) est l’adresse où Castify joint Navidrome (p. ex. `http://navidrome:4533`), `DOWNTIFY_SUBSONIC_ADMIN_USER` / `DOWNTIFY_SUBSONIC_ADMIN_PASSWORD` un identifiant admin Navidrome. Laissez désactivé l’import M3U de Navidrome, sinon tout le monde voit toutes les playlists. |
| `DOWNTIFY_DISCOVERY` | `true` | `false` cesse d’annoncer le serveur sur le réseau local (mDNS, `_downtify._tcp`), ce que les applications utilisent pour le lister sous *Trouvés sur ce réseau*. Dans le réseau bridge de Docker, l’annonce n’atteint de toute façon pas le LAN — voir [Docker Compose](docker-compose.md#finding-the-server-from-the-apps). |
| `DOWNTIFY_TRANSCODE_CACHE_MB` | `2048` | Taille maximale, en Mo, sous laquelle est maintenu le cache des copies transcodées (`/data/transcode_cache`) ; les copies lues le moins récemment partent en premier. |
| `DOWNTIFY_TRANSCODE_CONCURRENCY` | `2` | Combien de morceaux sont transcodés à la fois pour les qualités de streaming plus petites des applications. |
| `DOWNTIFY_STREAM_CACHE_MB` | `1024` | Taille maximale, en Mo, sous laquelle est maintenu le cache de l’audio diffusé (`/data/stream_cache`) ; les copies lues le moins récemment partent en premier. La diffusion via le serveur est ce qui lit les titres non téléchargés là où le navigateur lui-même ne peut pas joindre YouTube. |
| `DOWNTIFY_STREAM_CONCURRENCY` | `2` | Combien de téléchargements de diffusion peuvent s’exécuter en même temps. |

OIDC is optional. Configure the issuer, client ID and secret together; partial configuration prevents startup. The provider must allow the callback URL `https://<your-public-host>/api/auth/oidc/callback`. See [OpenID Connect](../features/users.md#openid-connect) for account linking, group mapping and a full explanation of local login options.

## Corbeille musicale

Voir [Corbeille musicale](../features/music-trash.md). Désactivée sauf si l’une de ces variables est définie.

| Variable | Défaut | Description |
|----------|---------|-------------|
| `DOWNTIFY_TRASH` | `false` | `true` active la corbeille musicale pour le dossier de téléchargements : retirer des morceaux les déplace dans une corbeille gardée 30 jours, et Castify déplace lui-même les fichiers. Tant qu’elle est active, seuls les administrateurs retirent des morceaux. |
| `DOWNTIFY_TRASH_CONFIG` | _(non définie)_ | Chemin, dans le conteneur, d’un fichier JSON listant les dossiers couverts par la corbeille et où tourne son worker (`embedded` ou `external`). Prime sur `DOWNTIFY_TRASH`. Un fichier illisible empêche le serveur de démarrer. Voir [Le fichier de configuration](../features/music-trash.md#the-configuration-file). |

## Contrôle de santé

L’image intègre un [`HEALTHCHECK` Docker](https://docs.docker.com/reference/dockerfile/#healthcheck) — aucun `--health-cmd` personnalisé n’est nécessaire. Il interroge `GET /api/health` sur le port du conteneur lui-même toutes les 30 secondes (délai d’attente de 5 secondes, 20 secondes de grâce au démarrage, 3 essais avant que le conteneur soit marqué comme non sain). `docker ps` et `docker inspect` affichent le résultat, et des outils comme le `condition: service_healthy` de Compose ou Watchtower peuvent s’en servir. Avec PostgreSQL, la vérification échoue aussi tant que la base est injoignable (`503`, voir [`GET /api/health`](../api-reference.md#get-apihealth)).

| Variable | Valeur par défaut | Description |
|----------|---------|-------------|
| `DOWNTIFY_HEALTHCHECK` | `1` | Mettez `0` pour désactiver le contrôle intégré — il indique alors toujours « sain » sans contacter le serveur. À utiliser si un contrôle externe/au niveau de l’orchestrateur (par ex. une liveness probe Kubernetes) doit être le seul à décider de la santé du conteneur. |

```yaml
environment:
  - DOWNTIFY_HEALTHCHECK=0
```

## Anti-bot / YouTube

YouTube met périodiquement à l’épreuve les téléchargeurs automatisés. Ces variables vous donnent des portes de sortie quand les valeurs par défaut cessent de fonctionner.

| Variable | Valeur par défaut | Description |
|----------|---------|-------------|
| `DOWNTIFY_FORCE_IPV4` | _(non définie)_ | Mettez `1` pour forcer yt-dlp à n’utiliser que l’IPv4. Utile quand votre hôte a une adresse IPv6 défaillante ou limitée. |
| `DOWNTIFY_YT_SLEEP_REQUESTS` | _(non définie)_ | Secondes d'attente de yt-dlp entre ses requêtes à YouTube pendant un téléchargement. Non définie, les téléchargements ne sont pas ralentis — jusqu'à ce que YouTube réponde `429 Too Many Requests` ou « Sign in to confirm you're not a bot » : ce titre est réessayé une fois avec une pause de 1 s, et tous les téléchargements restent espacés pendant les 15 minutes suivantes. Indiquez un nombre pour toujours imposer une pause (`1` est l'ancien comportement, environ 7 s de plus par titre), ou `0` pour ne jamais en faire. Pour espacer des téléchargements entiers, utilisez plutôt **Settings → Downloads → Delay between downloads**. |
| `DOWNTIFY_YT_PLAYER_CLIENTS` | `tv_samsung,visionos,ios,android,web_embedded,mweb,web,tv` | Liste, séparée par des virgules, des clients de lecteur yt-dlp à essayer, dans l’ordre. La liste par défaut de Castify privilégie déjà les clients qui fonctionnent sans runtime JavaScript. Ne la modifiez que si vous savez qu’un client précis est bloqué. |
| `DOWNTIFY_LIVE_PLAYER_CLIENTS` | `web_embedded,android` | Clients YouTube interrogés en premier quand un titre non téléchargé commence à jouer (séparés par des virgules). Moins de clients répondent plus vite ; s'ils n'ont pas d'audio, tous les clients de `DOWNTIFY_YT_PLAYER_CLIENTS` sont interrogés. |
| `DOWNTIFY_YT_PO_TOKEN` | _(non définie)_ | Jetons Proof-of-Origin pour yt-dlp, séparés par des virgules, chacun sous la forme `<client>.<context>+<token>` (par ex. `mweb.gvs+ABC123`). Nécessaires uniquement si YouTube se met à exiger des PO Tokens pour les clients que vous utilisez. |
| `DOWNTIFY_POT_PROVIDER_URL` | _(non définie)_ | URL d'un [serveur de jetons PO bgutil](https://github.com/Brainicism/bgutil-ytdlp-pot-provider) (par ex. `http://bgutil:4416`, l'image `brainicism/bgutil-ytdlp-pot-provider`). yt-dlp obtient alors des jetons PO frais pour chaque téléchargement et chaque lecture, ce qui évite « Sign in to confirm you're not a bot » sur les IP de serveurs et de VPN, sans cookies. Le plugin est inclus dans l'image Docker. |
| `DOWNTIFY_IP_ROTATE_URL` | _(non définie)_ | Adresse que Castify appelle en `POST` pour obtenir une nouvelle IP de sortie quand YouTube bloque l'actuelle avec « Sign in to confirm you're not a bot » — par ex. `http://warp:8081/rotate`, servie par `contrib/warp-control` dans un conteneur Cloudflare WARP. Le téléchargement ou la lecture bloqué est réessayé sur la nouvelle IP (jusqu'à 3 nouvelles IP chacun, 30 par heure) : l'utilisateur ne voit pas l'erreur. Des téléchargements bloqués en même temps partagent une seule rotation. |
| `DOWNTIFY_IP_ROTATE_TOKEN` | _(non définie)_ | Envoyé en `Authorization: Bearer <jeton>` à `DOWNTIFY_IP_ROTATE_URL` (le `WARP_CONTROL_TOKEN` de `contrib/warp-control`). |
| `DOWNTIFY_COOKIES_FILE` | _(non définie)_ | Chemin d’un `cookies.txt` au format Netscape **dans le conteneur**. Permet à yt-dlp de s’authentifier comme une vraie session de navigateur — nécessaire pour les titres explicites/soumis à une limite d’âge et chaque fois que YouTube impose une barrière de connexion. Prioritaire sur un fichier envoyé dans l’interface web, et rend cette section de l’interface en lecture seule. Voir [Cookies YouTube](../features/youtube-cookies.md). |
| `DOWNTIFY_COOKIES_REFRESH_MINUTES` | `15` | Fréquence, en minutes (`5`–`1440`), à laquelle l’entretien des cookies fait tourner et enregistre les cookies de session YouTube. `0` le désactive. Il rafraîchit le fichier envoyé ou celui de `DOWNTIFY_COOKIES_FILE` (s’il est accessible en écriture). Voir [Les garder fonctionnels](../features/youtube-cookies.md#keeping-them-working). |
| `DOWNTIFY_COOKIES_FROM_BROWSER` | _(non définie)_ | Nom du navigateur dont extraire les cookies (par ex. `chrome`, `firefox`). Exige que le magasin de cookies du navigateur soit accessible dans le conteneur ; c’est donc rarement utilisable avec Docker. |

::: tip Vous n’en avez probablement pas besoin
Vous pouvez envoyer un `cookies.txt` directement depuis **Paramètres → Cookies YouTube** dans l’interface web. Il est stocké dans `/data` (il survit donc aux mises à jour du conteneur), n’a besoin ni de bind mount ni de chemin de conteneur, et fonctionne de la même façon sous Windows, macOS et Linux. Les variables ci-dessus restent prises en charge pour les déploiements qui préfèrent gérer le fichier eux-mêmes.
:::

## Exemple : Docker Compose avec réglages anti-bot

```yaml
services:
  downtify:
    image: ghcr.io/henriquesebastiao/downtify:latest
    ports:
      - '8000:8000'
    volumes:
      - ./downloads:/downloads
      - downtify_data:/data
      - ./cookies.txt:/cookies.txt
    environment:
      - DOWNTIFY_FORCE_IPV4=1
      - DOWNTIFY_COOKIES_FILE=/cookies.txt
    restart: unless-stopped
```

## Obtenir un cookies.txt

Utilisez une extension de navigateur comme [Get cookies.txt LOCALLY](https://chrome.google.com/webstore/detail/get-cookiestxt-locally/cclelndahbckbenkjhflpdbgdldlbecc) (Chrome) ou [cookies.txt](https://addons.mozilla.org/en-US/firefox/addon/cookies-txt/) (Firefox). Exportez depuis `youtube.com` connecté à un vrai compte Google, puis envoyez le fichier dans **Paramètres → Cookies YouTube** ou montez-le dans le conteneur comme indiqué ci-dessus.

Voir [Cookies YouTube](../features/youtube-cookies.md) pour le pas-à-pas complet, et [Dépannage](../troubleshooting.md) quand les téléchargements échouent encore.

::: warning
Gardez votre `cookies.txt` privé — il contient des jetons de session qui donnent accès à votre compte Google.
:::
