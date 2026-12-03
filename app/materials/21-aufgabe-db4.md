---
title: "Aufgabe DB4: VoltGo-Ersatzteillager"
kapitel: Übungen
kurz: Die SQL-Aufgaben aus DB4.2 – direkt mit dem Ersatzteillager der VoltGo GmbH.
---
# Aufgabe DB4: Datenbanken implementieren

Jetzt geht es in die Praxis, genauer in die Umsetzung des Datenbankmodells. Die Werkstatt der **VoltGo GmbH** bestellt Ersatzteile für ihre E-Scooter bei verschiedenen Lieferanten. Lade die Beispiel-Datenbank **VoltGo – Ersatzteillager (Aufgabe DB4)** (`…_voltgo_lager`) – am einfachsten mit dem Beispiel unten.

| Tabelle | Attribute (PK fett, FK *kursiv*) |
|---|---|
| Mechaniker | **MeNr**, Name, Vorname, EMail |
| Lieferanten | **LaNr**, Name, Strasse, PLZ, Ort |
| Lieferungen | **LiNr**, Datum, *MeNr*, *LaNr* |
| Lieferpositionen | **LPNr**, *LiNr*, *ETNr*, Menge |
| Ersatzteile | **ETNr**, Bezeichnung, Preis, Lagerbestand, Art |

Die Art eines Ersatzteils ist ein Buchstabe: **A** = Akku und Elektrik, **S** = Sicherheitsteil, **V** = Verschleißteil. Manche Ersatzteile haben keine Art.

```sql
-- db: voltgo_lager
SHOW TABLES;
SELECT * FROM Ersatzteile;
```

## DB4.2 – Erstellen Sie die SQL-Anweisungen

1. Gewünscht ist eine Liste aller Ersatzteile **ohne** das Attribut „Art“. Verwenden Sie einen **Tabellen-Alias** für alle Felder.
2. Welche Ersatzteile besitzen **keine Art**?
3. Welche Lieferanten haben ihren Sitz im Postleitzahlbereich „2“? Eine Postleitzahl wird in der Form „D-12345“ erfasst.
4. Wie viele Lieferungen haben die Lieferanten im **aktuellen Jahr** getätigt? Die Angabe der Lieferanten-Nummer reicht und soll Sortierkriterium sein.
5. Erstellen Sie eine Liste der Lieferungen an den Mechaniker mit Nr. „17“ mit seinem vollständigen Namen. Die Mechaniker-Nummer ist nicht zu zeigen, wohl aber Liefer-Nummer und Lieferdatum.
6. In welcher **Gesamtmenge** wurde das Ersatzteil „Bremsbelag-Set“ bislang geliefert?
7. Erhöhen Sie die Preise aller Ersatzteile der Art „A“ um 2 %.
8. Löschen Sie alle Lieferanten aus „Bayreuth“. *(Was passiert – und warum?)*
9. Erweitern Sie die Tabelle Mechaniker um die Angaben zur Anschrift.

> **Tipps:** Für 3 brauchst du `LIKE`, für 4 `YEAR()`, `CURDATE()` und `GROUP BY`, für 6 `SUM()` und einen Join. Zur Kontrolle: Bei 6 kommt **155** heraus. Hast du dich bei 7–9 vertan? Lade die Datenbank unter *Beispiel-Datenbanken* einfach neu.
