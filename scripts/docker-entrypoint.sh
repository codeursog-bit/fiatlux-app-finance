#!/bin/sh
set -e

if [ -n "$DATABASE_URL" ]; then
  echo "[MotoParc] Application des migrations PostgreSQL..."
  npx prisma migrate deploy

  if [ -n "$ADMIN_EMAIL" ] && [ -n "$ADMIN_PASSWORD" ]; then
    echo "[MotoParc] Synchronisation du compte administrateur..."
    npx tsx prisma/seed.ts
  fi
fi

exec "$@"
