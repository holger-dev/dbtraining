---
title: Schlüssel
kapitel: 1 Struktur
kurz: Primärschlüssel, Schlüsselkandidaten, Fremdschlüssel – und wie man einen Primärschlüssel bildet.
---
# Schlüssel

## Schlüsselarten

- **Schlüsselkandidaten:** alle Attribute oder Attributkombinationen, die jede Zeile einer Tabelle eindeutig identifizieren können.
- **Primärschlüssel (PK):** der Schlüsselkandidat, der zur Identifizierung ausgewählt wird. Er darf nie leer (`NULL`) und nie doppelt sein.
- **Sekundärschlüssel:** Attribute, über die man Zeilen ebenfalls suchen kann, die sie aber nicht unbedingt eindeutig identifizieren (z. B. `Titel`). Nicht gewählte Schlüsselkandidaten sind Sekundärschlüssel *mit* identifizierender Eigenschaft.
- **Nichtschlüsselattribute:** alle übrigen Attribute.
- **Fremdschlüssel (FK):** ein Attribut, das in einer *anderen* Tabelle der Primärschlüssel ist. Darüber werden Tabellen verknüpft.

**Beispiel Tabelle `Bücher`:**

| Attribut | Art |
|---|---|
| BuchNr | Primärschlüssel |
| ISBN | Schlüsselkandidat |
| Titel | Sekundärschlüssel |
| Autor | Nichtschlüssel |
| Jahr | Nichtschlüssel |
| VerlagsNr | Fremdschlüssel (→ Verlage) |

## Wie bilde ich einen Primärschlüssel?

1. **Autowert** (in MariaDB `AUTO_INCREMENT`): eine ganze Zahl, die beim Einfügen automatisch hochgezählt wird. Lücken durch Löschen werden nicht wieder aufgefüllt. **Die Praxis-Empfehlung.**
2. **Sprechender Schlüssel**, z. B. `HH_0017` für den 17. Kunden aus Hamburg – man kann etwas ablesen, erzeugt aber Redundanz zum Ort.
3. **Natürlicher Schlüssel**: ein Attribut, das ohnehin eindeutig ist, z. B. eine E-Mail-Adresse oder die Scooter-Nummer, die auf jedem E-Scooter klebt (`scooter.ScooterNr` in der VoltGo-Datenbank aus Szenario S4).

**Zusammengesetzte Schlüssel** – Vorsicht: In einer Tabelle `Autoverleih(KundenNr, AutoNr, Ausleihdatum, …)` reicht `KundenNr + AutoNr` nicht, weil derselbe Kunde dasselbe Auto mehrmals leihen kann. Man bräuchte auch noch das Datum – und dieser dreiteilige Schlüssel wandert dann als Fremdschlüssel in jede abhängige Tabelle. Deshalb gilt in der Praxis: **Im Zweifel einen Autowert als Primärschlüssel nehmen.**

Ein zusammengesetzter Schlüssel ist dagegen genau richtig in einer **Zwischentabelle**, in der jede Kombination nur einmal vorkommen darf. Bei FlixBox ordnet `serien_genres` jeder Serie ihre Genres zu – der Primärschlüssel besteht aus `serie_id` **und** `genre_id`:

```sql
-- db: streaming
-- Primärschlüssel, Schlüsselkandidaten und Fremdschlüssel bei FlixBox
SHOW CREATE TABLE serien_genres;   -- PRIMARY KEY (serie_id, genre_id) + zwei FOREIGN KEYs
SHOW INDEX FROM nutzer;            -- PRIMARY = nutzer_id; benutzername und email sind UNIQUE = Schlüsselkandidaten
```

So legst du selbst eine Tabelle mit Autowert an (am besten in deiner leeren Datenbank `<benutzername>_db`):

```sql
CREATE TABLE kundenkartei (
  KundenNr INT AUTO_INCREMENT PRIMARY KEY,
  Name     VARCHAR(60) NOT NULL,
  Ort      VARCHAR(60),
  EMail    VARCHAR(100) UNIQUE      -- Schlüsselkandidat: eindeutig, aber nicht PK
);
INSERT INTO kundenkartei (Name, Ort, EMail) VALUES ('Meyer', 'Hamburg', 'meyer@example.org');
INSERT INTO kundenkartei (Name, Ort, EMail) VALUES ('Schulz', 'Kiel', 'schulz@example.org');
SELECT * FROM kundenkartei;   -- KundenNr wurde automatisch vergeben
```
