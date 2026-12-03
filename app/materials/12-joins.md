---
title: Tabellen verknüpfen (JOIN)
kapitel: 4 SQL
kurz: Daten aus mehreren Tabellen: impliziter Join, INNER JOIN, LEFT JOIN und NULL.
---
# Tabellen verknüpfen (JOIN)

Die Daten einer normalisierten Datenbank liegen in mehreren Tabellen. Mit einem **Join** führst du sie über **Primär- und Fremdschlüssel** wieder zusammen.

## Impliziter Join (Bedingung im WHERE)

```sql
-- db: fortbildung
SELECT Kursbesuche.KNr, Kurse.Kursbezeichnung, Kurse.TNr
FROM Kursbesuche, Kurse
WHERE Kursbesuche.KNr = Kurse.KNr
ORDER BY Kurse.TNr DESC;
```

> **Vergisst du die Join-Bedingung**, wird jede Zeile mit jeder kombiniert (*kartesisches Produkt*) – bei großen Tabellen Millionen Zeilen.

## INNER JOIN (explizit, empfohlen)

```sql
-- db: fortbildung
SELECT P.PNr, P.Name, F.Funktion
FROM Personen AS P
INNER JOIN Funktionen AS F ON P.FNr = F.FNr
ORDER BY P.PNr;
```

Ein Inner Join liefert nur Zeilen, für die es in **beiden** Tabellen einen Partner gibt.

## LEFT JOIN – auch ohne Partner

```sql
-- db: fortbildung
-- erst zwei Personen ohne Funktion anlegen
INSERT INTO Personen (Name, FNr) VALUES ('Test1', NULL), ('Test2', NULL);

-- Inner Join: Test1/Test2 fehlen
SELECT P.PNr, P.Name, F.Funktion
FROM Personen AS P INNER JOIN Funktionen AS F ON P.FNr = F.FNr ORDER BY P.PNr;

-- Left Join: alle Personen, Funktion ggf. NULL
SELECT P.PNr, P.Name, F.Funktion
FROM Personen AS P LEFT JOIN Funktionen AS F ON P.FNr = F.FNr ORDER BY P.PNr;
```

Beim **LEFT JOIN** erscheinen alle Zeilen der linken Tabelle; fehlt der Partner, stehen dort `NULL`-Werte.

## Vorsicht mit NULL im WHERE

```sql
-- db: fortbildung
SELECT P.PNr, P.Name, F.Funktion
FROM Personen AS P LEFT JOIN Funktionen AS F ON P.FNr = F.FNr
WHERE P.FNr <= 2 OR P.FNr IS NULL      -- ohne "OR ... IS NULL" fallen Test1/Test2 wieder heraus
ORDER BY P.PNr;
```

Jeder Vergleich mit `NULL` (`=`, `<`, `>` …) ist **unbekannt** und damit nie wahr. Auf leere Werte prüfst du nur mit `IS NULL`.

## Mehr als zwei Tabellen

```sql
-- db: voltgo_lager
-- Wer hat welches Ersatzteil von welchem Lieferanten bekommen? Vier Tabellen verknüpft
SELECT l.LiNr, l.Datum, la.Name AS Lieferant, e.Bezeichnung, lp.Menge
FROM Lieferungen AS l
JOIN Lieferanten AS la ON la.LaNr = l.LaNr
JOIN Lieferpositionen AS lp ON lp.LiNr = l.LiNr
JOIN Ersatzteile AS e ON e.ETNr = lp.ETNr
ORDER BY l.Datum, l.LiNr;
```

```sql
-- db: streaming
-- Wer hat was auf welchem Gerät geschaut? Vier Tabellen über drei Fremdschlüssel verknüpft
SELECT n.benutzername, s.titel, e.staffel, e.folge, e.titel AS episode, w.geraet, w.minuten
FROM wiedergaben w
JOIN nutzer   n ON n.nutzer_id  = w.nutzer_id
JOIN episoden e ON e.episode_id = w.episode_id
JOIN serien   s ON s.serie_id   = e.serie_id
ORDER BY w.gestartet DESC;
```

## Dieselbe Tabelle zweimal joinen

In der E-Sport-Liga verweist ein Match **zweimal** auf `teams`: einmal für das Heimteam, einmal für das Gastteam. Dann joinst du `teams` zweimal – mit zwei verschiedenen Aliasen:

```sql
-- db: esport
SELECT t.name AS turnier, h.name AS heim, m.punkte_heim, m.punkte_gast, g.name AS gast
FROM matches m
JOIN turniere t ON t.turnier_id = m.turnier_id
JOIN teams h    ON h.team_id = m.heim_id      -- h = Heimteam
JOIN teams g    ON g.team_id = m.gast_id      -- g = Gastteam
ORDER BY m.gespielt_am;
```

## LEFT JOIN in der Praxis: „Wer hat nichts?“

Mit LEFT JOIN und `IS NULL` findest du Datensätze **ohne** Partner – z. B. Ladenhüter, die noch nie bestellt wurden:

```sql
-- db: shop
SELECT p.name, p.marke, p.lagerbestand
FROM produkte p
LEFT JOIN bestellpositionen bp ON bp.produkt_id = p.produkt_id
WHERE bp.position_id IS NULL;
```

```sql
-- db: esport
-- Spieler:innen ohne Team bleiben beim LEFT JOIN erhalten (team = NULL)
SELECT s.gamertag, s.vorname, t.name AS team
FROM spieler s
LEFT JOIN teams t ON t.team_id = s.team_id
ORDER BY t.name, s.gamertag;
```
