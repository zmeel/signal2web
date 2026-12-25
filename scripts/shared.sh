# Shared by the scripts for backup and restore. Not meant to be run by itself.
# shellcheck shell=bash

project=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "$project" || exit 1

fail() {
  echo "$1" >&2
  exit 1
}

# The folder with app-data, signal-data and secrets, as compose.yaml uses it.
find_data_root() {
  local value=${DATA_ROOT:-}
  if [ -z "$value" ] && [ -f .env ]; then
    value=$(sed -n 's/^DATA_ROOT=//p' .env | tail -n 1 | tr -d "\"'\r")
  fi
  cd "${value:-.}" && pwd
}

require_root() {
  # The data belongs to the users inside the containers, which only root can preserve.
  [ "$(id -u)" -eq 0 ] || fail 'Run this with sudo.'
}
