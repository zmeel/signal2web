#!/usr/bin/env bash
# Puts back a backup made with backup.sh.
#
#   sudo ./scripts/restore.sh <file>
#
# The current data is not deleted, but moved to a folder next to it.
set -euo pipefail

if [ $# -ne 1 ] || [ ! -f "$1" ]; then
  echo 'Usage: sudo ./scripts/restore.sh <file>' >&2
  exit 1
fi
file=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")

# shellcheck source=scripts/shared.sh
source "$(dirname "${BASH_SOURCE[0]}")/shared.sh"
require_root
umask 077
# On a new machine, the settings come first: they say where the data belongs.
if [ ! -f .env ]; then
  if tar --extract --file "$file" .env 2>/dev/null; then
    chmod 600 .env
  else
    echo 'This backup contains no settings.'
  fi
fi
data=$(find_data_root)
[ -f "$data/secrets/master.key" ] ||
  fail "Put back the master key first: $data/secrets/master.key"

# Unpacked next to the current data, so a damaged backup changes nothing.
restored="$data/restored-$(date +%Y-%m-%d-%H%M%S)"
previous="$data/before-$(basename "$restored")"
mkdir "$restored"
trap 'rm -rf "$restored"' EXIT
tar --extract --numeric-owner --preserve-permissions --file "$file" -C "$restored" \
  app-data signal-data

docker compose down
mkdir "$previous"
for name in app-data signal-data; do
  if [ -e "$data/$name" ]; then mv "$data/$name" "$previous/"; fi
  mv "$restored/$name" "$data/$name"
done

docker compose up -d --build --wait
echo "Restored. The data from before is in $previous"
echo 'Delete that folder once everything works.'
