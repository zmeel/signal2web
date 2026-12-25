#!/usr/bin/env bash
# Makes a backup of all data, except the master key.
#
#   sudo ./scripts/backup.sh <folder> [number of backups to keep]
#
# The app stops for a moment, because a copy of a database in use can be damaged.
# Messages that arrive meanwhile wait at Signal.
set -euo pipefail

usage='Usage: sudo ./scripts/backup.sh <folder> [number of backups to keep]'
if [ $# -lt 1 ] || [ ! -d "$1" ]; then
  echo "$usage" >&2
  exit 1
fi
folder=$(cd "$1" && pwd)
keep=${2:-}

# shellcheck source=scripts/shared.sh
source "$(dirname "${BASH_SOURCE[0]}")/shared.sh"
require_root
[[ -z "$keep" || "$keep" =~ ^[1-9][0-9]*$ ]] || fail "$usage"
data=$(find_data_root)

# Readable by root only: a backup is as private as the data itself.
umask 077
file="$folder/signal2web-$(date +%Y-%m-%d-%H%M%S).tar"

finish() {
  rm -f "$file.partial"
  if [ -n "$running" ]; then docker compose start; fi
}

running=$(docker compose ps --status running --quiet)
trap finish EXIT
if [ -n "$running" ]; then docker compose stop; fi

settings=()
if [ -f .env ]; then settings=(-C "$project" .env); fi
tar --create --numeric-owner --file "$file.partial" \
  -C "$data" app-data signal-data "${settings[@]}"
tar --list --file "$file.partial" >/dev/null
# Only a complete backup gets its real name.
mv "$file.partial" "$file"
echo "Backup: $file"

if [ -n "$keep" ]; then
  find "$folder" -maxdepth 1 -type f -name 'signal2web-????-??-??-??????.tar' |
    sort --reverse | tail -n "+$((keep + 1))" | while read -r old; do rm -- "$old"; done
fi
echo 'The master key is not included. Keep a copy of secrets/master.key somewhere else.'
