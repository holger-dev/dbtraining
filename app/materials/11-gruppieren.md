---
title: Gruppieren und zählen
kapitel: 4 SQL
kurz: COUNT, SUM, AVG, MIN, MAX mit GROUP BY und HAVING.
---
# Gruppieren und zählen

## Aggregatfunktionen

| Funktion | liefert |
|---|---|
| `COUNT(*)` | Anzahl der Zeilen |
| `COUNT(Spalte)` | Anzahl der Werte ungleich NULL |
| `SUM(Spalte)` | Summe |
| `AVG(Spalte)` | Durchschnitt |
| `MIN()`, `MAX()` | kleinster / größter Wert |

```sql
-- db: fortbildung
SELECT COUNT(*) AS Anzahl FROM Personen;
```

## GROUP BY – pro Gruppe zusammenfassen

Alle Zeilen mit gleichem Wert in den GROUP-BY-Spalten werden zu **einer** Ergebniszeile zusammengefasst.

```sql
-- db: fortbildung
-- unterschiedliche Nachnamen mit ihrer Häufigkeit
SELECT Name, COUNT(*) AS Anzahl
FROM Personen
GROUP BY Name;
```

> **Regel:** Jede Spalte im SELECT steht entweder im `GROUP BY` oder in einer Aggregatfunktion.

## HAVING – Gruppen filtern

`WHERE` filtert **Zeilen vor** dem Gruppieren, `HAVING` filtert **Gruppen nach** dem Gruppieren.

```sql
-- db: fortbildung
SELECT Name, COUNT(*) AS Anzahl
FROM Personen
GROUP BY Name
HAVING COUNT(*) > 1;      -- nur Namen, die mehrfach vorkommen
```

## Auswertungen mit den Beispiel-Datenbanken

```sql
-- db: streaming
-- Wie viele Minuten wurde auf welchem Gerät geschaut?
SELECT geraet, COUNT(*) AS wiedergaben, SUM(minuten) AS minuten_gesamt, ROUND(AVG(minuten)) AS minuten_schnitt
FROM wiedergaben
GROUP BY geraet
ORDER BY minuten_gesamt DESC;
```

```sql
-- db: shop
-- Umsatz pro Kategorie (stornierte Bestellungen zählen nicht)
SELECT k.name AS kategorie, SUM(bp.menge * bp.einzelpreis) AS umsatz
FROM bestellpositionen bp
JOIN bestellungen b ON b.bestell_id = bp.bestell_id
JOIN produkte p     ON p.produkt_id = bp.produkt_id
JOIN kategorien k   ON k.kategorie_id = p.kategorie_id
WHERE b.status <> 'storniert'          -- WHERE filtert Zeilen VOR dem Gruppieren
GROUP BY k.name
HAVING SUM(bp.menge * bp.einzelpreis) > 100   -- HAVING filtert Gruppen NACH dem Gruppieren
ORDER BY umsatz DESC;
```

## Nach Postleitzahlbereich zählen

Die ersten zwei Ziffern der PLZ bilden den **Postleitzahlbereich** (20, 21, 22 = Hamburg). Mit `LEFT(plz, 2)` kannst du danach gruppieren:

```sql
-- db: shop
-- Wie viele Kund:innen gibt es pro Postleitzahlbereich – nur Hamburg (20, 21, 22)?
SELECT LEFT(plz, 2) AS bereich, COUNT(*) AS `Anzahl pro Postleitzahlbereich`
FROM kunden
WHERE LEFT(plz, 2) IN ('20', '21', '22')
GROUP BY LEFT(plz, 2)
ORDER BY 2;
```

> Eine solche Auswertung wünscht sich auch Dr. Rautenberg im [Szenario S4](#/lernen/22-szenario-s4) (Aufgabe 3.1) – dort für seine Patient:innen.

## Unterabfrage im FROM

Die Anzahl der *verschiedenen* Namen (aus „Üben Sie Abfragen“):

```sql
-- db: fortbildung
SELECT COUNT(*) AS Anzahl
FROM (SELECT DISTINCT Name FROM Personen) AS namen;   -- in MariaDB braucht die Unterabfrage einen Alias

-- kürzer:
SELECT COUNT(DISTINCT Name) AS Anzahl FROM Personen;
```
