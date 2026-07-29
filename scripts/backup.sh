#!/usr/bin/env bash

set -euo pipefail
umask 077

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${STORAGE_ROOT:?STORAGE_ROOT is required}"

backup_root="${BACKUP_DIR:-/var/backups/homework-quality-reviewer}"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
target="${backup_root}/${timestamp}"

if [[ "${STORAGE_ROOT}" != /* || "${STORAGE_ROOT}" == "/" || "${backup_root}" != /* || "${backup_root}" == "/" ]]; then
  echo "STORAGE_ROOT and BACKUP_DIR must be non-root absolute paths" >&2
  exit 1
fi

mkdir -p "${backup_root}"
temporary="$(mktemp -d "${backup_root}/.${timestamp}.XXXXXX")"
trap 'rm -rf -- "${temporary}"' EXIT

pg_dump --format=custom --no-owner --file="${temporary}/database.dump" "${DATABASE_URL}"
tar -C "${STORAGE_ROOT}" -czf "${temporary}/images.tar.gz" .
(
  cd "${temporary}"
  sha256sum database.dump images.tar.gz > SHA256SUMS
)

mv "${temporary}" "${target}"
trap - EXIT
echo "Backup written to ${target}"
