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
