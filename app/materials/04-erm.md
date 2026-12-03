---
title: Das ER-Modell
kapitel: 2 Design
kurz: Entitäten, Attribute, Beziehungen – Chen- und Krähenfuß-Notation.
---
# Das ER-Modell (ERM)

Das **Entity-Relationship-Modell** beschreibt einen Ausschnitt der realen Welt so genau, dass man daraus Tabellen und Beziehungen für eine Datenbank ableiten kann. Es wurde 1976 von **Peter Chen** vorgestellt und ist die erste Modellierungssprache für konzeptionelle Schemata.

## Begriffe

- **Entität (Entity):** ein Objekt der realen Welt, z. B. die FlixBox-Nutzerin *pixelpaula*.
- **Entitätstyp:** Zusammenfassung gleichartiger Entitäten, z. B. *Nutzer* → wird zur Tabelle.
- **Attribut:** Eigenschaft eines Entitätstyps mit eindeutigem Namen, z. B. *Geburtsjahr*.
- **Beziehung (Relationship):** logische Verknüpfung zwischen Entitätstypen, z. B. *Nutzer schaut Episode*.
- **Kardinalität:** wie viele Entitäten maximal miteinander verbunden sind (1:1, 1:n, n:1, m:n).

## Darstellung (Notationen)

| Element | Chen-Notation | Krähenfuß-Notation |
|---|---|---|
| Entitätstyp | Rechteck | Rechteck (oft mit Attributliste) |
| Attribut | Ellipse am Rechteck | Zeile im Rechteck |
| Beziehung | Raute zwischen den Rechtecken | Linie zwischen den Rechtecken |
| Kardinalität | 1, n, m an der Linie | Strich (1) bzw. „Krähenfuß“ (viele) am Linienende |

**Primärschlüssel** werden unterstrichen, **Fremdschlüssel** gestrichelt unterstrichen (oder mit PK/FK gekennzeichnet). Im Sinne der Kammerprüfung werden die Schlüssel im ERD immer erwartet.

## Vorgehen beim Modellieren

1. Entitätstypen und ihre Beziehungen erkennen (Substantive → Entitätstypen, Verben → Beziehungen).
2. Kardinalitäten mit der **2-Fragen-Technik** bestimmen.
3. Attribute festlegen und Primärschlüssel wählen.
4. Mit den **Ableitungsregeln** in ein Tabellenmodell überführen (nächstes Kapitel).
5. Tabellen auf Redundanzen prüfen (**Normalisierung**).

## Beispiel: VoltGo-Ersatzteillager (Aufgabe DB4)

| Tabelle | Attribute (PK fett, FK *kursiv*) |
|---|---|
| Mechaniker | **MeNr**, Name, Vorname, EMail |
| Lieferanten | **LaNr**, Name, Strasse, PLZ, Ort |
| Lieferungen | **LiNr**, Datum, *MeNr*, *LaNr* |
| Lieferpositionen | **LPNr**, *LiNr*, *ETNr*, Menge |
| Ersatzteile | **ETNr**, Bezeichnung, Preis, Lagerbestand, Art |

Beziehungen: Mechaniker 1:n Lieferungen, Lieferanten 1:n Lieferungen, Lieferungen 1:n Lieferpositionen, Ersatzteile 1:n Lieferpositionen. Lieferungen und Ersatzteile stehen also in einer **m:n-Beziehung**, die über **Lieferpositionen** aufgelöst ist.

## Beispiel: Die E-Sport-Schulliga

| Tabelle | Attribute (PK fett, FK *kursiv*) |
|---|---|
| spiele | **spiel_id**, titel, genre, usk |
| teams | **team_id**, name, schule, stadt, gegruendet |
| spieler | **spieler_id**, gamertag, vorname, jahrgang, *team_id*, rolle |
| turniere | **turnier_id**, name, *spiel_id*, start, preisgeld |
| matches | **match_id**, *turnier_id*, *heim_id*, *gast_id*, punkte_heim, punkte_gast, gespielt_am |

Besonderheit: Zwischen `teams` und `matches` gibt es **zwei** Beziehungen – ein Team spielt als *Heimteam* und als *Gastteam*. Deshalb hat `matches` zwei Fremdschlüssel auf dieselbe Tabelle (`heim_id` und `gast_id`). Ein Spieler *kann* ein Team haben (`team_id` darf `NULL` sein) – die Kardinalität ist also 0..1 zu n.

```sql
-- db: esport
-- Die Beziehungen der Liga: welche Fremdschlüssel gibt es?
SELECT TABLE_NAME AS tabelle, COLUMN_NAME AS fremdschluessel, REFERENCED_TABLE_NAME AS verweist_auf
FROM information_schema.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL
ORDER BY tabelle;
```

> **Werkzeuge für ERDs:** draw.io / diagrams.net (kostenlos, im Browser), yEd oder MySQL Workbench.
