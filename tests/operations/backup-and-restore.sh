#!/usr/bin/env bash
# Checks installing, backing up and restoring with the real compose.yaml, following the
# README. No Signal account is involved. Needs root and Docker, and a machine on which
# Signal2Web is not running, because it uses the same names.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

fail() {
  echo "FAILED: $1" >&2
  exit 1
}

[ -z "$(docker ps --quiet --filter label=com.docker.compose.project=signal2web)" ] ||
  fail 'Signal2Web is already running here'

work=$(mktemp -d)
export DATA_ROOT="$work/data" ORIGIN=https://chat.example.com APP_PORT=3999
trap 'docker compose down; rm -rf "$work"' EXIT

mkdir -p "$DATA_ROOT"/{app-data,signal-data,secrets} "$work/backups"
# Like a NAS that lets everyone read new files in a shared folder, whatever umask says.
setfacl --default --modify u::rwx,g::rwx,o::rwx "$work/backups"
openssl rand -base64 32 >"$DATA_ROOT/secrets/master.key"
chown -R 10001:10001 "$DATA_ROOT"/{app-data,secrets}
chown -R 1000:1000 "$DATA_ROOT/signal-data"
chmod 700 "$DATA_ROOT"/{app-data,signal-data,secrets}

is_healthy() {
  curl --fail --silent --retry 5 --retry-all-errors http://127.0.0.1:3999/healthz >/dev/null
}

docker compose up -d --build --wait
is_healthy || fail 'the app does not run after installing'
docker compose exec -T app node src/cli/create-invite.ts admin >/dev/null
echo first >"$DATA_ROOT/signal-data/marker"

./scripts/backup.sh "$work/backups"
is_healthy || fail 'the app does not run after a backup'
backup=$(find "$work/backups" -name '*.tar')
[ "$(stat --format '%a' "$backup")" = 600 ] || fail 'others can read the backup'
[[ "$(tar --list --file "$backup")" != *master.key* ]] || fail 'contains the master key'

count_invites() {
  docker compose exec -T app node -e "
    const { DatabaseSync } = require('node:sqlite');
    const database = new DatabaseSync('/data/signal2web.db', { readOnly: true });
    console.log(database.prepare('SELECT count(*) AS total FROM invites').get().total);"
}

# Changes after the backup have to disappear.
docker compose exec -T app node src/cli/create-invite.ts admin >/dev/null
echo second >"$DATA_ROOT/signal-data/marker"
[ "$(count_invites)" = 2 ] || fail 'the second invite was not stored'

head --bytes 5000 "$backup" >"$work/damaged.tar"
if ./scripts/restore.sh "$work/damaged.tar"; then fail 'accepted a damaged backup'; fi
[ "$(count_invites)" = 2 ] || fail 'a damaged backup changed the data'

./scripts/restore.sh "$backup"
is_healthy || fail 'the app does not run after restoring'
[ "$(count_invites)" = 1 ] || fail 'the database was not restored'
[ "$(cat "$DATA_ROOT/signal-data/marker")" = first ] || fail 'signal-data was not restored'
[ "$(stat --format '%u %a' "$DATA_ROOT/app-data")" = '10001 700' ] || fail 'wrong owner'
[ -n "$(find "$DATA_ROOT" -path '*before-restored*' -name marker)" ] || fail 'old data is gone'

# Stands in for Docker, and refuses to start the containers the first time.
mkdir "$work/bin"
cat >"$work/bin/docker" <<END
#!/bin/sh
if [ "\$*" = 'compose start' ] && mkdir '$work/refused' 2>/dev/null; then exit 1; fi
exec '$(command -v docker)' "\$@"
END
chmod +x "$work/bin/docker"
PATH="$work/bin:$PATH" ./scripts/backup.sh "$work/backups"
[ -d "$work/refused" ] || fail 'the first start was not refused'
is_healthy || fail 'the app stays off when starting fails once'

for _ in 1 2; do
  sleep 1
  ./scripts/backup.sh "$work/backups" 2
done
[ "$(find "$work/backups" -name '*.tar' | wc -l)" = 2 ] || fail 'old backups were not removed'
echo 'Backup and restore work.'
