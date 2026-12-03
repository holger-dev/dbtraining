-- Fortbildungsdatenbank (Übungsdatenbank der Infothek Datenbanken)
-- Tabellen: Funktionen, Personen, Themen, Kurse, Kursbesuche
-- Passend zu "Üben Sie Abfragen" und "Üben Sie spezielle Abfragen".
-- Kursort ist eine Raumangabe wie '2015.1.10' (Gebäude.Etage.Raum).

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS Kursbesuche, Kurse, Themen, Personen, Funktionen;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE Funktionen (
  FNr      INT PRIMARY KEY,
  Funktion VARCHAR(50) NOT NULL
);

CREATE TABLE Personen (
  PNr     INT AUTO_INCREMENT PRIMARY KEY,
  Name    VARCHAR(50) NOT NULL,
  Vorname VARCHAR(50),
  FNr     INT NULL,
  FOREIGN KEY (FNr) REFERENCES Funktionen(FNr)
);

CREATE TABLE Themen (
  TNr   INT PRIMARY KEY,
  Thema VARCHAR(80) NOT NULL
);

CREATE TABLE Kurse (
  KNr             INT PRIMARY KEY,
  Kursbezeichnung VARCHAR(80) NOT NULL,
  Kursort         VARCHAR(20),
  TNr             INT,
  FOREIGN KEY (TNr) REFERENCES Themen(TNr)
);

CREATE TABLE Kursbesuche (
  KBNr INT AUTO_INCREMENT PRIMARY KEY,
  PNr  INT NOT NULL,
  KNr  INT NOT NULL,
  FOREIGN KEY (PNr) REFERENCES Personen(PNr),
  FOREIGN KEY (KNr) REFERENCES Kurse(KNr)
);

INSERT INTO Funktionen (FNr, Funktion) VALUES
  (1, 'Sachbearbeitung'), (2, 'Teamleitung'), (3, 'Abteilungsleitung'), (4, 'Auszubildende/r');

INSERT INTO Personen (PNr, Name, Vorname, FNr) VALUES
  (1, 'Meier', 'Hans', 1),
  (2, 'Schmidt', 'Petra', 2),
  (3, 'Müller', 'Jonas', 1),
  (4, 'Meyer', 'Lena', 4),
  (5, 'Becker', 'Ali', 3),
  (6, 'Schmid', 'Olga', 1),
  (7, 'Neumann', 'Tim', 2),
  (8, 'Wagner', 'Sara', 4),
  (9, 'Müller', 'Eva', 3),
  (10, 'Zimmermann', 'Can', 1),
  (11, 'Hoffmann', 'Mia', 4),
  (12, 'Meier', 'Paul', 2);

INSERT INTO Themen (TNr, Thema) VALUES
  (1, 'Office-Anwendungen'), (2, 'Datenbanken'), (3, 'Netzwerke'), (4, 'Programmierung');

INSERT INTO Kurse (KNr, Kursbezeichnung, Kursort, TNr) VALUES
  (101, 'Tabellenkalkulation Grundlagen', '2015.1.10', 1),
  (102, 'Textverarbeitung Profi',         '2015.1.12', 1),
  (201, 'SQL Einstieg',                   '2015.1.10', 2),
  (202, 'Datenmodellierung mit ERM',      '2015.2.04', 2),
  (301, 'Netzwerkgrundlagen',             '2015.2.04', 3),
  (302, 'Subnetting kompakt',             '2015.1.10', 3),
  (401, 'Python für Einsteiger',          '2015.2.07', 4),
  (402, 'Web mit PHP',                    '2015.1.12', 4);

INSERT INTO Kursbesuche (PNr, KNr) VALUES
  (1, 101), (1, 201), (2, 202), (2, 301), (3, 101), (3, 401),
  (4, 201), (4, 302), (5, 202), (6, 102), (7, 401), (7, 402),
  (8, 201), (9, 301), (10, 402), (11, 101), (11, 202), (12, 302);
