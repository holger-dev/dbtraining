---
title: Tabellen anlegen und ändern (DDL)
kapitel: 4 SQL
kurz: CREATE DATABASE/TABLE, Primär- und Fremdschlüssel, ALTER TABLE, DROP.
---
# Tabellen anlegen und ändern (DDL)

## Datenbank anlegen und auswählen

```sql
-- Ersetze anna durch deinen Benutzernamen!
CREATE DATABASE anna_praxis;
USE anna_praxis;
```

Im SQL-Labor kannst du die Datenbank auch links über **:ic-plus: Neu** anlegen und im Auswahlfeld wechseln.

## Tabelle anlegen

```sql
CREATE TABLE aerzte (
  ANr     INT AUTO_INCREMENT PRIMARY KEY,
  Name    VARCHAR(50) NOT NULL,
  Vorname VARCHAR(50),
  EMail   VARCHAR(100) UNIQUE
);
```

Wichtige Zusätze (*Constraints*):

| Zusatz | Bedeutung |
|---|---|
| `PRIMARY KEY` | Primärschlüssel (eindeutig, nicht NULL) |
| `AUTO_INCREMENT` | Autowert |
| `NOT NULL` | Pflichtfeld |
| `UNIQUE` | Wert darf nur einmal vorkommen |
| `DEFAULT 'HH'` | Standardwert, wenn nichts angegeben wird |
| `CHECK (Menge > 0)` | Prüfbedingung |

## Fremdschlüssel (Beziehungen)

```sql
CREATE TABLE sprechstunden (
  SNr   INT AUTO_INCREMENT PRIMARY KEY,
  ANr   INT NOT NULL,
  Tag   ENUM('Mo','Di','Mi','Do','Fr') NOT NULL,
  Von   TIME,
  Bis   TIME,
  FOREIGN KEY (ANr) REFERENCES aerzte(ANr)
    ON UPDATE CASCADE    -- ändert sich ANr in aerzte, wird sie hier mitgeändert
    ON DELETE RESTRICT   -- ein Arzt mit Sprechstunden kann nicht gelöscht werden
);
```

Der Fremdschlüssel sorgt für **referentielle Integrität**: Es kann keine Sprechstunde für einen Arzt geben, den es nicht gibt. Die Tabelle mit dem Primärschlüssel muss **zuerst** angelegt werden.

## Tabellen ändern: ALTER TABLE

```sql
ALTER TABLE aerzte ADD Telefon VARCHAR(30);                -- Spalte hinzufügen
ALTER TABLE aerzte ADD Strasse VARCHAR(80), ADD PLZ CHAR(5), ADD Ort VARCHAR(50);
ALTER TABLE aerzte MODIFY Telefon VARCHAR(40);              -- Datentyp ändern
ALTER TABLE aerzte CHANGE Telefon Tel VARCHAR(40);          -- umbenennen
ALTER TABLE aerzte DROP Tel;                                -- Spalte löschen
ALTER TABLE aerzte ADD INDEX idx_name (Name);               -- Index für schnelle Suche
```

Ein Fremdschlüssel lässt sich auch nachträglich ergänzen – z. B. im Szenario S4, wenn du die Rautenberg-Datenbank um neue Tabellen erweiterst. Hier bekommt jede Sprechstunde einen Raum:

```sql
CREATE TABLE raeume (
  RNr         INT AUTO_INCREMENT PRIMARY KEY,
  Bezeichnung VARCHAR(30) NOT NULL
);
ALTER TABLE sprechstunden ADD RNr INT;
ALTER TABLE sprechstunden ADD FOREIGN KEY (RNr) REFERENCES raeume(RNr);
```

## Ausprobieren an FlixBox: eine Merkliste

FlixBox möchte eine **Merkliste** einführen: Nutzer:innen merken sich Serien für später. Das ist eine m:n-Beziehung zwischen `nutzer` und `serien` – also eine Zwischentabelle mit zusammengesetztem Primärschlüssel und zwei Fremdschlüsseln.

```sql
-- db: streaming
DROP TABLE IF EXISTS merkliste;   -- falls du das Beispiel schon einmal ausgeführt hast
CREATE TABLE merkliste (
  nutzer_id    INT NOT NULL,
  serie_id     INT NOT NULL,
  hinzugefuegt DATE NOT NULL DEFAULT (CURRENT_DATE),
  PRIMARY KEY (nutzer_id, serie_id),          -- jede Serie nur einmal pro Person
  FOREIGN KEY (nutzer_id) REFERENCES nutzer(nutzer_id) ON DELETE CASCADE,
  FOREIGN KEY (serie_id)  REFERENCES serien(serie_id)
);
INSERT INTO merkliste (nutzer_id, serie_id) VALUES (1, 3), (1, 7), (2, 1);
SELECT * FROM merkliste;
```

Teste die referentielle Integrität: Eine Serie mit der Nummer 99 gibt es nicht.

```sql
-- db: streaming
-- Achtung, absichtlicher Fehler: Fremdschlüssel verletzt (Fehler 1452)
INSERT INTO merkliste (nutzer_id, serie_id) VALUES (1, 99);
```

## Löschen

```sql
DROP TABLE sprechstunden;        -- Tabelle samt Daten löschen
TRUNCATE TABLE aerzte;           -- nur alle Daten löschen, Struktur bleibt
DROP DATABASE anna_praxis;       -- ganze Datenbank löschen
```

> **Reihenfolge beim Löschen:** Erst die Tabellen mit Fremdschlüsseln (Detail), dann die Mastertabellen – sonst meldet MariaDB einen Fremdschlüssel-Fehler.
