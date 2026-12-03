---
title: Spezielle Abfragen
kapitel: 4 SQL
kurz: LIKE mit Platzhaltern, IN, BETWEEN, NULL-Werte und Unterabfragen.
---
# Spezielle Abfragen

## LIKE – Textmuster

| Platzhalter | MariaDB/MySQL | MS Access (zum Vergleich) |
|---|---|---|
| beliebig viele Zeichen | `%` | `*` |
| genau ein Zeichen | `_` | `?` |

> :ic-warn: In älteren Materialien stehen Access-Platzhalter wie `LIKE 'M*'`. In MariaDB findet das nichts – nimm `%` und `_`.

```sql
-- db: fortbildung
SELECT * FROM Personen WHERE Name LIKE 'M%' ORDER BY PNr;      -- beginnt mit M
SELECT * FROM Personen WHERE Name LIKE '%e%' ORDER BY PNr;     -- enthält ein e
SELECT * FROM Personen WHERE Name LIKE '_e%' ORDER BY PNr;     -- 2. Buchstabe ist e
SELECT * FROM Personen WHERE Name NOT LIKE '_e%' ORDER BY PNr; -- 2. Buchstabe ist kein e
```

## IN – einer aus einer Liste

```sql
-- db: fortbildung
SELECT * FROM Personen
WHERE Name IN ('Meier', 'Meyer', 'Schmid', 'Schmidt')
ORDER BY PNr;
```

## BETWEEN – Bereiche

```sql
-- db: fortbildung
-- Nachname beginnt mit A bis M  (alles >= 'A' und < 'N')
SELECT * FROM Personen WHERE Name BETWEEN 'A' AND 'N' ORDER BY PNr;

-- Quadrat der Funktionsnummer zwischen 2 und 10
SELECT * FROM Personen WHERE FNr * FNr BETWEEN 2 AND 10 ORDER BY PNr;
SELECT * FROM Personen WHERE FNr * FNr NOT BETWEEN 2 AND 10 ORDER BY PNr;
```

Lege zwei Personen ohne Funktion an (`INSERT INTO Personen (Name, FNr) VALUES ('Test1', NULL), ('Test2', NULL);`) und wiederhole die letzten beiden Abfragen. **Unterschied?** Datensätze mit `NULL` erscheinen in *keiner* der beiden Abfragen – `NULL * NULL` ist `NULL`, und Vergleiche mit `NULL` sind nie wahr.

## NULL-Werte

```sql
-- db: voltgo_lager
SELECT * FROM Ersatzteile WHERE Art IS NULL;       -- Ersatzteile ohne Art
SELECT * FROM Ersatzteile WHERE Art IS NOT NULL;
SELECT Bezeichnung, IFNULL(Art, '–') AS Art FROM Ersatzteile;   -- Ersatzwert anzeigen
```

## Unterabfragen (Subqueries)

Eine Abfrage kann das Ergebnis einer anderen verwenden:

```sql
-- db: fortbildung
-- Kurse, die von Personen belegt wurden, deren Personalnummer größer ist als die von Hans Meier
SELECT Kursbesuche.KNr, Kurse.Kursbezeichnung, Kurse.TNr
FROM Kursbesuche, Kurse
WHERE Kursbesuche.KNr = Kurse.KNr
  AND Kursbesuche.PNr > (SELECT PNr FROM Personen WHERE Name = 'Meier' AND Vorname = 'Hans')
ORDER BY Kurse.TNr;
```

> Liefert die Unterabfrage **mehr als einen Wert**, geht `>` nicht mehr – dann `IN (...)`, `> ALL (...)` oder `> ANY (...)` verwenden. Probiere es aus: Es gibt zwei Personen mit dem Namen Meier.

```sql
-- db: voltgo_lager
-- Ersatzteile, die teurer sind als der Durchschnitt
SELECT Bezeichnung, Preis FROM Ersatzteile
WHERE Preis > (SELECT AVG(Preis) FROM Ersatzteile);

-- Lieferanten, die noch nie geliefert haben
SELECT * FROM Lieferanten
WHERE LaNr NOT IN (SELECT LaNr FROM Lieferungen);
```

```sql
-- db: shop
-- Produkte, die teurer sind als der Durchschnitt ihrer eigenen Kategorie (korrelierte Unterabfrage)
SELECT p.name, p.preis, p.kategorie_id
FROM produkte p
WHERE p.preis > (SELECT AVG(p2.preis) FROM produkte p2 WHERE p2.kategorie_id = p.kategorie_id);
```

## NULL in der Praxis

In der E-Sport-Liga bedeutet `NULL` bei den Punkten: **noch nicht gespielt**.

```sql
-- db: esport
SELECT match_id, heim_id, gast_id FROM matches WHERE punkte_heim IS NULL;   -- offene Matches
-- Achtung, typischer Denkfehler: "= NULL" ist nie wahr – diese Abfrage liefert 0 Zeilen
SELECT match_id, heim_id, gast_id FROM matches WHERE punkte_heim = NULL;
```

## CASE – Werte je nach Bedingung

Mit `CASE` berechnest du eine Spalte abhängig von Bedingungen – wie ein „Wenn-dann“ in der Tabellenkalkulation:

```sql
-- db: esport
SELECT h.name AS heim, g.name AS gast, m.punkte_heim, m.punkte_gast,
       CASE
         WHEN m.punkte_heim IS NULL           THEN 'noch offen'
         WHEN m.punkte_heim > m.punkte_gast   THEN 'Heimsieg'
         WHEN m.punkte_heim < m.punkte_gast   THEN 'Auswärtssieg'
         ELSE 'Unentschieden'
       END AS ergebnis
FROM matches m
JOIN teams h ON h.team_id = m.heim_id
JOIN teams g ON g.team_id = m.gast_id;
```

## Sichten (Views)

Eine gespeicherte Abfrage, die sich wie eine Tabelle verhält:

```sql
-- db: shop
CREATE OR REPLACE VIEW bestelluebersicht AS
SELECT b.bestell_id, b.bestelldatum, b.status,
       CONCAT(k.vorname, ' ', k.nachname) AS kunde,
       SUM(bp.menge * bp.einzelpreis)     AS summe
FROM bestellungen b
JOIN kunden k             ON k.kunden_id = b.kunden_id
JOIN bestellpositionen bp ON bp.bestell_id = b.bestell_id
GROUP BY b.bestell_id, b.bestelldatum, b.status, k.vorname, k.nachname;

-- die Sicht benutzen wie eine Tabelle
SELECT * FROM bestelluebersicht WHERE status <> 'storniert' ORDER BY summe DESC;
```

> Eine Sicht speichert **keine Daten**, sondern nur die Abfrage. Ändern sich die Bestellungen, ist auch die Sicht sofort aktuell.
