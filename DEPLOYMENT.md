# MotoParc — Guide d'installation, de déploiement et de synchronisation

MotoParc est une application **100 % offline-first** : votre téléphone conserve toutes ses données dans IndexedDB et fonctionne sans connexion internet. Vous pouvez héberger le serveur **sur votre propre PC Windows** (nœud local), **dans le cloud** (nœud cloud), ou **les deux en synchronisation automatique**.

---

## 1. Architecture de synchronisation

```
Téléphone (PWA / IndexedDB)
   │  Synchronisation dès qu'un serveur est joignable
   ▼
Serveur Local PC (Next.js + PostgreSQL, NODE_ROLE=local)
   │  Worker d'arrière-plan toutes les 60 s (anti-écho + backoff)
   ▼
Serveur Cloud (Next.js + PostgreSQL, NODE_ROLE=cloud)
```

- Chaque entité possède un `id` UUID généré côté client, `createdAt`, `updatedAt`, `deletedAt` (suppression douce) et `syncStatus`.
- Résolution de conflit : **dernière modification gagne** (`updatedAt` borné côté serveur pour éviter les dérives d'horloge).
- Toutes les écritures passent d'abord par Dexie (IndexedDB) dans une transaction atomique avec la file d'attente `outbox`.

---

## 2. Préparer les variables d'environnement

Copiez `.env.example` vers `.env` et générez deux secrets uniques de 64 caractères hexadécimaux :

```bash
cp .env.example .env
# Sur Linux / macOS / Git Bash :
openssl rand -hex 32   # -> AUTH_SECRET
openssl rand -hex 32   # -> PEER_TOKEN
```

Sur Windows PowerShell (si `openssl` n'est pas installé) :
```powershell
-join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) })
```

Renseignez dans `.env` :
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` (min. 8 caractères), `ADMIN_NAME`
- `AUTH_SECRET` et `PEER_TOKEN` (identique sur le PC local et le serveur cloud)
- `NODE_ROLE="local"` sur le PC (ou `"cloud"` sur le VPS)
- `PEER_URL="https://votre-serveur-cloud.exemple.com"` sur le PC uniquement si vous reliez un serveur cloud.

---

## 3. Option A — Serveur local sur PC Windows avec Docker Desktop (recommandé)

1. Installez **Docker Desktop pour Windows** (avec WSL2 activé).
2. Placez le dossier du projet par exemple dans `C:\MotoParc`.
3. Vérifiez votre fichier `.env` dans `C:\MotoParc\.env`.
4. Lancez les conteneurs :
   ```powershell
   docker compose up -d --build
   ```
   PostgreSQL 16 démarre, les migrations Prisma et le compte administrateur sont appliqués automatiquement au premier démarrage.
5. L'application est accessible sur `http://localhost:3000`.
6. Mise à jour future :
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\update-local.ps1
   ```

---

## 4. Option B — Serveur local natif sur PC Windows (Node.js + PostgreSQL + PM2)

1. Installez **Node.js 22 LTS** et **PostgreSQL 16** (téléchargeur officiel Windows).
2. Créez la base de données PostgreSQL `motoparc` et l'utilisateur `motoparc`.
3. Configurez `.env` avec `DATABASE_URL="postgresql://motoparc:VOTRE_MDP@localhost:5432/motoparc?schema=public"`.
4. Installez, migrez et compilez :
   ```powershell
   npm ci
   npx prisma generate
   npx prisma migrate deploy
   npx prisma db seed
   npm run build
   ```
5. Démarrez avec **PM2** pour que le serveur redémarre automatiquement avec Windows :
   ```powershell
   npm install -g pm2
   pm2 start npm --name "motoparc" -- start
   pm2 save
   ```
   *(Pour lancer automatiquement au démarrage de Windows, utilisez `pm2-startup install` ou le Planificateur de tâches Windows.)*

---

## 5. Réseau local, pare-feu, IP fixe et HTTPS (obligatoire pour la PWA)

Les navigateurs mobiles exigent **HTTPS** (sauf sur l'appareil lui-même via `localhost`) pour installer une PWA et activer le Service Worker hors ligne.

### A. IP fixe et pare-feu Windows
1. Dans la page **Paramètres** de votre box Internet / routeur Wi-Fi, associez une **réservation DHCP (IP fixe)** à l'adresse MAC du PC (ex. `192.168.1.50`).
2. Ouvrez le port `443` (HTTPS Caddy) et `3000` dans le Pare-feu Windows (profil **Réseau privé** uniquement) :
   ```powershell
   New-NetFirewallRule -DisplayName "MotoParc HTTPS" -Direction Inbound -LocalPort 443 -Protocol TCP -Action Allow -Profile Private
   ```

### B. HTTPS local avec Caddy + mkcert
1. Installez **mkcert** (`choco install mkcert` ou binaire GitHub) et **Caddy** (`choco install caddy` ou profil Docker `--profile https`).
2. Générez la racine de confiance et le certificat du PC (remplacez par l'IP fixe du PC) :
   ```powershell
   mkcert -install
   mkdir certs
   mkcert -cert-file certs\motoparc.pem -key-file certs\motoparc-key.pem 192.168.1.50 motoparc.local localhost 127.0.0.1
   ```
3. Démarrez Caddy :
   - Avec Docker : `docker compose --profile https up -d`
   - En natif : `caddy run --config Caddyfile`
4. **Installer le certificat racine sur votre téléphone** (pour qu'il fasse confiance à `https://192.168.1.50`) :
   - Trouvez le fichier `rootCA.pem` avec `mkcert -CAROOT`.
   - Transférez `rootCA.pem` sur le téléphone (USB, câble ou partage local).
   - **Android** : *Paramètres > Sécurité > Chiffrement et identifiants > Installer un certificat > Certificat CA*.
   - **iPhone (iOS)** : Ouvrez le fichier `.pem` pour installer le profil, puis *Réglages > Général > Informations > Réglages des certificats > Activer l'approbation complète*.

### Alternative simple : Tailscale (sans ouvrir de port ni box fixe)
Installez **Tailscale** sur le PC et sur votre téléphone. Activez **Tailscale HTTPS** (`tailscale serve https / http://localhost:3000`) : vous obtenez une adresse HTTPS valide partout (`https://mon-pc.tailnet.ts.net`) sans manipuler de certificats manuels.

---

## 6. Sauvegardes automatiques et restauration

### Sauvegarde quotidienne sur Windows
Exécutez une fois en PowerShell Administrateur :
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\register-backup-task.ps1
```
Une sauvegarde compressée est créée chaque nuit à **02h00** dans `./backups/`, en conservant les **14 derniers jours**.

### Restaurer une sauvegarde PostgreSQL
```powershell
# Exemple avec Docker (décompressez d'abord le .zip en .sql) :
Get-Content .\backups\motoparc_YYYYMMDD_HHMMSS.sql | docker exec -i motoparc-postgres psql -U motoparc -d motoparc
```

---

## 7. Déploiement Cloud et synchronisation nœud-à-nœud

### Option 1 — VPS Linux (Ubuntu + Docker + Caddy)
1. Clonez le dépôt sur le VPS, configurez `.env` avec :
   - `NODE_ROLE="cloud"`
   - `NODE_ID="cloud-vps-01"`
   - `PEER_TOKEN="<même jeton 64 hex que le PC local>"`
   - `CADDY_DOMAIN="parc.votre-domaine.com"`
2. Modifiez la ligne `tls /certs/...` du `Caddyfile` (supprimez-la pour utiliser Let's Encrypt automatique avec votre nom de domaine).
3. Lancez `docker compose --profile https up -d --build`.

### Option 2 — Vercel + PostgreSQL managé (Neon)
1. Créez une base PostgreSQL sur **Neon** et copiez `DATABASE_URL`.
2. Déployez le dépôt Next.js sur **Vercel** avec les variables d'environnement (`DATABASE_URL`, `AUTH_SECRET`, `PEER_TOKEN`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ROLE="cloud"`, `NODE_ID="cloud-vercel"`).
3. Exécutez `npx prisma migrate deploy` et `npx prisma db seed` depuis votre poste vers la base cloud.
4. Sur le PC local, renseignez `PEER_URL="https://votre-app.vercel.app"` et `PEER_TOKEN` identique, puis redémarrez le serveur local : la synchronisation bidirectionnelle s'exécute automatiquement toutes les 60 secondes.

---

## 8. Installer l'application (PWA) sur téléphone

Une fois connecté en HTTPS sur votre téléphone (`https://192.168.1.50` ou votre URL cloud) :

- **Android (Chrome)** : Touchez le bouton **Installer l'application** dans *Paramètres* ou le menu `⋮ > Ajouter à l'écran d'accueil / Installer l'application`.
- **iPhone / iPad (Safari)** : Touchez le bouton **Partager** (`□↑`) en bas de l'écran, puis **Sur l'écran d'accueil**.

Après le premier chargement et la première connexion, vous pouvez couper totalement le Wi-Fi et la 4G : toutes les fiches, graphiques, saisies et exports PDF/CSV fonctionnent hors ligne grâce à IndexedDB et au Service Worker.
