---
title: "Aufgabe DB4: Medikamentenlieferungen"
kapitel: Übungen
kurz: Die SQL-Aufgaben aus DB4.2 – direkt mit der passenden Datenbank.
---
# Aufgabe DB4: Datenbanken implementieren

Jetzt geht es in die Praxis, genauer in die Umsetzung des Datenbankmodells. Lade die Beispiel-Datenbank **Medikamentenlieferungen** (`…_medikamente`).

| Tabelle | Attribute (PK fett, FK *kursiv*) |
|---|---|
| Aerzte | **ANr**, Name, Vorname, EMail |
| Lieferanten | **LaNr**, Name, Strasse, PLZ, Ort |
| Lieferungen | **LiNr**, Datum, *ANr*, *LaNr* |
| Lieferpositionen | **LPNr**, *LiNr*, *MNr*, Menge |
| Medikamente | **MNr**, Bezeichnung, Preis, Lagerbestand, Art |

```sql
-- db: medikamente
SHOW TABLES;
SELECT * FROM Medikamente;
```

## DB4.2 – Erstellen Sie die SQL-Anweisungen

1. Gewünscht ist eine Liste aller Medikamente **ohne** das Attribut „Art“. Verwenden Sie einen **Tabellen-Alias** für alle Felder.
2. Welche Medikamente besitzen **keine Art**?
3. Welche Lieferanten haben ihren Sitz im Postleitzahlbereich „3“? Eine Postleitzahl wird in der Form „D-12345“ erfasst.
4. Wie viele Lieferungen haben die Lieferanten im **aktuellen Jahr** getätigt? Die Angabe der Lieferanten-Nummer reicht und soll Sortierkriterium sein.
5. Erstellen Sie eine Liste der Lieferungen des Arztes mit Nr. „17“ mit seinem vollständigen Namen. Die Arzt-Nummer ist nicht zu zeigen, wohl aber Liefer-Nummer und Lieferdatum.
6. In welcher **Gesamtmenge** wurde das Medikament „KopfFrei“ bislang geliefert?
7. Erhöhen Sie die Preise aller Medikamente der Art „A“ um 2 %.
8. Löschen Sie alle Lieferanten aus „Bayreuth“. *(Was passiert – und warum?)*
9. Erweitern Sie die Tabelle Ärzte um die Angaben zur Anschrift.

> **Tipps:** Für 3 brauchst du `LIKE`, für 4 `YEAR()`, `CURDATE()` und `GROUP BY`, für 6 `SUM()` und einen Join. Hast du dich bei 7–9 vertan? Lade die Datenbank unter *Beispiel-Datenbanken* einfach neu.
