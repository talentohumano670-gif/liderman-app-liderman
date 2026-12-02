#!/bin/sh
# Restaurar un respaldo:  BACKUP_PASSPHRASE=... PGHOST=... PGUSER=... PGPASSWORD=... PGDATABASE=... ./restore.sh archivo.sql.gz.enc
set -eu
: "${BACKUP_PASSPHRASE:?Defina BACKUP_PASSPHRASE}"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$1" | gunzip | psql -v ON_ERROR_STOP=1
