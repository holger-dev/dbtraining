---
title: Abfragen mit SELECT
kapitel: 4 SQL
kurz: Spalten wählen, filtern mit WHERE, sortieren, DISTINCT und Aliase.
---
# Abfragen mit SELECT

Grundaufbau – die Reihenfolge der Klauseln ist fest:

```
SELECT   Spalten
FROM     Tabelle(n)
WHERE    Bedingung für Zeilen
GROUP BY Gruppierung
HAVING   Bedingung für Gruppen
ORDER BY Sortierung
LIMIT    Anzahl;
```

## Spalten auswählen

```sql
-- db: fortbildung
SELECT * FROM Personen;                    -- alle Spalten
SELECT Name, Vorname FROM Personen;        -- nur bestimmte Spalten
SELECT DISTINCT Name FROM Personen;        -- doppelte Namen nur einmal
```

## Aliase mit AS

```sql
-- db: fortbildung
SELECT KNr AS KursNr, Kursbezeichnung, TNr AS ThemenNr
FROM Kurse;

-- Tabellen-Alias: kürzer schreiben, wichtig bei Joins
SELECT k.KNr, k.Kursbezeichnung FROM Kurse AS k;
```

## Zeilen filtern mit WHERE

| Operator | Bedeutung |
|---|---|
| `=`, `<>` bzw. `!=` | gleich, ungleich |
| `<`, `>`, `<=`, `>=` | Vergleich |
| `AND`, `OR`, `NOT` | Verknüpfung (Klammern setzen!) |
| `BETWEEN a AND b` | Bereich (inklusive) |
| `IN ('a','b')` | einer aus einer Liste |
| `LIKE 'M%'` | Textmuster |
| `IS NULL`, `IS NOT NULL` | leer / nicht leer |

```sql
-- db: fortbildung
SELECT KNr, Kursort
FROM Kurse
WHERE Kursort = '2015.1.10';

SELECT KNr AS KursNr, Kursbezeichnung, TNr AS ThemenNr
FROM Kurse
WHERE Kursort <> '2015.1.10' AND TNr > 1;
```

## Sortieren und begrenzen

```sql
-- db: fortbildung
SELECT KNr, Kursbezeichnung, TNr
FROM Kurse
WHERE Kursort <> '2015.1.10' AND TNr > 1
ORDER BY TNr DESC, KNr ASC;   -- ASC (aufsteigend) ist Standard und darf fehlen

SELECT * FROM Personen ORDER BY PNr LIMIT 5;   -- nur die ersten 5
```

```sql
-- db: streaming
-- Die Top 3 der FlixBox-Serien nach Bewertung
SELECT titel, bewertung, altersfreigabe
FROM serien
WHERE bewertung IS NOT NULL      -- Serien ohne Bewertung (NULL) weglassen
ORDER BY bewertung DESC
LIMIT 3;
```

## Rechnen und Funktionen

```sql
-- db: voltgo_lager
SELECT Bezeichnung, Preis, Preis * 1.19 AS Brutto, ROUND(Preis * Lagerbestand, 2) AS Lagerwert
FROM Ersatzteile;

SELECT LiNr, Datum, YEAR(Datum) AS Jahr, MONTH(Datum) AS Monat
FROM Lieferungen
WHERE YEAR(Datum) = YEAR(CURDATE());   -- nur Lieferungen aus dem aktuellen Jahr
```

```sql
-- db: streaming
-- Wie alt sind die FlixBox-Nutzer:innen, und seit wie vielen Tagen sind sie dabei?
SELECT benutzername,
       YEAR(CURDATE()) - geburtsjahr       AS alter_ca,
       DATEDIFF(CURDATE(), registriert)    AS tage_dabei,
       UPPER(land)                         AS land
FROM nutzer
ORDER BY tage_dabei DESC;
```

Nützliche Funktionen: `CONCAT(Vorname, ' ', Name)`, `UPPER()`, `LOWER()`, `LEFT(PLZ, 2)`, `LENGTH()`, `ROUND()`, `CURDATE()`, `NOW()`, `YEAR()`, `DATEDIFF()`, `TIMESTAMPDIFF(YEAR, Geburtsdatum, CURDATE())` (Alter).
