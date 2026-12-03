---
title: Beziehungen (Kardinalitäten)
kapitel: 1 Struktur
kurz: 1:1, 1:n und m:n sicher bestimmen – mit der 2-Fragen-Technik.
---
# Beziehungen (Kardinalitäten)

Tabellen stehen in Beziehung zueinander. Die **Kardinalität** gibt an, wie viele Datensätze der einen Tabelle mit wie vielen der anderen verbunden sein können.

## Die 2-Fragen-Technik

Nur „sich etwas vorstellen“ führt oft in die Irre. Stelle immer **zwei Fragen**:

1. Wie viele Datensätze von Tabelle 2 gehören zu **einem** Datensatz von Tabelle 1?
2. Wie viele Datensätze von Tabelle 1 gehören zu **einem** Datensatz von Tabelle 2?

Das Ergebnis (1 oder n bzw. m) schreibst du an die Seite der *gezählten* Tabelle.

**Beispiel:** Ein Arzt behandelt viele Patienten → n an die Patienten. Ein Patient wird von verschiedenen Ärzten behandelt → m an die Ärzte. Ergebnis: **m:n**.

<svg viewBox="0 0 560 120" role="img" aria-label="1:n-Beziehung Kunden zu Rechnungen" style="max-width:560px">
  <rect x="10" y="30" width="150" height="56" rx="10" fill="none" stroke="currentColor" stroke-width="2"/>
  <text x="85" y="64" text-anchor="middle" font-size="16" fill="currentColor">Kunden</text>
  <rect x="400" y="30" width="150" height="56" rx="10" fill="none" stroke="currentColor" stroke-width="2"/>
  <text x="475" y="64" text-anchor="middle" font-size="16" fill="currentColor">Rechnungen</text>
  <line x1="160" y1="58" x2="400" y2="58" stroke="currentColor" stroke-width="2"/>
  <text x="175" y="50" font-size="16" fill="currentColor">1</text>
  <text x="380" y="50" font-size="16" fill="currentColor">n</text>
  <text x="280" y="105" text-anchor="middle" font-size="13" fill="currentColor">Ein Kunde hat viele Rechnungen, eine Rechnung gehört zu einem Kunden.</text>
</svg>

## Die drei Beziehungstypen

| Typ | Beispiel | Umsetzung im Tabellenmodell |
|---|---|---|
| **1:1** | Student – Studentenausweis | Fremdschlüssel in einer der beiden Tabellen (oft zusammenlegbar) |
| **1:n** | Kunde – Rechnungen | Fremdschlüssel in der **Viele-Tabelle** (Rechnungen) |
| **m:n** | Mitarbeiter – Projekte | eigene **Zwischentabelle** mit zwei Fremdschlüsseln |

## Üben: Welche Kardinalität?

<details><summary>Mitarbeiter – Firmenrechner (ein Rechner pro Person, wird nur von ihr genutzt)</summary>1:1</details>
<details><summary>Raum – Mitarbeiter (mehrere sitzen in einem Raum, jeder hat sein Büro)</summary>1:n</details>
<details><summary>Lieferant – Artikel</summary>m:n – ein Lieferant liefert viele Artikel, ein Artikel kann von mehreren Lieferanten kommen.</details>
<details><summary>Buch – Entleiher (in einer Bibliothek, über die Jahre)</summary>m:n</details>
<details><summary>Buch – Seiten</summary>1:n</details>
<details><summary>Wohnung – Mieter (im Laufe der Zeit)</summary>m:n – Menschen ziehen um, Wohnungen werden neu vermietet.</details>
<details><summary>Wohnung – Haus</summary>n:1 – ein Haus besteht aus mehreren Wohnungen.</details>
<details><summary>Serie – Genre (FlixBox)</summary>m:n – eine Serie kann mehrere Genres haben (Krimi <em>und</em> Thriller), ein Genre gehört zu vielen Serien. Aufgelöst über die Zwischentabelle <code>serien_genres</code> mit den Fremdschlüsseln <code>serie_id</code> und <code>genre_id</code>.</details>
<details><summary>Nutzer:in – Abo (FlixBox)</summary>n:1 – jede:r Nutzer:in hat genau ein Abo-Modell, ein Abo-Modell (z. B. „Premium“) haben viele. Fremdschlüssel <code>abo_id</code> in <code>nutzer</code>.</details>
<details><summary>Kunde – Scooter (VoltGo, Schadensmeldungen)</summary>m:n – eine Kundin meldet Schäden an vielen Scootern, ein Scooter bekommt Meldungen von vielen Kund:innen. Aufgelöst über die Tabelle <code>schadensmeldung</code> mit je einem Fremdschlüssel auf Kunde und Scooter.</details>

## Beziehungen in der Datenbank ansehen

**1:n** – der Fremdschlüssel `abo_id` steht in der Viele-Tabelle `nutzer`:

```sql
-- db: streaming
-- Jede:r Nutzer:in mit dem eigenen Abo (n:1)
SELECT n.benutzername, a.bezeichnung, a.preis_monat
FROM nutzer n
JOIN abos a ON a.abo_id = n.abo_id
ORDER BY a.preis_monat;
```

**m:n** – die Zwischentabelle `serien_genres` verbindet `serien` und `genres`:

```sql
-- db: streaming
-- So sieht eine aufgelöste m:n-Beziehung aus
SELECT s.titel, g.name AS genre
FROM serien_genres sg
JOIN serien s ON s.serie_id = sg.serie_id
JOIN genres g ON g.genre_id = sg.genre_id
ORDER BY s.titel, g.name;
```

Schau dir das Ergebnis genau an: Manche Serien tauchen mehrfach auf (mehrere Genres), manche Genres auch (mehrere Serien) – genau das bedeutet **m:n**.
