---
title: SQL-Spickzettel
kapitel: Nachschlagen
kurz: Die wichtigsten Befehle auf einer Seite.
---
# SQL-Spickzettel (MariaDB)

## Struktur (DDL)

```
CREATE DATABASE name_db;                USE name_db;
CREATE TABLE t (id INT AUTO_INCREMENT PRIMARY KEY, txt VARCHAR(50) NOT NULL, fk INT,
                FOREIGN KEY (fk) REFERENCES andere(id));
ALTER TABLE t ADD spalte DATE;          ALTER TABLE t MODIFY txt VARCHAR(100);
ALTER TABLE t DROP spalte;              DROP TABLE t;      TRUNCATE TABLE t;
SHOW TABLES;   DESCRIBE t;   SHOW CREATE TABLE t;
```

## Daten (DML)

```
INSERT INTO t (txt, fk) VALUES ('a', 1), ('b', 2);
UPDATE t SET txt = 'neu' WHERE id = 3;          -- WHERE nicht vergessen!
DELETE FROM t WHERE id = 3;                     -- WHERE nicht vergessen!
```

## Abfragen (DQL)

```
SELECT [DISTINCT] spalte AS alias, COUNT(*) AS anzahl
FROM t1 [AS a] [INNER|LEFT] JOIN t2 [AS b] ON a.id = b.fk
WHERE bedingung
GROUP BY spalte
HAVING COUNT(*) > 1
ORDER BY spalte [ASC|DESC]
LIMIT 10;
```

| Bedingung | Beispiel |
|---|---|
| Vergleich | `Preis >= 5`, `Ort <> 'Kiel'` |
| Muster | `Name LIKE 'M%'`, `PLZ LIKE 'D-3%'`, `Name LIKE '_e%'` |
| Liste / Bereich | `Art IN ('A','R')`, `Datum BETWEEN '2025-01-01' AND '2025-12-31'` |
| leer | `Art IS NULL`, `Art IS NOT NULL` |
| Unterabfrage | `kunden_id IN (SELECT kunden_id FROM bestellungen)` |

| Funktion | Zweck |
|---|---|
| `COUNT SUM AVG MIN MAX` | Aggregate |
| `CONCAT(a,' ',b)` `UPPER` `LOWER` `LEFT(s,n)` `LENGTH` | Text |
| `ROUND(x,2)` | Runden |
| `CURDATE()` `NOW()` `YEAR(d)` `MONTH(d)` `DATEDIFF(a,b)` | Datum |
| `IFNULL(x,'–')` | Ersatz für NULL |
| `CASE WHEN a > b THEN 'x' ELSE 'y' END` | Wert je nach Bedingung |

## Typische Fehlermeldungen

| Nr. | Bedeutung |
|---|---|
| 1064 | Syntaxfehler – Komma, Klammer, Anführungszeichen? |
| 1146 | Tabelle existiert nicht (richtige Datenbank ausgewählt?) |
| 1054 | Spalte existiert nicht (Schreibweise?) |
| 1062 | Doppelter Primärschlüssel / UNIQUE-Wert |
| 1451 / 1452 | Fremdschlüssel verletzt |
| 1044 / 1142 | Kein Zugriff – Datenbankname muss mit deinem Benutzernamen beginnen |
