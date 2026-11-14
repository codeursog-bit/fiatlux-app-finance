# MotoParc

Gestion de flotte de motos : motos, chauffeurs, recettes, dépenses, pannes, tableau de bord financier.
Fonctionne hors connexion (données stockées sur l'appareil) et se synchronise avec un serveur PostgreSQL
installé sur un PC ou dans le cloud.

## Démarrage rapide (PC, avec Docker)

```bash
cp .env.example .env        # puis remplir les mots de passe et générer AUTH_SECRET / PEER_TOKEN
docker compose up -d --build
```

Ouvrir http://localhost:3000 et se connecter avec ADMIN_EMAIL / ADMIN_PASSWORD (créés au démarrage).

## Développement

```bash
npm install
npx prisma migrate deploy && npx prisma db seed
npm run dev
npm test        # tests automatiques de la synchronisation, des données locales et des calculs
npm run lint    # vérification des types
```

Le guide complet (PC local, HTTPS pour la PWA, VPS, Vercel, sauvegardes) est dans `DEPLOYMENT.md`.
