---
title: So arbeitest du im SQL-Labor
kapitel: Start
kurz: Deine Datenbanken, die Beispiel-Datenbanken, der Editor, Import/Export – der Ersatz für XAMPP.
---
# So arbeitest du im SQL-Labor

Im Lernfeld 5 hast du bisher XAMPP mit MySQL/MariaDB und HeidiSQL oder phpMyAdmin installiert. Das **SQL-Labor** ersetzt diese Installation: Es läuft im Browser, und du bekommst einen **eigenen, abgeschotteten Datenbankbereich** auf dem Schulserver. Die SQL-Sprache ist dieselbe (MariaDB), alles aus dem Unterricht funktioniert also genauso.

## Deine Datenbanken

- Du startest mit einer leeren Datenbank **`<benutzername>_db`**.
- Weitere Datenbanken darfst du selbst anlegen. Ihr Name muss immer mit **`<benutzername>_`** beginnen, z. B. `anna_projekt`.
- Andere Datenbanken (auch die deiner Mitschüler:innen) kannst du weder sehen noch verändern – außer jemand lädt dich ausdrücklich in ein Team ein (siehe [Gemeinsam arbeiten](#/lernen/00-teamarbeit)).

```sql
-- Eine neue Datenbank anlegen und hineinwechseln (ersetze anna durch deinen Benutzernamen)
CREATE DATABASE anna_test;
USE anna_test;
```

## Der Editor

| Aktion | So geht's |
|---|---|
| Alles ausführen | **▶ Ausführen** oder <kbd>Strg</kbd>+<kbd>Enter</kbd> |
| Nur eine Anweisung ausführen | markieren bzw. Cursor hineinsetzen, dann **▶ Markierung** oder <kbd>Strg</kbd>+<kbd>Umschalt</kbd>+<kbd>Enter</kbd> |
| Tabellen- und Spaltennamen vorschlagen lassen | <kbd>Strg</kbd>+<kbd>Leertaste</kbd> |
| `SELECT * FROM tabelle` einfügen | in der Tabellenliste links doppelklicken |

Mehrere Anweisungen trennst du mit einem **Semikolon `;`**. Bei einem Fehler stoppt die Ausführung, und du siehst, in welcher **Zeile** er steckt – oft mit einem Tipp, woran es liegt.

**Lernen neben dem Editor:** Du kannst jedes Kapitel auch direkt in der SQL-Ansicht als Lernpanel neben dem Editor öffnen. Bei jedem SQL-Beispiel gibt es dann zwei Knöpfe: **▶ Neuer Tab** öffnet das Beispiel in einem eigenen Tab, **＋ Einfügen** setzt es in deinen aktuellen Tab ein.

## Beispiel-Datenbanken

Unter **Beispiele** lädst du mit einem Klick fertige Datenbanken mit Testdaten. Sie heißen dann `<benutzername>_streaming`, `<benutzername>_shop` usw. Die meisten Beispiele im Lernmaterial verwenden diese drei:

| Datenbank | Worum geht's? | Tabellen |
|---|---|---|
| 🎬 **FlixBox** (`…_streaming`) | ein Streamingdienst: Wer schaut welche Serie, wie lange, auf welchem Gerät? | `abos`, `nutzer`, `serien`, `genres`, `serien_genres`, `episoden`, `wiedergaben` |
| 🛒 **ByteBay** (`…_shop`) | ein Online-Shop: Umsätze, Bestseller, Ladenhüter | `kategorien`, `produkte`, `kunden`, `bestellungen`, `bestellpositionen`, `bewertungen` |
| 🎮 **E-Sport-Schulliga** (`…_esport`) | Teams aus Berufsschulen spielen Turniere gegeneinander | `spiele`, `teams`, `spieler`, `turniere`, `matches` |

Dazu kommen die Datenbanken aus den Aufgaben des Lernfelds:

- **Medikamentenlieferungen** (`…_medikamente`) – für [Aufgabe DB4](#/lernen/21-aufgabe-db4),
- **Fortbildungsdatenbank** (`…_fortbildung`) – für die [Übungen zu Abfragen](#/lernen/20-uebung-abfragen),
- **Praxis Dr. Rautenberg** (`…_rautenberg`) – die Startdatenbank für das [Szenario S4](#/lernen/22-szenario-s4). Du lädst sie direkt von der S4-Seite aus.

Steht in der ersten Zeile eines Beispiels `-- db: streaming`, öffnet es sich automatisch in deiner FlixBox-Datenbank. Hast du sie noch nicht, bietet dir das SQL-Labor an, sie zu laden.

```sql
-- db: streaming
-- Probier's aus: Welche Serien gibt es bei FlixBox?
SELECT titel, erscheinungsjahr, bewertung FROM serien ORDER BY bewertung DESC;
```

## Import und Export (statt HeidiSQL/phpMyAdmin)

- **⤓ Export** lädt die ausgewählte Datenbank als `.sql`-Datei herunter (Struktur und Daten). Diese Datei gibst du z. B. im Szenario S4 ab.
- **⤒ Import** führt eine `.sql`-Datei aus, z. B. einen Export aus HeidiSQL. Steht darin `CREATE DATABASE xyz` oder `USE xyz` mit einem fremden Namen, benennt das SQL-Labor die Datenbank automatisch in **`<benutzername>_xyz`** um. Du musst in der Datei nichts von Hand ersetzen.

## Zurücksetzen

Hast du dich „verbaut“? Eine Beispiel-Datenbank lädst du unter *Beispiele* einfach neu. Mit **↺ Alles zurücksetzen** werden alle deine Datenbanken gelöscht, und du startest wieder mit einer leeren `<benutzername>_db`. Einzelne Datenbanken löschst du mit **Löschen**. Exportiere vorher, was du behalten willst – oder lege einen Sicherungspunkt 📸 an.

> **Gut zu wissen – das sieht deine Lehrkraft:** Deine Lehrkraft kann deine Datenbanken, deine Tabs und deinen kompletten **Verlauf** einsehen – so kann sie dir bei Fehlern gezielt helfen. Im Verlauf steht bei jeder Ausführung auch, **ob das SQL getippt oder eingefügt** (kopiert) wurde. Bei **Teamarbeit** ist sichtbar, **wer welchen Teil** eines gemeinsamen Tabs geschrieben hat.
>
> Eine Abfrage darf höchstens 10 Sekunden laufen; angezeigt werden maximal 1000 Ergebniszeilen.
