---
title: Gemeinsam arbeiten
kapitel: Start
kurz: Datenbank im Team teilen, gemeinsamer Tab mit Live-Cursorn, Versionen und Sicherungspunkte.
---
# Gemeinsam arbeiten

Datenbanken entwickelt man selten allein. Im SQL-Labor könnt ihr zu zweit oder in einer Gruppe an **derselben Datenbank** arbeiten – z. B. im Szenario S4 oder bei einem eigenen Projekt.

## 1 Datenbank teilen

1. Wähle links die Datenbank aus, die ihr gemeinsam nutzen wollt (sie muss **dir** gehören, also mit `<benutzername>_` beginnen).
2. Klicke oben auf **:ic-team: Team** und lade deine Mitschüler:innen ein (höchstens 8 pro Datenbank).
3. Sie bekommen eine **Einladung** und müssen sie annehmen. Danach erscheint die Datenbank bei ihnen in der Liste – mit deinem Namen als Besitzer:in.

Alle im Team dürfen dann Tabellen anlegen, Daten ändern und abfragen. Ändert jemand etwas, aktualisiert sich die Tabellenliste bei allen anderen. Du kannst Mitglieder jederzeit wieder entfernen, und jedes Mitglied kann das Team verlassen.

## 2 Gemeinsamer Tab mit Live-Cursorn

Beim Einladen kann ein **gemeinsamer Tab** für die Datenbank angelegt werden. Alles, was darin geschrieben wird, sehen alle im Team **sofort** – wie bei einem gemeinsamen Online-Dokument:

- Jede Person hat einen **farbigen Cursor mit Namen**, du siehst also, wo die anderen gerade tippen.
- Ihr könnt gleichzeitig an verschiedenen Stellen schreiben, ohne euch zu überschreiben.
- Ausführen kann jede:r für sich – das Ergebnis erscheint bei der Person, die ausgeführt hat.

> **Tipp:** Teilt die Arbeit auf, z. B. eine Person schreibt die `CREATE TABLE`-Anweisungen, die andere die `INSERT`s. Mit Kommentaren (`-- Lena: Tabelle kunden fertig`) behaltet ihr den Überblick.

## 3 Versionen – frühere Stände eines Tabs

Das SQL-Labor speichert den Inhalt deiner Tabs automatisch in **Versionen**. Über **:ic-versions: Versionen** siehst du frühere Stände, wer daran geschrieben hat, und kannst einen alten Stand **wiederherstellen**. Vorher wird der aktuelle Stand noch einmal gesichert – es geht also nichts verloren. Du kannst auch selbst eine Version mit Namen speichern, z. B. „vor Aufgabe 3“.

## 4 Sicherungspunkte – die ganze Datenbank sichern

Versionen sichern nur den **Text** im Editor. Ein **Sicherungspunkt** (:ic-snap:) sichert dagegen die **komplette Datenbank** mit allen Tabellen und Daten.

- Lege vor riskanten Schritten einen Sicherungspunkt an – z. B. vor einem `DELETE`, `UPDATE` oder `DROP TABLE`.
- Ist etwas schiefgegangen, stellst du den Sicherungspunkt wieder her. Der Stand davor wird automatisch noch einmal gesichert.
- Pro Datenbank werden die letzten 20 Sicherungspunkte aufbewahrt; im Team sehen alle dieselben Sicherungspunkte.

```sql
-- db: shop
-- Probier's aus: Lege zuerst einen Sicherungspunkt an, dann führe das hier aus …
DELETE FROM bewertungen WHERE sterne <= 2;
SELECT * FROM bewertungen;
-- … und stelle danach den Sicherungspunkt wieder her. Die Bewertungen sind wieder da.
```

## Fair im Team

> **Transparenz:** Bei gemeinsamen Tabs speichert das SQL-Labor zu jedem Zeichen, **wer es geschrieben hat**. Deine Lehrkraft sieht deshalb, welchen Anteil jede Person an einem gemeinsamen Tab hat, und im Verlauf, ob SQL **getippt oder eingefügt** wurde. Teamarbeit heißt: alle schreiben mit und alle verstehen, was in der Datenbank passiert.
