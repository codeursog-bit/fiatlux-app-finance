#!/usr/bin/env sh
set -eu

# Sauvegarde PostgreSQL compressée (conserve les 14 dernières sauvegardes)
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/motoparc_${TIMESTAMP}.sql.gz"

mkdir -p "$BACKUP_DIR"

if [ -n "${DATABASE_URL:-}" ]; then
  pg_dump "$DATABASE_URL" --no-owner --no-acl | gzip > "$OUT_FILE"
elif command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -q '^motoparc-postgres$'; then
  docker exec motoparc-postgres pg_dump -U "${POSTGRES_USER:-motoparc}" -d "${POSTGRES_DB:-motoparc}" --no-owner --no-acl | gzip > "$OUT_FILE"
else
  echo "Erreur : DATABASE_URL non défini et conteneur motoparc-postgres inactif." >&2
  exit 1
fi

if [ ! -s "$OUT_FILE" ]; then
  echo "Erreur : fichier de sauvegarde vide ($OUT_FILE)." >&2
  rm -f "$OUT_FILE"
  exit 1
fi

echo "Sauvegarde créée : $OUT_FILE"

# Nettoyage des sauvegardes excédant 14 fichiers
ls -1t "${BACKUP_DIR}"/motoparc_*.sql.gz 2>/dev/null | tail -n +$((RETENTION_DAYS + 1)) | xargs -r rm -f
echo "Rotation terminée (conservation des ${RETENTION_DAYS} dernières sauvegardes)."
