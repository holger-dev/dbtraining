# Änderungen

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
