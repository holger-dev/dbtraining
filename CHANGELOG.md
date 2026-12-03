# Änderungen

## 2.2.0 – 03.12.2026

**Update von 2.x:** `sudo bash install.sh` erneut ausführen. Vorher wird automatisch ein Backup angelegt; Konten und alle Datenbanken bleiben unverändert – auch vorhandene `…_medikamente`- und `…_rautenberg`-Datenbanken.

### Lernfeld 5 mit VoltGo statt Arztpraxis
- Neue Beispiel-Datenbank **VoltGo – Ersatzteillager (Aufgabe DB4)** (`…_voltgo_lager`): Mechaniker, Lieferanten, Lieferungen, Lieferpositionen, Ersatzteile. Lieferungen liegen immer im aktuellen Jahr.
- Neue Startdatenbank für **Szenario S4** (`…_voltgo`): kunden, scooter, schadensmeldung – absichtlich mit den Schwächen aus S3. Nur über die S4-Seite ladbar (`-- db: voltgo`).
- Lernseiten „Aufgabe DB4“ und „Szenario S4“ auf VoltGo umgestellt, inkl. erwarteter Ergebnisse für 3.1–3.3.
- Beispiele in den Kapiteln ERM, Normalisierung, SELECT, JOIN und Spezialabfragen nutzen jetzt das Ersatzteillager.
- Vorlagen „Medikamentenlieferungen“ und „Praxis Dr. Rautenberg“ entfernt.

## 2.1.0 – 03.12.2026

**Update von 2.0:** `sudo bash install.sh` erneut ausführen. Vorher wird automatisch ein Backup aller
Datenbanken angelegt; Konten, Passwörter und Datenbanken bleiben unverändert.

### Neu und geändert
- Zwei Tabs nebeneinander (Schaltfläche in der Werkzeugleiste); Ausführen und Ergebnis beziehen sich auf die zuletzt angeklickte Spalte.
- Suche unter „Mein Verlauf“ (Text, Datenbank, nur Fehler/erfolgreich), Treffer markiert, Einträge direkt im SQL-Labor öffnen.
- Volltextsuche im Lernmaterial – auf der Lernseite und im Lernpanel neben dem Editor, Treffer werden im Kapitel markiert.
- Teilen mit allen Konten, auch mit Lehrkräften und Admin; Einladungsliste nach Lehrkräften und Gruppen sortiert, Benutzername nur noch, wenn er sich vom Vornamen unterscheidet.
- SuS anlegen und bearbeiten: vorhandene Gruppe aus einer Liste wählen oder neue anlegen.
- Alle Emojis durch einheitliche Icons ersetzt; eigenes Symbol für Sicherungspunkte.
- Hinweise auf die frühere XAMPP-/HeidiSQL-/phpMyAdmin-Installation entfernt.
- Behoben: Editor reagierte nicht mehr, nachdem ein Bereich per Ziehen eingeklappt wurde.

### Sicherheit
- Tabellenanzeige und Zeilenzählung laufen mit den Rechten des jeweiligen Kontos statt als Datenbank-Root (verhindert Rechteausweitung über Funktionen in Views).
- Sicherungspunkte stellen Trigger, Routinen und Views mit ihrem ursprünglichen Ersteller wieder her.
- In geteilten Datenbanken laufen gespeicherte Funktionen immer mit den Rechten ihres Erstellers.
- Grenzen gegen Überlastung: sehr große Ergebnisse, Gesamtlaufzeit eines Skripts, Größe von Export und Sicherungspunkten; Speichergrenzen pro Konto (`MAX_DB_MB`, Standard 300 MB, und `MAX_DBS`, Standard 50, in `.env` einstellbar).
- Anmeldung: Sperre pro Benutzername statt für die ganze Schul-IP, längere Passwörter für Lehrkräfte und Admin.
- Live-Verbindungen verlieren den Zugriff sofort, wenn ein Team oder eine Datenbank endet.
- Härtung der Container (schreibgeschützt, ohne Linux-Capabilities, no-new-privileges), zusätzliche Sicherheits-Header, Backups und `.env` nur für root lesbar.

## 2.0.0 – 03.12.2026

**Update von 1.0:** `sudo bash install.sh` erneut ausführen. Vor dem Update wird automatisch ein
Backup aller Datenbanken nach `/opt/sql-labor/backups/vor-update_…sql.gz` geschrieben.
Konten, Passwörter und alle Datenbanken der SuS bleiben unverändert (auch die bisherigen
`…_rautenberg`-Datenbanken). Neue Tabellen und Spalten werden nur ergänzt.

### SQL-Ansicht
- Mehrere Abfrage-Tabs: umbenennen per Doppelklick, sortieren per Ziehen, jeder Tab mit eigener Datenbank und eigenem Ergebnis.
- Tabs liegen auf dem Server und synchronisieren sich live – in mehreren Browser-Tabs und auf mehreren Geräten.
- Verschiebbares Layout: Trennlinien ziehen (rastet bei 25/33/50/67/75 % bzw. festen Breiten ein), Seitenleiste links/rechts oder eingeklappt, Ergebnisse unten/rechts, alles wird gespeichert.
- Tastenkürzel passend zum Betriebssystem (Mac: ⌘ ↩, Windows/Linux: Strg+Enter), Übersicht im Hilfe-Dialog.
- Lernkapitel direkt neben dem Editor durcharbeiten, Beispiele per Klick in neuem Tab oder im aktuellen Tab.
- Datenbanken direkt in der Seitenleiste löschen (auch leere).
- Einführungstour beim ersten Start und Tutorial „Deine erste Datenbank“ mit automatisch abgehakten Schritten.

### Teamarbeit
- SuS laden andere zu einer ihrer Datenbanken ein (👥). Nach dem Annehmen arbeiten alle darin mit eigenen Rechten (MariaDB-Freigabe nur für genau diese Datenbank).
- Gemeinsame Tabs mit Live-Cursorn und Anwesenheitsanzeige; farbige Ansicht „Wer hat was geschrieben“.
- Änderungen von Teammitgliedern an Tabellen erscheinen sofort.

### Versionierung
- Versionsverlauf für jeden Tab (automatisch alle paar Minuten, von Hand mit Namen), mit Urheber pro Zeichen, Wiederherstellen oder als neuen Tab öffnen.
- Sicherungspunkte für Datenbanken (📸): kompletter Stand, jederzeit wiederherstellbar; vor dem Wiederherstellen wird automatisch gesichert.
- Versionsnummer der App im Hilfe-Dialog und im Installationsskript.

### Lehrkräfte
- Neue Rolle Lehrkraft: legt SuS an und sieht alle Ergebnisse. Der Admin verwaltet die Lehrkraft-Konten.
- Admin und Lehrkräfte haben alle Funktionen der SuS (eigener Datenbankbereich).
- Verlauf zeigt, ob SQL getippt, eingefügt, aus dem Lernmaterial übernommen oder von Teammitgliedern geschrieben wurde.
- Übersicht Teamarbeit: wer wen wann eingeladen hat, wer zusammenarbeitet, Anteil pro Person; Editoren live mitlesen.

### Beispiel-Datenbanken
- Neu: Streamingdienst FlixBox, Online-Shop ByteBay, E-Sport-Liga. „Praxis Dr. Rautenberg“ ist aus der Auswahl entfernt (für Szenario S4 weiterhin ladbar).

## 1.0.0 – 03.12.2026
- Erste Version: eigenes Login und eigene Datenbanken pro SuS, Admin-Bereich, Lernmaterial, Beispiel-Datenbanken, Installation per Shellskript.
