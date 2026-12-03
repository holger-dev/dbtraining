---
title: Vom ERM zum Tabellenmodell
kapitel: 2 Design
kurz: Die drei Ableitungsregeln und die Auflösung von m:n-Beziehungen.
---
# Vom ERM zum Tabellenmodell – Ableitungsregeln

Die Überführung des ER-Modells in Tabellen läuft nach festen Regeln ab.

## Regel 1: Jeder Entitätstyp wird eine Tabelle

Dem ist nichts hinzuzufügen.

## Regel 2: 1:n – Fremdschlüssel in die Viele-Tabelle

Der Primärschlüssel der **Mastertabelle** (Eine-Seite) wird als **Fremdschlüssel** in die **Detailtabelle** (Viele-Seite) übernommen.
Kunden 1:n Rechnungen → `KundenNr` kommt als Fremdschlüssel in `Rechnungen`.
Ist eine Tabelle Viele-Tabelle für mehrere Beziehungen, hat sie entsprechend viele Fremdschlüssel (z. B. `Lieferungen` mit `ANr` **und** `LaNr`).

## Regel 3: m:n – eigene Zwischentabelle

Eine m:n-Beziehung lässt sich in Tabellen nicht direkt abbilden. Man bildet eine **Zwischentabelle** (z. B. `Projektteams` zwischen `Mitarbeiter` und `Projekte`). Sie enthält mindestens die beiden Fremdschlüssel und bekommt am einfachsten einen Autowert als Primärschlüssel. Sie kann weitere Attribute haben, die nur für diese Kombination gelten (z. B. Einsatzdauer, Zuschlag).

> **Merksatz:** Eine m:n-Beziehung wird aufgelöst durch **zwei 1:n-Beziehungen und eine Zwischentabelle**.

## Kurzschreibweise

Tabellenmodelle schreibt man oft kompakt auf – Primärschlüssel unterstrichen bzw. **fett**, Fremdschlüssel mit Pfeil:

```
Mitarbeiter (MNr, Name, Vorname)
Projekte    (PrNr, Bezeichnung, Start)
Projektteams(Nr, MNr → Mitarbeiter, PrNr → Projekte, Einsatzdauer)
```

## Umsetzung in SQL

```sql
CREATE TABLE mitarbeiter (
  MNr     INT AUTO_INCREMENT PRIMARY KEY,
  Name    VARCHAR(50) NOT NULL,
  Vorname VARCHAR(50)
);
CREATE TABLE projekte (
  PrNr        INT AUTO_INCREMENT PRIMARY KEY,
  Bezeichnung VARCHAR(80) NOT NULL,
  Start       DATE
);
-- Zwischentabelle: löst die m:n-Beziehung auf
CREATE TABLE projektteams (
  Nr           INT AUTO_INCREMENT PRIMARY KEY,
  MNr          INT NOT NULL,
  PrNr         INT NOT NULL,
  Einsatzdauer INT,
  FOREIGN KEY (MNr)  REFERENCES mitarbeiter(MNr),
  FOREIGN KEY (PrNr) REFERENCES projekte(PrNr)
);
```

## Übungsaufgaben aus der Infothek

- **ERD Auftragsverwaltung:** Kunden erteilen Aufträge, ein Auftrag enthält mehrere Artikel in bestimmten Mengen, Artikel kommen in vielen Aufträgen vor. Zeichne das ERD und leite das Tabellenmodell ab.
- **ERD Fortbildungsdatenbank:** Personen mit einer Funktion besuchen Kurse; jeder Kurs gehört zu einem Thema und findet in einem Raum statt. Vergleiche dein Ergebnis mit der Beispiel-Datenbank *Fortbildung*:

```sql
-- db: fortbildung
SHOW TABLES;
DESCRIBE Kursbesuche;   -- die Zwischentabelle zwischen Personen und Kurse
```
