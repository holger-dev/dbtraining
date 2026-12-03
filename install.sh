#!/usr/bin/env bash
# =====================================================================
#  SQL-Labor – Installation auf einem frischen Ubuntu-Server (22.04/24.04)
#
#  Installiert: Docker + Compose, Firewall (ufw), Traefik mit automatischem
#  Let's-Encrypt-HTTPS, MariaDB und die Lern-App. Richtet ein taegliches
#  Datenbank-Backup ein.
#
#  Aufruf (als root):
#     bash install.sh          (eigenständige Datei mit eingebetteten Programmdateien)
#  oder im ausgecheckten Repository:
#     sudo ./install.sh
#
#  Erneuter Aufruf = Update: vorher automatisches Backup, Passwoerter und Daten bleiben.
# =====================================================================
set -euo pipefail

APP_DIR=/opt/sql-labor
DEFAULT_DOMAIN=dbtraining.heidkamp.dev
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

c_ok()   { printf '\033[1;32m✔ %s\033[0m\n' "$*"; }
c_info() { printf '\033[1;36m➜ %s\033[0m\n' "$*"; }
c_warn() { printf '\033[1;33m⚠ %s\033[0m\n' "$*"; }
c_err()  { printf '\033[1;31m✖ %s\033[0m\n' "$*" >&2; }

[ "$(id -u)" -eq 0 ] || { c_err "Bitte als root ausführen: sudo ./install.sh"; exit 1; }
. /etc/os-release
[ "${ID:-}" = "ubuntu" ] || c_warn "Getestet für Ubuntu – erkannt wurde: ${PRETTY_NAME:-unbekannt}"
# In der eigenständigen Variante stecken alle Programmdateien am Ende dieser Datei (base64, tar.xz).
if [ ! -f "$SRC_DIR/docker-compose.yml" ] || [ ! -d "$SRC_DIR/app" ]; then
  grep -q '^__SQL_LABOR_PAYLOAD__$' "${BASH_SOURCE[0]}" || { c_err "install.sh bitte im Projektordner (mit docker-compose.yml und app/) starten oder die eigenständige Datei aus dist/ nutzen."; exit 1; }
  command -v xz >/dev/null 2>&1 || { apt-get update -qq && apt-get install -y -qq xz-utils >/dev/null; }
  TMP_SRC=$(mktemp -d)
  trap 'rm -rf "$TMP_SRC"' EXIT
  sed -n '/^__SQL_LABOR_PAYLOAD__$/,$p' "${BASH_SOURCE[0]}" | tail -n +2 | base64 -d | tar -xJ -C "$TMP_SRC" \
    || { c_err "Eingebettete Dateien defekt – wurde die Datei vollständig eingefügt (bis zur letzten Zeile)?"; exit 1; }
  SRC_DIR="$TMP_SRC/sql-labor"
  c_ok "Programmdateien entpackt."
fi

# ---------------------------------------------------------------- Eingaben
# Liest einen Wert aus einer .env-Datei (ohne sie auszufuehren), entfernt umschliessende Anfuehrungszeichen.
env_get() { sed -n "s/^$1=//p" "$2" | tail -n1 | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"; }
EXISTING_ENV="$APP_DIR/.env"
NEW_VERSION=$(cat "$SRC_DIR/VERSION" 2>/dev/null || echo unbekannt)
OLD_VERSION=$(cat "$APP_DIR/VERSION" 2>/dev/null || echo "1.0.0")
echo
c_info "SQL-Labor Version $NEW_VERSION"
if [ -f "$EXISTING_ENV" ]; then
  c_info "Bestehende Installation gefunden (Version $OLD_VERSION) – Update auf $NEW_VERSION."
  c_info "Passwörter, Konten und alle Datenbanken der SuS bleiben erhalten. Vorher wird ein Backup angelegt."
  # .env nicht per "source" lesen: Werte mit Leerzeichen (z. B. SITE_NAME=SQL-Labor LF5) wuerden als Befehl laufen.
  DOMAIN=$(env_get DOMAIN "$EXISTING_ENV"); DOMAIN=${DOMAIN:-$DEFAULT_DOMAIN}
  ACME_EMAIL=$(env_get ACME_EMAIL "$EXISTING_ENV")
  DB_ROOT_PASSWORD=$(env_get DB_ROOT_PASSWORD "$EXISTING_ENV")
  ADMIN_USER=$(env_get ADMIN_USER "$EXISTING_ENV"); ADMIN_USER=${ADMIN_USER:-admin}
  [ -n "$DB_ROOT_PASSWORD" ] || { c_err "DB_ROOT_PASSWORD fehlt in $EXISTING_ENV – Update abgebrochen, nichts verändert."; exit 1; }
  # ---- Sicherheits-Backup vor dem Update (alle Datenbanken inkl. Konten und Rechte)
  if [ -d "$APP_DIR" ] && command -v docker >/dev/null 2>&1 && (cd "$APP_DIR" && docker compose ps --status running db 2>/dev/null | grep -q db); then
    mkdir -p "$APP_DIR/backups"; chmod 700 "$APP_DIR/backups"
    PRE="$APP_DIR/backups/vor-update_${OLD_VERSION}_$(date +%F_%H%M).sql.gz"
    ( umask 077; : > "$PRE" )
    if (cd "$APP_DIR" && MYSQL_PWD="$DB_ROOT_PASSWORD" docker compose exec -T -e MYSQL_PWD db \
          mariadb-dump -uroot --all-databases --single-transaction --routines --triggers --events) | gzip > "$PRE" && [ -s "$PRE" ]; then
      c_ok "Backup vor dem Update: $PRE"
    else
      c_err "Backup vor dem Update ist fehlgeschlagen – Update wird abgebrochen, es wurde nichts verändert."
      rm -f "$PRE"; exit 1
    fi
  else
    c_warn "Datenbank-Container läuft nicht – kein Backup vor dem Update möglich (Daten im Docker-Volume bleiben trotzdem erhalten)."
  fi
else
  read -r -p "Domain [${DEFAULT_DOMAIN}]: " DOMAIN
  DOMAIN=${DOMAIN:-$DEFAULT_DOMAIN}
  ACME_EMAIL=${ACME_EMAIL:-}
  while [ -z "$ACME_EMAIL" ]; do
    read -r -p "E-Mail für Let's Encrypt (Ablauf-Hinweise zum Zertifikat): " ACME_EMAIL
  done
  read -r -p "Admin-Benutzername [admin]: " ADMIN_USER
  ADMIN_USER=${ADMIN_USER:-admin}
fi

# ---------------------------------------------------------------- System
c_info "System aktualisieren und Grundpakete installieren …"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get upgrade -y -qq
apt-get install -y -qq ca-certificates curl gnupg ufw openssl dnsutils unattended-upgrades rsync >/dev/null
dpkg-reconfigure -f noninteractive unattended-upgrades >/dev/null 2>&1 || true
c_ok "Grundpakete installiert, automatische Sicherheitsupdates aktiv."

# ---------------------------------------------------------------- Docker
if ! command -v docker >/dev/null 2>&1; then
  c_info "Docker installieren (offizielles Docker-Repository) …"
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${UBUNTU_CODENAME:-$VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin >/dev/null
  systemctl enable --now docker >/dev/null
  c_ok "Docker installiert: $(docker --version)"
else
  c_ok "Docker ist bereits installiert: $(docker --version)"
fi

# ---------------------------------------------------------------- Firewall
c_info "Firewall einrichten (SSH, HTTP, HTTPS) …"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null
c_ok "Firewall aktiv. Die Datenbank ist von außen NICHT erreichbar."

# ---------------------------------------------------------------- Dateien
c_info "Programm nach $APP_DIR kopieren …"
mkdir -p "$APP_DIR"
rsync -a --delete \
  --exclude '.env' --exclude 'letsencrypt/' --exclude 'backups/' --exclude 'node_modules/' --exclude '.git/' \
  "$SRC_DIR/" "$APP_DIR/"
mkdir -p "$APP_DIR/letsencrypt" "$APP_DIR/backups"
touch "$APP_DIR/letsencrypt/acme.json"; chmod 600 "$APP_DIR/letsencrypt/acme.json"
chmod 700 "$APP_DIR/backups"

NEW_ADMIN_PW=""
if [ ! -f "$APP_DIR/.env" ]; then
  DB_ROOT_PASSWORD=$(openssl rand -base64 36 | tr -dc 'A-Za-z0-9' | head -c 40)
  NEW_ADMIN_PW=$(openssl rand -base64 18 | tr -dc 'A-Za-z0-9' | head -c 16)
  ( umask 077; : > "$APP_DIR/.env" )   # Datei sofort nur fuer root lesbar anlegen, erst dann Geheimnisse hineinschreiben
  cat > "$APP_DIR/.env" <<EOF
# SQL-Labor – Konfiguration (geheim halten!)
DOMAIN=${DOMAIN}
ACME_EMAIL=${ACME_EMAIL}
DB_ROOT_PASSWORD=${DB_ROOT_PASSWORD}
ADMIN_USER=${ADMIN_USER}
# Nur beim allerersten Start benutzt, um das Admin-Konto anzulegen:
ADMIN_PASSWORD=${NEW_ADMIN_PW}
SITE_NAME="SQL-Labor LF5"
# Grenzen für SuS
MAX_STATEMENT_TIME=10
MAX_RESULT_ROWS=1000
EOF
  chmod 600 "$APP_DIR/.env"
  c_ok "Konfiguration $APP_DIR/.env angelegt."
fi
chmod 600 "$APP_DIR/.env"   # auch bei aelteren Installationen: Passwoerter nur fuer root lesbar

# ---------------------------------------------------------------- DNS-Pruefung
SERVER_IP=$(curl -fsS4 --max-time 5 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
DNS_IP=$(dig +short A "$DOMAIN" | tail -n1)
if [ -n "$DNS_IP" ] && [ "$DNS_IP" = "$SERVER_IP" ]; then
  c_ok "DNS passt: $DOMAIN → $SERVER_IP"
else
  c_warn "DNS: $DOMAIN zeigt auf '${DNS_IP:-nichts}', dieser Server hat $SERVER_IP."
  c_warn "Lege beim Domain-Anbieter einen A-Record $DOMAIN → $SERVER_IP an. Traefik holt das Zertifikat automatisch, sobald der Eintrag stimmt."
fi

# ---------------------------------------------------------------- Start
c_info "Container bauen und starten (dauert beim ersten Mal 1–3 Minuten) …"
cd "$APP_DIR"
docker compose pull -q traefik db
docker compose up -d --build --remove-orphans

c_info "Warte auf die App …"
for i in $(seq 1 60); do
  if docker compose exec -T app wget -qO- http://127.0.0.1:3000/healthz >/dev/null 2>&1; then break; fi
  sleep 3
  [ "$i" -eq 60 ] && { c_err "Die App startet nicht. Logs: cd $APP_DIR && docker compose logs app"; exit 1; }
done
c_ok "App läuft."

# ---------------------------------------------------------------- Backup
cat > /usr/local/bin/sql-labor-backup <<'EOF'
#!/usr/bin/env bash
# Taegliches Backup aller Datenbanken (inkl. SuS-Datenbanken und Konten), 14 Tage aufbewahrt.
set -euo pipefail
umask 077
cd /opt/sql-labor
DB_ROOT_PASSWORD=$(sed -n 's/^DB_ROOT_PASSWORD=//p' .env | tail -n1 | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/")
TS=$(date +%F_%H%M)
MYSQL_PWD="$DB_ROOT_PASSWORD" docker compose exec -T -e MYSQL_PWD db \
  mariadb-dump -uroot --all-databases --single-transaction --routines --triggers --events \
  | gzip > "backups/sql-labor_$TS.sql.gz"
find backups -name 'sql-labor_*.sql.gz' -mtime +14 -delete
find backups -name 'vor-update_*.sql.gz' -mtime +60 -delete
EOF
chmod 700 /usr/local/bin/sql-labor-backup
echo "30 2 * * * root /usr/local/bin/sql-labor-backup >/var/log/sql-labor-backup.log 2>&1" > /etc/cron.d/sql-labor-backup
c_ok "Tägliches Backup um 02:30 Uhr nach $APP_DIR/backups (14 Tage)."

cat > /usr/local/bin/sql-labor-admin-passwort <<'EOF'
#!/usr/bin/env bash
# Setzt das Passwort des Admin-Kontos neu und zeigt es an.
cd /opt/sql-labor && docker compose exec -T app node scripts/reset-admin.js
EOF
chmod 700 /usr/local/bin/sql-labor-admin-passwort

# ---------------------------------------------------------------- Fertig
echo
c_ok "Fertig! SQL-Labor $NEW_VERSION ist erreichbar unter: https://$DOMAIN"
if [ -n "$NEW_ADMIN_PW" ]; then
  echo
  echo "   ┌──────────────────────────────────────────────┐"
  printf "   │  Admin-Benutzer:  %-27s│\n" "$ADMIN_USER"
  printf "   │  Admin-Passwort:  %-27s│\n" "$NEW_ADMIN_PW"
  echo "   └──────────────────────────────────────────────┘"
  echo "   Bitte notieren und nach dem ersten Login unter „Konto“ ändern."
  sed -i 's/^ADMIN_PASSWORD=.*/ADMIN_PASSWORD=/' "$APP_DIR/.env"
fi
echo
echo "Nützliche Befehle:"
echo "  cd $APP_DIR && docker compose logs -f app     # Logs ansehen"
echo "  cd $APP_DIR && docker compose restart app     # App neu starten"
echo "  sudo /usr/local/bin/sql-labor-backup          # Backup sofort erstellen"
echo "  sudo sql-labor-admin-passwort                 # Admin-Passwort vergessen? Neu setzen"
echo "  sudo ./install.sh                             # Update (im neuen Projektordner)"
exit 0
