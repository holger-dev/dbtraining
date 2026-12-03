---
title: SQL im Überblick
kapitel: 4 SQL
kurz: Was SQL ist, die Befehlsgruppen DDL/DML/DQL/DCL und die wichtigsten Datentypen.
---
# SQL im Überblick

**SQL** (*Structured Query Language*) ist die Standardsprache für relationale Datenbanken. Mit ihr legst du Strukturen an, bearbeitest Daten und fragst sie ab. SQL ist **deklarativ**: Du beschreibst, *was* du haben willst – das DBMS entscheidet, *wie* es das ermittelt.

## Befehlsgruppen

| Gruppe | Zweck | Befehle |
|---|---|---|
| **DDL** – Data Definition Language | Strukturen anlegen/ändern | `CREATE`, `ALTER`, `DROP`, `TRUNCATE` |
| **DML** – Data Manipulation Language | Daten bearbeiten | `INSERT`, `UPDATE`, `DELETE` |
| **DQL** – Data Query Language | Daten abfragen | `SELECT` |
| **DCL** – Data Control Language | Rechte vergeben | `GRANT`, `REVOKE` *(im SQL-Labor erledigt das die Lehrkraft)* |

## Schreibregeln

- Jede Anweisung endet mit einem **Semikolon** `;`.
- Schlüsselwörter sind unabhängig von Groß-/Kleinschreibung; üblich ist `SELECT` in Großbuchstaben.
- Texte und Datumswerte stehen in **einfachen Anführungszeichen**: `'Hamburg'`, `'2025-03-31'` (Datum immer `JJJJ-MM-TT`).
- Namen mit Sonderzeichen/Umlauten oder Leerzeichen in **Backticks**: `` `Straße` ``, `` `Anzahl pro PLZ` ``.
- Kommentare: `-- bis Zeilenende` oder `/* mehrzeilig */`.

## Wichtige Datentypen in MariaDB

| Typ | Inhalt | Beispiel |
|---|---|---|
| `INT` | ganze Zahl (±2,1 Mrd.) | `nutzer_id INT` (FlixBox) |
| `BIGINT` | sehr große ganze Zahl | Klickzähler, Telefonnummern als Zahl |
| `DECIMAL(p,s)` | exakte Kommazahl (Geld!) | `preis DECIMAL(8,2)` (ByteBay) |
| `FLOAT` / `DOUBLE` | Gleitkommazahl (ungenau) | Messwerte |
| `VARCHAR(n)` | Text bis n Zeichen | `gamertag VARCHAR(30)` (E-Sport) |
| `CHAR(n)` | Text fester Länge | `land CHAR(2)`, `plz CHAR(5)` |
| `TEXT` | langer Text | Bemerkungen |
| `DATE` / `DATETIME` | Datum / Datum + Uhrzeit | `registriert DATE`, `gestartet DATETIME` |
| `ENUM('a','b')` | einer aus einer festen Liste | `qualitaet ENUM('HD','Full HD','4K')` |
| `BOOLEAN` | wahr/falsch (intern 1/0) | `werbung BOOLEAN` |

```sql
-- db: streaming
DESCRIBE abos;                  -- Datentypen der Tabelle ansehen: DECIMAL, ENUM, BOOLEAN …
SHOW CREATE TABLE wiedergaben;  -- die komplette CREATE-Anweisung mit Fremdschlüsseln
```

> **Achtung PLZ:** Eine Postleitzahl ist keine Zahl, mit der man rechnet. Wird sie als Zahl (`INT`, `MEDIUMINT`) gespeichert, gehen führende Nullen verloren: `01067` wird zu `1067`. Ein ähnliches Problem steckt im Szenario S4 in der Telefonnummer der VoltGo-Kund:innen: Als `BIGINT` gespeichert, fehlt die führende Null. Im Shop ByteBay ist die PLZ deshalb als `CHAR(5)` gespeichert:

```sql
-- db: shop
-- plz ist Text (CHAR(5)); "plz + 0" macht daraus eine Zahl – und die Null ist weg
SELECT vorname, ort, plz, plz + 0 AS plz_als_zahl
FROM kunden
WHERE ort = 'Dresden';
```
