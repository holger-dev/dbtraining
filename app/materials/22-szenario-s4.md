---
title: "Szenario S4: Implementierung, SQL"
kapitel: Übungen
kurz: Die Startdatenbank der Praxis Dr. Rautenberg laden, deinen Entwurf umsetzen und exportieren.
---
# Szenario S4: Implementierung, SQL

## 1 Startdatenbank laden

Für das Szenario brauchst du die **Startdatenbank der Praxis Dr. Rautenberg** mit den drei Tabellen `patienten`, `diagnose` und `krankheit`. Sie steht nicht in der normalen Liste der Beispiel-Datenbanken – du lädst sie von hier aus. Es gibt zwei Wege:

### Weg A: mit einem Klick (empfohlen)

Öffne das folgende Beispiel mit **:ic-play: Im SQL-Labor öffnen** (bzw. **:ic-play: Neuer Tab** im Lernpanel). Weil in der ersten Zeile `-- db: rautenberg` steht, bietet dir das SQL-Labor an, die Startdatenbank als **`<benutzername>_rautenberg`** zu laden. Danach führst du das Beispiel aus.

```sql
-- db: rautenberg
SHOW TABLES;
SELECT * FROM patienten;
```

### Weg B: die Datei importieren

Hast du von deiner Lehrkraft die Datei **`S4_rautenberg_start.sql`** bekommen, kannst du sie auch direkt einspielen:

1. Wechsle in die SQL-Ansicht und klicke auf **:ic-upload: Import**.
2. Wähle die Datei aus. Früher musstest du darin „BS28“ durch deinen Nachnamen ersetzen – **das ist nicht mehr nötig.**
3. Steht in der Datei z. B. `CREATE DATABASE dr_rautenberg_bs28;` und `USE dr_rautenberg_bs28;`, benennt das SQL-Labor die Datenbank beim Import **automatisch** in **`<benutzername>_dr_rautenberg_bs28`** um (fremde Datenbanknamen bekommen immer dein Präfix `<benutzername>_`). Die Meldung nach dem Import zeigt dir den neuen Namen.
4. Wähle die neue Datenbank links aus – fertig.

> Beide Wege führen zu denselben Tabellen und Daten. Entscheide dich für **einen** – sonst arbeitest du später versehentlich in zwei verschiedenen Datenbanken.

## 2 Implementiere deinen Entwurf

- Implementiere alle Änderungen gemäß deinem Datenbankentwurf aus dem Szenario **S3** (`CREATE TABLE`, `ALTER TABLE`, Fremdschlüssel).
- Lege für neue Tabellen **mindestens 3 Datensätze** an.
- Sind neue Beziehungen entstanden, gib die Daten für die Fremdschlüssel ein und **teste** die Eingaben (auch absichtlich falsche – meldet MariaDB einen Fremdschlüsselfehler?).
- **Exportiere** die gesamte Datenbank als SQL-Datei: Datenbank links auswählen → **:ic-download: Export**. Diese Datei gibst du ab.

## 3 Arbeite mit deiner Datenbank

**3.1** Dr. Rautenberg wünscht sich eine Auswertung nach Postleitzahlbezirk: eine Liste der **Anzahl seiner Patient:innen in den Postleitzahlbezirken 20 und 21**, sortiert nach der Anzahl. Mit den Testdaten sieht das im Prototyp so aus:

| PLZ | Anzahl pro Postleitzahlbereich |
|---|---|
| 20144 | 1 |
| 21031 | 1 |
| 20146 | 1 |
| 20355 | 1 |
| 20249 | 2 |
| 20095 | 2 |
| 20357 | 2 |

**3.2** Für die Nachverfolgung möchte Dr. Rautenberg eine **Telefonliste**: Er gibt nur die Krankheit im Klartext ein und bekommt die Patient:innen, bei denen diese Krankheit diagnostiziert wurde. *„Das geht doch, oder?“*

**3.3** In einem zweiten Gespräch stellt sich heraus, dass die Nachverfolgungen erst **seit 2015** eingeführt wurden. *„Das ist doch ein Klacks für Sie!“*

> **Anmerkung:** Das Arbeiten mit medizinischen Datenbeständen setzt eine hohe Vertraulichkeit und Verschwiegenheit voraus. Die Daten hier sind erfunden.

> **Neu anfangen?** Lösche deine Rautenberg-Datenbank (links **Löschen**) und lade sie wie oben beschrieben neu – oder stelle einen Sicherungspunkt (:ic-snap:) wieder her, den du vorher angelegt hast. Exportiere vorher deinen Stand!

> **Zu zweit arbeiten?** Teile die Datenbank über **:ic-team: Team** mit deiner Partnerin oder deinem Partner (siehe [Gemeinsam arbeiten](#/lernen/00-teamarbeit)). Jede:r gibt trotzdem einen eigenen Export ab, wenn deine Lehrkraft das so möchte.
