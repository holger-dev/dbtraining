---
title: "Szenario S4: Implementierung, SQL"
kapitel: Übungen
kurz: Die Startdatenbank der VoltGo GmbH laden, deinen Entwurf aus S3 umsetzen und exportieren.
---
# Szenario S4: Implementierung, SQL

Die **VoltGo GmbH** verleiht E-Scooter in Hamburg. Ihre Datenbank hat ein Werkstudent gebaut – mit den Schwächen, die du in Szenario S3 gefunden hast. Jetzt setzt du deinen verbesserten Entwurf um.

## 1 Startdatenbank laden

Für das Szenario brauchst du die **Startdatenbank der VoltGo GmbH** mit den drei Tabellen `kunden`, `scooter` und `schadensmeldung`. Sie steht nicht in der normalen Liste der Beispiel-Datenbanken – du lädst sie von hier aus.

Öffne das folgende Beispiel mit **:ic-play: Im SQL-Labor öffnen** (bzw. **:ic-play: Neuer Tab** im Lernpanel). Weil in der ersten Zeile `-- db: voltgo` steht, bietet dir das SQL-Labor an, die Startdatenbank als **`<benutzername>_voltgo`** zu laden. Danach führst du das Beispiel aus.

```sql
-- db: voltgo
SHOW TABLES;
SELECT * FROM kunden;
SELECT * FROM scooter;
SELECT * FROM schadensmeldung;
```

> Hast du von deiner Lehrkraft stattdessen eine `.sql`-Datei bekommen, spielst du sie mit **:ic-upload: Import** ein. Fremde Datenbanknamen in der Datei bekommen automatisch dein Präfix `<benutzername>_`. Entscheide dich für **einen** Weg – sonst arbeitest du später versehentlich in zwei verschiedenen Datenbanken.

## 2 Implementiere deinen Entwurf

- Setze alle Änderungen aus deinem Datenbankentwurf aus Szenario **S3** um (`CREATE TABLE`, `ALTER TABLE`, Fremdschlüssel).
- **Übernimm die vorhandenen Daten.** Es darf kein Kunde und keine Schadensmeldung verloren gehen. Tipp: `INSERT INTO neue_tabelle (…) SELECT … FROM alte_tabelle;`
- Lege für neue Tabellen **mindestens 3 Datensätze** an.
- Sind neue Beziehungen entstanden, gib die Daten für die Fremdschlüssel ein und **teste** die Eingaben (auch absichtlich falsche – meldet MariaDB einen Fremdschlüsselfehler?).
- **Exportiere** die gesamte Datenbank als SQL-Datei: Datenbank links auswählen → **:ic-download: Export**. Diese Datei gibst du ab.

> **Vorher sichern:** Lege vor großen Umbauten einen Sicherungspunkt (:ic-snap:) an. Geht etwas schief, stellst du ihn mit einem Klick wieder her.

## 3 Arbeite mit deiner Datenbank

Die Ergebnisse unten gelten für den überarbeiteten Entwurf mit übernommenen Daten: Die Adresse ist in Straße, PLZ und Ort aufgeteilt, die Telefonnummer ist Text (`VARCHAR`) im Format 040…, und „Schmidt2, Lena“ ist eine eigene Person.

**3.1** Die Geschäftsführung wünscht sich eine Auswertung nach Postleitzahlbezirk: eine Liste der **Anzahl der Kundinnen und Kunden in den Postleitzahlbezirken 20 und 21**, sortiert nach der Anzahl.

| PLZ | Anzahl pro Postleitzahlbereich |
|---|---|
| 20144 | 2 |
| 21029 | 2 |
| 20146 | 3 |
| 20249 | 3 |
| 21073 | 3 |
| 20259 | 4 |
| 20357 | 5 |

**3.2** Für Rückfragen möchte die Werkstatt eine **Telefonliste**: Sie gibt nur den Schaden im Klartext ein (z. B. „Bremse ohne Wirkung“) und bekommt die Kundinnen und Kunden, die diesen Schaden gemeldet haben.

| Nachname | Vorname | Telefon |
|---|---|---|
| Celik | Can | 0405555941 |
| Dittmer | Lukas | 0405557275 |
| Ivanova | Nina | 0405556011 |
| Kowalski | Marta | 0405553623 |
| Lange | Finn | 0405555440 |
| Martens | Felix | 0405555283 |
| Nowak | Agnieszka | 0405554426 |
| Öztürk | Elif | 0405551660 |
| Schmidt | Lena | 0405559004 |
| Wagner | Emma | 0405551678 |

**3.3** In einem zweiten Gespräch stellt sich heraus, dass nur Meldungen **seit dem 01.01.2025** zählen sollen.

| Nachname | Vorname | Telefon |
|---|---|---|
| Kowalski | Marta | 0405553623 |
| Martens | Felix | 0405555283 |
| Öztürk | Elif | 0405551660 |
| Schmidt | Lena | 0405559004 |

> **Anmerkung:** Alle Personen und Daten sind erfunden. Mit echten Kundendaten müsstest du vertraulich umgehen.

> **Neu anfangen?** Lösche deine VoltGo-Datenbank (links **Löschen**) und lade sie wie oben beschrieben neu – oder stelle einen Sicherungspunkt wieder her. Exportiere vorher deinen Stand!

> **Zu zweit arbeiten?** Teile die Datenbank über **:ic-team: Team** mit deiner Partnerin oder deinem Partner (siehe [Gemeinsam arbeiten](#/lernen/00-teamarbeit)). Jede:r gibt trotzdem einen eigenen Export ab, wenn deine Lehrkraft das so möchte.
