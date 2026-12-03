---
title: Normalisierung
kapitel: 3 Optimierung
kurz: Redundanzen erkennen und beseitigen – praktisch und mit 1. bis 3. Normalform.
---
# Normalisierung

In eine Tabelle könnte man hineinschreiben, wozu man Lust hat – auch mehrere Werte in eine Zelle oder dieselben Daten mehrfach. Solche **redundanten** Tabellen haben Nachteile:

- erhöhter Speicherbedarf,
- unübersichtliche Struktur,
- **Anomalien**: Werden doppelte Daten nicht überall gleich geändert, sind sie **inkonsistent** (Änderungs-, Einfüge- und Löschanomalie),
- evtl. schlechtere Performanz.

## Normalisierung in 10 Minuten

Abhilfe schaffen neue Spalten, neue Zeilen und vor allem **neue Tabellen mit Beziehungen**. In der Praxis genügt meist dieses Verfahren:

1. Schreibe **nur einen Wert in eine Zelle**.
2. Schreibe Daten, die inhaltlich zusammengehören, **in eine Tabelle**.
3. Gib als Primärschlüssel eine **einfache ID** an (Autowert oder etwas eindeutig Gegebenes).
4. Benutze **keine redundanten Felder** – zentralisiere mehrfach vorkommende Informationen in einer neuen Tabelle.
5. Bei **1:n** steht der Fremdschlüssel auf der Viele-Seite.
6. Bei **m:n** bildest du eine **Zwischentabelle**.

## Die Normalformen (Überblick)

| Normalform | Bedingung | typischer Verstoß |
|---|---|---|
| **1. NF** | Alle Attributwerte sind **atomar** (ein Wert pro Zelle), keine Wiederholungsgruppen. | `Telefon: "040 123, 0171 456"` |
| **2. NF** | 1. NF und jedes Nichtschlüsselattribut hängt vom **ganzen** Primärschlüssel ab. | Bei PK (BestellNr, ArtikelNr) hängt `Artikelname` nur von ArtikelNr ab. |
| **3. NF** | 2. NF und kein Nichtschlüsselattribut hängt **transitiv** (über ein anderes Nichtschlüsselattribut) vom PK ab. | `PLZ → Ort` in einer Kundentabelle. |

> Ausführlich wird die Normalisierung im 2. Ausbildungsjahr behandelt.

## Beispiel aus DB3: Lieferantenpreise aus Excel

Die Werkstatt der VoltGo GmbH pflegte die Lieferantenpreise in einer Excel-Tabelle – pro Zeile ein Lieferant mit allen Ersatzteilen und Preisen nebeneinander. Probleme: Ändert sich die Adresse eines Lieferanten, muss sie mehrfach geändert werden; ein neues Ersatzteil braucht eine neue Spalte; leere Zellen, wo ein Lieferant ein Ersatzteil nicht führt.

Besser: drei Tabellen.

```sql
CREATE TABLE lieferant (LaNr INT AUTO_INCREMENT PRIMARY KEY, Name VARCHAR(80), Ort VARCHAR(50));
CREATE TABLE ersatzteil (ETNr INT AUTO_INCREMENT PRIMARY KEY, Bezeichnung VARCHAR(80));
-- m:n-Zwischentabelle mit dem Attribut, das nur für die Kombination gilt: dem Preis
CREATE TABLE lieferantenpreis (
  Nr    INT AUTO_INCREMENT PRIMARY KEY,
  LaNr  INT NOT NULL,
  ETNr  INT NOT NULL,
  Preis DECIMAL(8,2) NOT NULL,
  UNIQUE (LaNr, ETNr),
  FOREIGN KEY (LaNr) REFERENCES lieferant(LaNr),
  FOREIGN KEY (ETNr) REFERENCES ersatzteil(ETNr)
);
```

## Übung (Infothek): Projektdatenbank & 3 Problemfälle

Prüfe die Tabellen auf Wiederholungsgruppen, zusammengesetzte Werte und Abhängigkeiten. Zerlege sie schrittweise und lege das Ergebnis im SQL-Labor als Tabellen an. Teste mit `INSERT`, ob die Anomalien verschwunden sind.
