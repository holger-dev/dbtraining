---
title: Daten, Datenbanken, DBMS
kapitel: 1 Struktur
kurz: Daten vs. Informationen, Aufbau eines Datenbanksystems, Datenbankmodelle.
---
# Daten, Datenbanken, DBMS

## Daten und Informationen

**Informationen** sind sinnliche Wahrnehmungen, denen wir eine Bedeutung zuschreiben können.
**Daten** sind *strukturierte* Informationen. Die Struktur ergibt sich aus dem **Zweck** der Datensammlung – der Zweck legt fest, welche Daten in die Datenbank aufgenommen werden.

- Sind alle Daten Informationen? **Ja.**
- Sind alle Informationen Daten? **Nein** – erst wenn sie strukturiert erfasst werden.

## Aufbau eines Datenbanksystems

Ein **Datenbanksystem (DBS)** besteht aus

- der eigentlichen **Datenbank (DB)**, in der die strukturierten Daten gespeichert sind, und
- dem **Datenbankmanagementsystem (DBMS)**, das die Daten verwaltet (Anlegen, Ändern, Löschen, Abfragen, Zugriffsrechte).

> **DBS = DB + DBMS**

Benutzt wird das System über **Anwendungssoftware**: ein Webshop wie ByteBay, die App eines Streamingdienstes wie FlixBox, eine Praxissoftware wie bei Dr. Rautenberg – oder hier das SQL-Labor. Das DBMS in diesem Kurs ist **MariaDB** (ein Abkömmling von MySQL, wie in XAMPP).

## Datenbankmodelle

| Modell | Idee | Beispiel |
|---|---|---|
| hierarchisch | Baumstruktur, jeder Datensatz hat genau einen „Elternteil“ | Dateisystem, frühe Großrechner-DBs |
| Netzwerk | Datensätze können mehrere Vorgänger haben | ältere Großrechnersysteme |
| **relational** | Daten in **Tabellen**, verknüpft über **Schlüssel** | MariaDB, MySQL, PostgreSQL, Oracle, SQL Server |
| objektorientiert / NoSQL | Objekte, Dokumente, Schlüssel-Wert-Paare, Graphen | MongoDB, Redis, Neo4j |

Im Lernfeld arbeiten wir ausschließlich mit **relationalen Datenbanken** (RDBMS).

## Begriffe im relationalen Modell

| Begriff | auch genannt | Bedeutung |
|---|---|---|
| Tabelle | Relation, Entitätstyp | Sammlung gleichartiger Datensätze, z. B. `nutzer` bei FlixBox |
| Datensatz | Zeile, Tupel, Entität | eine konkrete Nutzerin, z. B. *pixelpaula* |
| Attribut | Spalte, Feld | eine Eigenschaft, z. B. `registriert` (seit wann jemand dabei ist) |
| Attributwert | Feldinhalt | z. B. `2023-02-11` |
| Wertebereich | Domäne, Datentyp | erlaubte Werte, z. B. `DATE` |

```sql
-- db: streaming
-- Eine Tabelle ansehen: erst die Struktur (Attribute und Datentypen), dann der Inhalt (Datensätze)
DESCRIBE nutzer;
SELECT * FROM nutzer;
```

Jede Zeile des Ergebnisses ist ein **Datensatz**, jede Spalte ein **Attribut**. Bei `DESCRIBE` siehst du in der Spalte `Type` den **Wertebereich** jedes Attributs.
