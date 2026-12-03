---
title: Daten einfügen, ändern, löschen (DML)
kapitel: 4 SQL
kurz: INSERT, UPDATE und DELETE – und warum WHERE so wichtig ist.
---
# Daten einfügen, ändern, löschen (DML)

## INSERT – Datensätze einfügen

```sql
-- db: streaming
-- Spalten benennen (empfohlen); nutzer_id ist ein Autowert und wird weggelassen
INSERT INTO nutzer (benutzername, email, geburtsjahr, land, abo_id, registriert)
VALUES ('elif_k', 'elif@example.org', 2007, 'DE', 1, CURDATE());

-- mehrere Datensätze auf einmal
INSERT INTO genres (genre_id, name) VALUES
  (9, 'Reality'),
  (10, 'Horror');

SELECT * FROM nutzer ORDER BY nutzer_id DESC;
```

> Führst du das Beispiel ein **zweites Mal** aus, meldet MariaDB **Fehler 1062** (doppelter Eintrag): `benutzername` und `email` sind `UNIQUE`, und die Genre-Nummern 9 und 10 gibt es dann schon als Primärschlüssel.

## UPDATE – Datensätze ändern

```sql
-- db: streaming
-- FlixBox erhöht den Preis des Premium-Abos um 1 €
SELECT * FROM abos WHERE bezeichnung = 'Premium';   -- erst prüfen, welche Zeilen getroffen werden

UPDATE abos
SET preis_monat = preis_monat + 1
WHERE bezeichnung = 'Premium';

SELECT * FROM abos;
```

```sql
-- db: shop
-- Werte berechnen: alle Preise der Kategorie Zubehör (kategorie_id 5) um 2 % erhöhen
UPDATE produkte
SET preis = ROUND(preis * 1.02, 2)
WHERE kategorie_id = 5;

SELECT name, preis FROM produkte WHERE kategorie_id = 5;
```

> :ic-warn: **Ohne `WHERE` werden ALLE Datensätze geändert!** Teste die Bedingung vorher mit einem `SELECT … WHERE …` – und lege vor großen Änderungen einen Sicherungspunkt (:ic-snap:) an.

## DELETE – Datensätze löschen

```sql
-- db: streaming
-- das Genre aus dem INSERT-Beispiel wieder entfernen
DELETE FROM genres WHERE name = 'Horror';
SELECT * FROM genres;
```

> :ic-warn: Auch hier gilt: **`DELETE FROM tabelle;` ohne WHERE löscht alles.** Im SQL-Labor kannst du zur Not die Beispiel-Datenbank neu laden.

## Fremdschlüssel beim Löschen

Ein Datensatz, auf den noch andere verweisen, kann nicht gelöscht werden. Zur Nutzerin *pixelpaula* gibt es noch Wiedergaben – deshalb klappt das hier nicht:

```sql
-- db: streaming
-- Achtung, absichtlicher Fehler 1451: Andere Datensätze (in wiedergaben) verweisen noch darauf.
DELETE FROM nutzer WHERE benutzername = 'pixelpaula';
```

Diese Meldung siehst du auch in Aufgabe DB4, wenn du Lieferanten löschen willst, die schon geliefert haben – und im Szenario S4, sobald deine Tabellen Fremdschlüssel haben. Lösungen:

- erst die abhängigen Datensätze löschen (hier die Wiedergaben), dann den Datensatz selbst – oder
- beim Fremdschlüssel `ON DELETE CASCADE` festlegen, dann löscht MariaDB die abhängigen Datensätze automatisch mit.

```sql
-- db: streaming
-- erst die Wiedergaben, dann die Nutzerin löschen
DELETE FROM wiedergaben WHERE nutzer_id = (SELECT nutzer_id FROM nutzer WHERE benutzername = 'pixelpaula');
DELETE FROM nutzer WHERE benutzername = 'pixelpaula';
```
