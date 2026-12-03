# SQL-Labor – SQL-Lernserver für Lernfeld 5

Ersetzt im Lernfeld 5 („Software zur Verwaltung von Daten anpassen“) die lokale Datenbank-Installation auf den Schülerrechnern.
Jede Schülerin und jeder Schüler bekommt ein eigenes Login und einen eigenen, abgeschotteten
MariaDB-Bereich, in dem beliebiges SQL ausgeführt werden kann. Lernmaterial, Übungen und moderne
Beispiel-Datenbanken sind direkt eingebaut, SuS können im Team an gemeinsamen Datenbanken arbeiten.

**Adresse:** https://dbtraining.heidkamp.dev · **Version:** siehe [`VERSION`](VERSION) und [`CHANGELOG.md`](CHANGELOG.md)

---

## Installation auf dem Server (Ubuntu 22.04 / 24.04, frisch)

Voraussetzung: DNS-Eintrag `dbtraining.heidkamp.dev → <IP des Servers>` (A, bei IPv6 zusätzlich AAAA).
Ohne passenden DNS-Eintrag kann Traefik kein HTTPS-Zertifikat holen.

### Variante A: eine einzige Datei (empfohlen)

`dist/sql-labor-install.sh` enthält das Installationsskript **und** alle Programmdateien
(eingebettet als tar.xz). Es wird nur diese eine Datei auf dem Server gebraucht – kein Zip, kein git.

```bash
ssh root@<SERVER-IP>
nano install.sh          # Inhalt von sql-labor-install.sh einfügen, speichern (Strg+O, Strg+X)
sudo bash install.sh
```

Alternativ per `scp dist/sql-labor-install.sh root@<SERVER-IP>:/root/install.sh` hochladen.

### Variante B: aus dem Repository

```bash
git clone https://github.com/holger-dev/dbtraining.git && cd dbtraining
sudo bash install.sh
```

### Was das Skript macht

Es fragt nach Domain (Vorgabe `dbtraining.heidkamp.dev`), einer E-Mail-Adresse für Let's Encrypt
und dem Admin-Benutzernamen und richtet dann alles selbst ein:

- Systemupdates, automatische Sicherheitsupdates, Firewall (nur SSH, 80, 443 offen)
- Docker + Docker Compose aus dem offiziellen Docker-Repository
- Traefik v3 mit automatischem HTTPS (Let's Encrypt), HTTP → HTTPS-Weiterleitung, HSTS
- MariaDB 11.4 (nur im internen Docker-Netz, nicht aus dem Internet erreichbar)
- die Lern-App unter `/opt/sql-labor`
- tägliches Backup aller Datenbanken (02:30 Uhr, 14 Tage, `/opt/sql-labor/backups`)

Bei der Erstinstallation zeigt das Skript am Ende **Admin-Benutzer und Admin-Passwort** an.
Notieren, anmelden und das Passwort unter „Konto“ ändern.

### Update

Neue `install.sh` genauso auf den Server bringen und `sudo bash install.sh` erneut ausführen.

- Vor dem Update wird **automatisch ein Backup** aller Datenbanken nach
  `/opt/sql-labor/backups/vor-update_<alte-version>_<datum>.sql.gz` geschrieben. Schlägt es fehl,
  bricht das Update ab.
- Konten, Passwörter, `.env` und alle Datenbanken der SuS bleiben unverändert. Neue Tabellen und
  Spalten werden nur ergänzt, nie gelöscht.

### Nützliche Befehle auf dem Server

| Zweck | Befehl |
|---|---|
| Logs der App | `cd /opt/sql-labor && docker compose logs -f app` |
| Status | `cd /opt/sql-labor && docker compose ps` |
| Neustart | `cd /opt/sql-labor && docker compose restart` |
| Backup jetzt | `sudo sql-labor-backup` |
| Admin-Passwort vergessen | `sudo sql-labor-admin-passwort` |
| Lehrkraft per Konsole anlegen | `cd /opt/sql-labor && docker compose exec app node scripts/create-teacher.js Vorname [Kürzel]` |
| Backup einspielen | `gunzip -c backups/<datei>.sql.gz \| docker compose exec -T -e MYSQL_PWD=<DB_ROOT_PASSWORD> db mariadb -uroot` |

Die Konfiguration steht in `/opt/sql-labor/.env` (Domain, E-Mail, Datenbank-Root-Passwort,
Grenzwerte wie `MAX_STATEMENT_TIME`, `MAX_DB_MB` = Speicher pro Konto in MB, `MAX_DBS` = Datenbanken pro Konto). Nach Änderungen: `docker compose up -d`.

---

## Rollen

| Rolle | Kann |
|---|---|
| **Admin** | alles, was Lehrkräfte können, plus Lehrkraft-Konten anlegen, Passwörter zurücksetzen, löschen |
| **Lehrkraft** | SuS anlegen und verwalten, alle Ergebnisse, Verläufe, Teams und Editoren einsehen |
| **SuS** | eigener Datenbankbereich, SQL-Labor, Lernmaterial, Teamarbeit |

Admin und Lehrkräfte haben zusätzlich alle Funktionen der SuS (eigener Datenbankbereich).

## Bedienung

### Lehrkräfte
- **SuS anlegen:** Gruppe aus der Liste wählen oder neu anlegen, dann ein Vorname pro Zeile (optional `Vorname; Gruppe`). Benutzername und Passwort
  (z. B. `tiger-wolke-42`) werden erzeugt, danach lassen sich **Zugangskarten drucken**.
- **Arbeit einsehen:** Klick auf eine Person → Datenbanken mit Struktur und Daten, Export als .sql,
  Sicherungspunkte, Editor-Tabs, kompletter Abfrageverlauf, SQL im Kontext der Person ausführen.
- **Herkunft im Verlauf:** jede Ausführung zeigt, ob das SQL **getippt**, **eingefügt** (Copy & Paste),
  aus dem Lernmaterial übernommen oder von Teammitgliedern geschrieben wurde. Filter „nur eingefügt“.
- **Live-Verlauf** der ganzen Klasse in Echtzeit.
- **Teamarbeit:** wer wen wann eingeladen hat, wer zusammenarbeitet, Anteil pro Person.
  Gemeinsame Editoren lassen sich live mitlesen (SuS sehen „Lehrkraft schaut zu“).
- Passwort zurücksetzen, Datenbanken zurücksetzen oder einzeln löschen, Beispiel-DB laden, Konto löschen.

### Schüler:innen
- **SQL-Labor:** Editor mit Syntaxhervorhebung und Autovervollständigung, Tabellenübersicht mit PK/FK,
  Ergebnisse pro Anweisung, verständliche Fehlermeldungen mit Tipps.
- **Mehrere Tabs**, jeder mit eigener Datenbank, auf Wunsch zwei Tabs nebeneinander; die Tabs liegen auf dem Server und synchronisieren
  sich live zwischen Browser-Tabs und Geräten.
- **Flexibles Layout:** Trennlinien ziehen (mit Einrasten), Seitenleiste links/rechts/eingeklappt,
  Ergebnisse unten oder rechts. Tastenkürzel passend zu Mac (⌘ ↩) bzw. Windows/Linux (Strg+Enter).
- **Lernkapitel neben dem Editor**, Beispiele per Klick in neuem oder aktuellem Tab, Volltextsuche im Lernmaterial.
- **Verlauf mit Suche** (Text, Datenbank, nur Fehler).
- **Eigene Datenbanken** `<benutzername>_…`, Beispiel-Datenbanken per Klick, Import/Export von .sql,
  Datenbanken löschen (auch leere), alles zurücksetzen.
- **Teamarbeit:** andere zu einer eigenen Datenbank einladen (auch Lehrkräfte), gemeinsame Tabs mit Live-Cursorn,
  farbige Ansicht „Wer hat was geschrieben“.
- **Versionen:** Versionsverlauf pro Tab (automatisch und von Hand) mit Urheber pro Zeichen,
  Sicherungspunkte für Datenbanken zum Wiederherstellen.
- **Einführungstour** beim ersten Start und Tutorial „Deine erste Datenbank“.

### Lernmaterial
19 Seiten: Daten & DBMS, Schlüssel, Beziehungen, ERM, Ableitungsregeln, Normalisierung, SQL
(DDL, DML, SELECT, GROUP BY, JOIN, Spezialabfragen), Teamarbeit, Übungen mit Lösungen, Aufgabe DB4,
Szenario S4 und Spickzettel.

### Beispiel-Datenbanken
FlixBox (Streamingdienst), ByteBay (Online-Shop), E-Sport-Schulliga, VoltGo – Ersatzteillager (DB4),
Fortbildungsdatenbank und die VoltGo-Startdatenbank für Szenario S4.

---

## Sicherheit und Isolation

- Jede Person hat ein **eigenes MariaDB-Konto** `sus_<name>`. Die App führt SQL mit diesem Konto aus,
  die Rechteprüfung macht also MariaDB selbst.
- Rechte nur auf Datenbanken `<name>_%` (Unterstriche korrekt maskiert; Benutzernamen bestehen nur
  aus `a–z0–9`, daher kann `anna_%` nie `anna2_…` treffen). Keine globalen Rechte: kein `FILE`,
  `PROCESS`, `SUPER`, `CREATE USER`, `GRANT OPTION`, `EVENT`. `LOAD DATA LOCAL` ist aus.
- **Teamfreigaben** sind ein zusätzliches `GRANT` auf genau eine Datenbank und werden beim Verlassen,
  Entfernen, Löschen oder Zurücksetzen per `REVOKE` wieder entzogen.
- Grenzen pro Konto: max. 5 Verbindungen, 20 000 Abfragen/Stunde, 10 s pro Anweisung (plus harte
  Zeitgrenze in der App mit `KILL`), max. 1000 angezeigte Ergebniszeilen, 5 MB pro Import.
- MariaDB hängt nur im internen Docker-Netz; nur Traefik (80/443) ist öffentlich.
- Passwörter mit bcrypt, Sitzungs-Cookies `HttpOnly; Secure; SameSite=Lax`, Origin-Prüfung bei allen
  schreibenden Anfragen, Sperre nach 10 Fehlversuchen, strenge Content-Security-Policy.

**Transparenz:** Verlauf, Herkunft (getippt/eingefügt) und Editor-Inhalte sind für Lehrkräfte
sichtbar. Das steht so auch auf der Startseite des Lernmaterials und im Kapitel Teamarbeit.

---

## Aufbau

```
VERSION, CHANGELOG.md     Versionsnummer und Änderungen
docker-compose.yml        Traefik + MariaDB + App
install.sh                Installations-/Update-Skript für Ubuntu
tools/build-installer.sh  baut dist/sql-labor-install.sh (eine Datei mit allem)
app/
  server.js               Express-Server, alle API-Routen
  lib/                    Datenbank, Login, Konten, SQL-Ausführung, Export, Live-Sync, Lernmaterial
  scripts/                Konsolenwerkzeuge (Admin-Passwort, Lehrkraft anlegen)
  templates/              Beispiel-Datenbanken (.sql) + index.json
  materials/              Lernmaterial als Markdown (Dateiname bestimmt Reihenfolge)
  public/                 Oberfläche (HTML/CSS/JS, CodeMirror, Live-Editor mit OT)
```

**Installationsdatei bauen:** `bash tools/build-installer.sh` → `dist/sql-labor-install.sh`.

**Eigene Beispiel-Datenbanken:** `.sql`-Datei (ohne `CREATE DATABASE`/`USE`) nach `app/templates/`
legen und in `app/templates/index.json` eintragen.

**Eigenes Lernmaterial:** Markdown-Datei mit Kopf (`title`, `kapitel`, `kurz`) nach `app/materials/`.
Ein SQL-Codeblock mit erster Zeile `-- db: streaming` öffnet sich im Editor direkt in der passenden
Beispiel-Datenbank.

**Lokal entwickeln:** MariaDB starten, dann
`cd app && npm install && DB_HOST=127.0.0.1 DB_ROOT_PASSWORD=… COOKIE_SECURE=false node server.js`.
