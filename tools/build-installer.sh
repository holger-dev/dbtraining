#!/usr/bin/env bash
# Baut dist/sql-labor-install.sh: install.sh + alle Programmdateien als eingebettetes tar.xz (base64).
# So reicht EINE Datei auf dem Server (kein Zip, kein git clone noetig).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/sql-labor" "$ROOT/dist"
rsync -a --exclude node_modules --exclude .env --exclude .git --exclude dist --exclude tools \
  --exclude letsencrypt --exclude backups --exclude 'install*.sh' "$ROOT/" "$TMP/sql-labor/"
tar -C "$TMP" -cJf "$TMP/payload.tar.xz" sql-labor
OUT="$ROOT/dist/sql-labor-install.sh"
{ cat "$ROOT/install.sh"; echo "# ------- ab hier: eingebettete Programmdateien (nicht verändern) -------"; echo "__SQL_LABOR_PAYLOAD__"; base64 -w 76 "$TMP/payload.tar.xz"; } > "$OUT"
chmod +x "$OUT"
echo "Gebaut: $OUT ($(du -h "$OUT" | cut -f1), Version $(cat "$ROOT/VERSION"))"
