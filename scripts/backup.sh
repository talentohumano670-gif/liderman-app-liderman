#!/bin/sh
# Respaldo diario cifrado de PostgreSQL (proforma §7.1 A.8.13): pg_dump → gzip → AES-256 (openssl, PBKDF2).
# Variables: PGHOST PGUSER PGPASSWORD PGDATABASE BACKUP_PASSPHRASE BACKUP_DIR (por defecto /backups) BACKUP_KEEP_DAYS (30)
set -eu
: "${BACKUP_PASSPHRASE:?Defina BACKUP_PASSPHRASE}"
DIR="${BACKUP_DIR:-/backups}"; KEEP="${BACKUP_KEEP_DAYS:-30}"
mkdir -p "$DIR"
FILE="$DIR/liderman-$(date -u +%Y%m%d-%H%M%S).sql.gz.enc"
pg_dump --no-owner --format=plain | gzip -9 | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -out "$FILE"
# Prueba de restauración: el archivo debe descifrarse y descomprimirse completo.
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$FILE" | gunzip -t
find "$DIR" -name 'liderman-*.sql.gz.enc' -mtime +"$KEEP" -delete
echo "Respaldo OK: $FILE"

# Copia fuera del servidor (S3 compatible: AWS S3, DigitalOcean Spaces, Backblaze B2, Wasabi…).
# Protege contra pérdida del servidor, borrado accidental o ransomware. El archivo ya va cifrado (AES-256),
# así que el proveedor de almacenamiento no puede leerlo. Variables: BACKUP_S3_BUCKET, BACKUP_S3_ENDPOINT
# (vacío para AWS), AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_DEFAULT_REGION.
if [ -n "${BACKUP_S3_BUCKET:-}" ]; then
  command -v aws >/dev/null 2>&1 || { echo "Instalando cliente S3…"; (apt-get update -qq && apt-get install -y -qq awscli >/dev/null) || pip install -q awscli; }
  EP=""; [ -n "${BACKUP_S3_ENDPOINT:-}" ] && EP="--endpoint-url $BACKUP_S3_ENDPOINT"
  # shellcheck disable=SC2086
  aws s3 cp "$FILE" "s3://$BACKUP_S3_BUCKET/liderman/$(basename "$FILE")" $EP --only-show-errors
  echo "Copia externa OK: s3://$BACKUP_S3_BUCKET/liderman/$(basename "$FILE")"
fi
