#!/bin/sh
# Restore an archive produced by scripts/backup.sh.
#
# Usage: scripts/restore.sh ARCHIVE.tar.gz | -      ("-" reads the archive from stdin)
#
# STOP THE SERVER FIRST. The current database is kept next to the original as
# <db>.pre-restore-<timestamp> (with its -wal/-shm files); the contents of the
# uploads directory are replaced by the archive's uploads/.
#
# Environment: LMS_DB, LMS_UPLOADS (same defaults as backup.sh).
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
DB=${LMS_DB:-$ROOT/data.db}
UPLOADS=${LMS_UPLOADS:-$ROOT/uploads}
SRC=${1:-}

log() { printf '%s restore: %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >&2; }
die() { log "ERROR: $*"; exit 1; }

[ -n "$SRC" ] || die "usage: $0 ARCHIVE.tar.gz | -"
[ "$SRC" = "-" ] || [ -f "$SRC" ] || die "archive not found: $SRC"

WORK=$(mktemp -d "${TMPDIR:-/tmp}/lms-restore.XXXXXX")
trap 'rm -rf "$WORK"' EXIT
trap 'exit 130' INT TERM

log "extracting"
if [ "$SRC" = "-" ]; then tar -C "$WORK" -xzf -; else tar -C "$WORK" -xzf "$SRC"; fi
[ -f "$WORK/data.db" ] || die "archive has no data.db"
[ -d "$WORK/uploads" ] || die "archive has no uploads/"

node --disable-warning=ExperimentalWarning -e '
  const { DatabaseSync } = require("node:sqlite");
  try {
    const db = new DatabaseSync(process.argv[1], { readOnly: true });
    const ok = Object.values(db.prepare("PRAGMA integrity_check").get())[0];
    if (ok !== "ok") { console.error("integrity_check: " + ok); process.exit(1); }
  } catch (e) { console.error(e.message); process.exit(1); }
' "$WORK/data.db" || die "archived database failed integrity_check; nothing changed"

STAMP=$(date -u +%Y%m%dT%H%M%SZ)
mkdir -p "$(dirname -- "$DB")" "$UPLOADS"
if [ -f "$DB" ]; then
  for f in "$DB" "$DB-wal" "$DB-shm"; do
    [ ! -e "$f" ] || mv -- "$f" "$f.pre-restore-$STAMP"
  done
  log "previous database kept as $DB.pre-restore-$STAMP"
fi
cp "$WORK/data.db" "$DB.restoring"
mv "$DB.restoring" "$DB"

# Replace contents (uploads may be a volume mount point, so the dir itself stays).
find "$UPLOADS" -mindepth 1 -maxdepth 1 ! -name .gitkeep -exec rm -rf -- {} +
cp -R "$WORK/uploads/." "$UPLOADS/"
log "restored $DB and $UPLOADS; start the server"
