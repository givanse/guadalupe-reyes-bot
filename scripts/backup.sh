#!/usr/bin/env bash
set -euo pipefail

DATA_DIR="${DATA_DIR:-./data}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
BACKUP_KEEP="${BACKUP_KEEP:-14}"

die() {
  printf '%s\n' "$1" >&2
  exit 1
}

if ! command -v sqlite3 >/dev/null 2>&1; then
  die "sqlite3 is not installed. Install the sqlite3 CLI, then run this script again."
fi

if ! [[ "${BACKUP_KEEP}" =~ ^[0-9]+$ ]]; then
  die "BACKUP_KEEP must be a non-negative integer, got '${BACKUP_KEEP}'."
fi

bot_db="${DATA_DIR}/bot.sqlite"
auth_db="${DATA_DIR}/auth/auth.sqlite"

if [[ ! -f "${bot_db}" ]]; then
  die "bot database not found at ${bot_db}"
fi

tmpdir="$(mktemp -d)"
cleanup() {
  rm -rf "${tmpdir}"
}
trap cleanup EXIT

case "${tmpdir}" in
  *[[:space:]]*)
    die "backup temp dir contains whitespace: ${tmpdir}"
    ;;
esac

sqlite3 "${bot_db}" ".backup ${tmpdir}/bot.sqlite"

if [[ -f "${auth_db}" ]]; then
  sqlite3 "${auth_db}" ".backup ${tmpdir}/auth.sqlite"
else
  printf 'warning: auth database not found at %s, skipping it\n' "${auth_db}" >&2
fi

mkdir -p "${BACKUP_DIR}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
archive="${BACKUP_DIR}/bot-backup-${stamp}.tar.gz"

files=(bot.sqlite)
if [[ -f "${tmpdir}/auth.sqlite" ]]; then
  files+=(auth.sqlite)
fi
tar -C "${tmpdir}" -czf "${archive}" "${files[@]}"

shopt -s nullglob
archives=("${BACKUP_DIR}"/bot-backup-*.tar.gz)
shopt -u nullglob

if [[ "${#archives[@]}" -gt "${BACKUP_KEEP}" ]]; then
  remove=$((${#archives[@]} - BACKUP_KEEP))
  index=0
  for path in "${archives[@]}"; do
    if [[ "${index}" -ge "${remove}" ]]; then
      break
    fi
    rm -f "${path}"
    index=$((index + 1))
  done
fi

if [[ -n "${BACKUP_BUCKET:-}" ]]; then
  case "${BACKUP_BUCKET}" in
    gs://*)
      ;;
    *)
      die "BACKUP_BUCKET must be a gs:// path, got '${BACKUP_BUCKET}'."
      ;;
  esac
  gcloud storage cp "${archive}" "${BACKUP_BUCKET%/}/$(basename "${archive}")"
fi
