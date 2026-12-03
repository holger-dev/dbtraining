---
title: "Übung: Abfragen (Fortbildung)"
kapitel: Übungen
kurz: Die Übungen „Üben Sie Abfragen“ und „spezielle Abfragen“ aus der Infothek – mit Lösungen.
---
# Übung: Abfragen mit der Fortbildungsdatenbank

Lade zuerst die Beispiel-Datenbank **Fortbildung** (Menü *Beispiel-Datenbanken*). Versuche jede Aufgabe erst selbst, dann vergleiche mit der Lösung. Verändere zur Übung Suchwerte und Parameter.

Tabellen: `Personen(PNr, Name, Vorname, FNr)`, `Funktionen(FNr, Funktion)`, `Themen(TNr, Thema)`, `Kurse(KNr, Kursbezeichnung, Kursort, TNr)`, `Kursbesuche(KBNr, PNr, KNr)`.

```sql
-- db: fortbildung
-- Starte hier: Überblick über die Tabellen
SHOW TABLES;
```

## Teil A – Grundlegende Abfragen

**A1** Zeige eine Liste aller Personen an.
<details><summary>Lösung</summary><pre><code>SELECT * FROM Personen;</code></pre></details>

**A2** Zeige eine Liste der unterschiedlichen Nachnamen an.
<details><summary>Lösung</summary><pre><code>SELECT Name FROM Personen GROUP BY Name;
-- alternativ
SELECT DISTINCT Name FROM Personen;</code></pre></details>

**A3** Zeige die unterschiedlichen Nachnamen mit ihrer Häufigkeit an.
<details><summary>Lösung</summary><pre><code>SELECT COUNT(*) AS Anzahl, Name FROM Personen GROUP BY Name;</code></pre></details>

**A4** Zeige die Kurse im Raum „2015.1.10“ mit den Spalten Kursnummer und Kursort.
<details><summary>Lösung</summary><pre><code>SELECT KNr, Kursort FROM Kurse WHERE Kursort = '2015.1.10';</code></pre></details>

**A5** Zeige alle Kurse, die nicht im Raum „2015.1.10“ stattfinden und deren Themennummer größer als 1 ist – mit Kursnummer, Kursbezeichnung und Themennummer. Die Spaltenköpfe sollen ausgeschrieben sein.
<details><summary>Lösung</summary><pre><code>SELECT KNr AS KursNr, Kursbezeichnung, TNr AS ThemenNr
FROM Kurse
WHERE Kursort &lt;&gt; '2015.1.10' AND TNr &gt; 1;</code></pre></details>

**A6** Sortiere die Liste aus A5 absteigend nach Themennummer und aufsteigend nach Kursnummer.
<details><summary>Lösung</summary><pre><code>SELECT KNr AS KursNr, Kursbezeichnung, TNr AS ThemenNr
FROM Kurse
WHERE Kursort &lt;&gt; '2015.1.10' AND TNr &gt; 1
ORDER BY TNr DESC, KNr ASC;</code></pre></details>

**A7** Zeige die Kursbesuche mit Kursbezeichnung und Themennummer, absteigend nach Themennummer.
<details><summary>Lösung</summary><pre><code>SELECT Kursbesuche.KNr, Kurse.Kursbezeichnung, Kurse.TNr
FROM Kursbesuche, Kurse
WHERE Kursbesuche.KNr = Kurse.KNr
ORDER BY Kurse.TNr DESC;</code></pre></details>

**A8** Wie A7, aber nur Kurse mit Themennummer größer als 2.
<details><summary>Lösung</summary><pre><code>SELECT Kursbesuche.KNr, Kurse.Kursbezeichnung, Kurse.TNr
FROM Kursbesuche JOIN Kurse ON Kursbesuche.KNr = Kurse.KNr
WHERE Kurse.TNr &gt; 2
ORDER BY Kurse.TNr;</code></pre></details>

**A9** Zeige Kursnummer, Kursbezeichnung und Themennummer der Kurse, die von Personen belegt wurden, deren Personalnummer größer ist als die von Hans Meier.
<details><summary>Lösung</summary><pre><code>SELECT Kursbesuche.KNr, Kurse.Kursbezeichnung, Kurse.TNr
FROM Kursbesuche, Kurse
WHERE Kursbesuche.KNr = Kurse.KNr
  AND Kursbesuche.PNr &gt; (SELECT PNr FROM Personen WHERE Name = 'Meier' AND Vorname = 'Hans')
ORDER BY Kurse.TNr;</code></pre></details>

**A10** Gib die Anzahl der verschiedenen Namen in der Tabelle Personen aus (nicht so leicht).
<details><summary>Lösung</summary><pre><code>SELECT COUNT(*) AS Anzahl FROM (SELECT DISTINCT Name FROM Personen) AS n;
-- oder
SELECT COUNT(DISTINCT Name) AS Anzahl FROM Personen;</code></pre></details>

## Teil B – Spezielle Abfragen

Zeige alle Personenlisten nach der Personalnummer sortiert an.

**B1** Alle Personen, deren Nachname mit „M“ beginnt.
<details><summary>Lösung</summary><pre><code>SELECT * FROM Personen WHERE Name LIKE 'M%' ORDER BY PNr;</code></pre></details>

**B2** … deren Nachname ein „e“ enthält.
<details><summary>Lösung</summary><pre><code>SELECT * FROM Personen WHERE Name LIKE '%e%' ORDER BY PNr;</code></pre></details>

**B3** … deren Nachname an zweiter Stelle ein „e“ hat – und dann: an zweiter Stelle *kein* „e“.
<details><summary>Lösung</summary><pre><code>SELECT * FROM Personen WHERE Name LIKE '_e%' ORDER BY PNr;
SELECT * FROM Personen WHERE Name NOT LIKE '_e%' ORDER BY PNr;</code></pre></details>

**B4** … die „Meier“, „Meyer“, „Schmid“ oder „Schmidt“ heißen.
<details><summary>Lösung</summary><pre><code>SELECT * FROM Personen WHERE Name IN ('Meier','Meyer','Schmid','Schmidt') ORDER BY PNr;</code></pre></details>

**B5** … deren Nachname mit einem Buchstaben zwischen „A“ und „M“ beginnt.
<details><summary>Lösung</summary><pre><code>SELECT * FROM Personen WHERE Name BETWEEN 'A' AND 'N' ORDER BY PNr;</code></pre></details>

**B6** … bei denen das Quadrat der Funktionsnummer zwischen 2 und 10 liegt – und dann: *nicht* zwischen 2 und 10.
<details><summary>Lösung</summary><pre><code>SELECT * FROM Personen WHERE FNr*FNr BETWEEN 2 AND 10 ORDER BY PNr;
SELECT * FROM Personen WHERE FNr*FNr NOT BETWEEN 2 AND 10 ORDER BY PNr;</code></pre></details>

**B7** Lege zwei Testdatensätze (Name Test1 und Test2) mit Funktionsnummer NULL an und wiederhole B6. Unterschied?
<details><summary>Lösung</summary><pre><code>INSERT INTO Personen (Name, FNr) VALUES ('Test1', NULL), ('Test2', NULL);</code></pre>Datensätze mit NULL-Werten erscheinen in keiner der beiden Abfragen.</details>

**B8** Alle Personen mit Funktionsnamen – als Inner Join und als Left Join. Unterschied?
<details><summary>Lösung</summary><pre><code>SELECT P.PNr, P.Name, F.Funktion
FROM Personen AS P, Funktionen AS F
WHERE P.FNr = F.FNr ORDER BY PNr;

SELECT P.PNr, P.Name, F.Funktion
FROM Personen AS P LEFT JOIN Funktionen AS F ON P.FNr = F.FNr
ORDER BY PNr;</code></pre>Beim Inner Join fehlen Test1/Test2 (P.FNr = F.FNr ist für NULL nie wahr), beim Left Join erscheinen sie mit NULL.</details>

**B9** Alle Personen, deren Name mit „N“ oder einem späteren Buchstaben beginnt, mit Funktionsnamen (Left Join).
<details><summary>Lösung</summary><pre><code>SELECT P.PNr, P.Name, F.Funktion
FROM Personen AS P LEFT JOIN Funktionen AS F ON P.FNr = F.FNr
WHERE P.Name &gt;= 'N' ORDER BY PNr;</code></pre></details>

**B10** Alle Personen mit Funktionsnummer kleiner oder gleich 2 (Left Join). Wie bekommst du Test1/Test2 trotzdem in die Liste?
<details><summary>Lösung</summary><pre><code>SELECT P.PNr, P.Name, F.Funktion
FROM Personen AS P LEFT JOIN Funktionen AS F ON P.FNr = F.FNr
WHERE P.FNr &lt;= 2 OR P.FNr IS NULL
ORDER BY PNr;</code></pre></details>
