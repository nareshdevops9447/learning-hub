#!/bin/sh
# Online backup of the LMS: SQLite snapshot (VACUUM INTO) + uploads/ archive.
#
# Usage: scripts/backup.sh [DEST_DIR | -]
#   DEST_DIR  directory for lms-backup-<UTC timestamp>.tar.gz (default: ./backups)
#   -         write the archive to stdout (e.g. `docker compose exec -T lms ... - > x.tar.gz`)
#
# Environment:
#   LMS_DB       database file      (default: <app root>/data.db, same as the server)
#   LMS_UPLOADS  uploads directory  (default: <app root>/uploads)
#   BACKUP_KEEP  keep only the newest N archives in DEST_DIR (default: 0 = keep all)
#
# Archive layout: data.db (consistent, integrity-checked snapshot) and uploads/.
# Safe while the server is running. Needs only node (>= 22.13), tar and gzip.
# Progress goes to stderr; stdout is reserved for the archive in "-" mode.
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
DB=${LMS_DB:-$ROOT/data.db}
UPLOADS=${LMS_UPLOADS:-$ROOT/uploads}
DEST=${1:-./backups}
KEEP=${BACKUP_KEEP:-0}

log() { printf '%s backup: %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >&2; }
die() { log "ERROR: $*"; exit 1; }

[ -f "$DB" ] || die "database not found: $DB"
[ -d "$UPLOADS" ] || die "uploads directory not found: $UPLOADS"
case $KEEP in ''|*[!0-9]*) die "BACKUP_KEEP must be a non-negative integer" ;; esac

STAMP=$(date -u +%Y%m%dT%H%M%SZ)
WORK=$(mktemp -d "${TMPDIR:-/tmp}/lms-backup.XXXXXX")
PARTIAL=
cleanup() { rm -rf "$WORK"; [ -z "$PARTIAL" ] || rm -f "$PARTIAL"; }
trap cleanup EXIT
trap 'exit 130' INT TERM

log "snapshot $DB"
node --disable-warning=ExperimentalWarning -e '
  const { DatabaseSync } = require("node:sqlite");
  const [src, out] = process.argv.slice(1);
  const db = new DatabaseSync(src, { readOnly: true });
  db.exec("PRAGMA busy_timeout = 10000");
  db.prepare("VACUUM INTO ?").run(out);
  db.close();
  const copy = new DatabaseSync(out, { readOnly: true });
  const res = copy.prepare("PRAGMA integrity_check").get();
  const ok = Object.values(res)[0];
  if (ok !== "ok") { console.error("integrity_check: " + ok); process.exit(1); }
  copy.close();
' "$DB" "$WORK/data.db" || die "database snapshot failed"

# Symlink + tar -h stores uploads/ under a fixed name without copying the files.
ln -s "$UPLOADS" "$WORK/uploads"

if [ "$DEST" = "-" ]; then
  log "writing archive to stdout"
  tar -C "$WORK" -czhf - data.db uploads
  log "done"
  exit 0
fi

mkdir -p "$DEST"
OUT="$DEST/lms-backup-$STAMP.tar.gz"
PARTIAL="$OUT.partial"
tar -C "$WORK" -czhf "$PARTIAL" data.db uploads
mv "$PARTIAL" "$OUT"
PARTIAL=
log "wrote $OUT ($(du -h "$OUT" | cut -f1))"

if [ "$KEEP" -gt 0 ]; then
  # Timestamped names sort chronologically; delete all but the newest $KEEP.
  ls -1 "$DEST"/lms-backup-*.tar.gz 2>/dev/null | sort -r | tail -n +"$((KEEP + 1))" |
    while IFS= read -r old; do log "pruning $old"; rm -f -- "$old"; done
fi
