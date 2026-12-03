-- VoltGo GmbH – Ersatzteillager (Aufgabe DB4 aus dem Lernfeld 5)
-- Tabellen: Mechaniker, Lieferanten, Lieferungen, Lieferpositionen, Ersatzteile
-- Die Lieferungen liegen immer im aktuellen Jahr, damit die Aufgabe
-- "Lieferungen im aktuellen Jahr" funktioniert. Drei Lieferungen liegen im Vorjahr.
-- Alle Personen und Firmen sind erfunden.

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS Lieferpositionen, Lieferungen, Ersatzteile, Lieferanten, Mechaniker;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE Mechaniker (
  MeNr    INT PRIMARY KEY,
  Name    VARCHAR(50) NOT NULL,
  Vorname VARCHAR(50),
  EMail   VARCHAR(100)
);

CREATE TABLE Lieferanten (
  LaNr    INT PRIMARY KEY,
  Name    VARCHAR(80) NOT NULL,
  Strasse VARCHAR(80),
  PLZ     VARCHAR(10),
  Ort     VARCHAR(50)
);

CREATE TABLE Ersatzteile (
  ETNr         INT PRIMARY KEY,
  Bezeichnung  VARCHAR(80) NOT NULL,
  Preis        DECIMAL(8,2),
  Lagerbestand INT,
  Art          CHAR(1) NULL COMMENT 'A = Akku und Elektrik, S = Sicherheitsteil, V = Verschleißteil'
);

CREATE TABLE Lieferungen (
  LiNr  INT PRIMARY KEY,
  Datum DATE NOT NULL,
  MeNr  INT NOT NULL,
  LaNr  INT NOT NULL,
  FOREIGN KEY (MeNr) REFERENCES Mechaniker(MeNr),
  FOREIGN KEY (LaNr) REFERENCES Lieferanten(LaNr)
);

CREATE TABLE Lieferpositionen (
  LPNr  INT PRIMARY KEY,
  LiNr  INT NOT NULL,
  ETNr  INT NOT NULL,
  Menge INT NOT NULL,
  FOREIGN KEY (LiNr) REFERENCES Lieferungen(LiNr),
  FOREIGN KEY (ETNr) REFERENCES Ersatzteile(ETNr)
);

INSERT INTO Mechaniker (MeNr, Name, Vorname, EMail) VALUES
  (11, 'Brandt', 'Kerstin', 'k.brandt@voltgo.example'),
  (14, 'Demir', 'Murat', 'm.demir@voltgo.example'),
  (17, 'Sörensen', 'Jannik', 'j.soerensen@voltgo.example'),
  (21, 'Wiśniewska', 'Ola', 'o.wisniewska@voltgo.example');

INSERT INTO Lieferanten (LaNr, Name, Strasse, PLZ, Ort) VALUES
  (1, 'E-Parts Nord GmbH',        'Hafenstraße 12',     'D-20457', 'Hamburg'),
  (2, 'Roller-Teile Schulz',      'Am Kiel-Kanal 3',    'D-24103', 'Kiel'),
  (3, 'Weser Mobility KG',        'Schlachte 40',       'D-28195', 'Bremen'),
  (4, 'Fichtel Akkutechnik',      'Opernstraße 8',      'D-95444', 'Bayreuth'),
  (5, 'Oberfranken E-Motion',     'Maximilianstraße 2', 'D-95444', 'Bayreuth'),
  (6, 'Harz Zweiradbedarf',       'Bahnhofstraße 7',    'D-38640', 'Goslar'),
  (7, 'Rhein Scooter Logistik',   'Rheinufer 19',       'D-50668', 'Köln');

INSERT INTO Ersatzteile (ETNr, Bezeichnung, Preis, Lagerbestand, Art) VALUES
  (101, 'Bremsbelag-Set',      12.90, 120, 'S'),
  (102, 'Akku 36 V',          289.00,  15, 'A'),
  (103, 'Reifen 10 Zoll',      24.50,  80, 'V'),
  (104, 'Bremsscheibe',        19.80,  40, 'S'),
  (105, 'Display-Einheit',     64.00,  12, 'A'),
  (106, 'Ladebuchse',           9.40,  60, 'A'),
  (107, 'Ständer',              8.75,  50, NULL),
  (108, 'Klingel',              3.20, 150, NULL),
  (109, 'Rücklicht LED',        7.40,  70, 'A'),
  (110, 'Schlauch 10 Zoll',     6.90, 140, 'V');

INSERT INTO Lieferungen (LiNr, Datum, MeNr, LaNr) VALUES
  (5001, MAKEDATE(YEAR(CURDATE()) - 1, 300), 11, 1),
  (5002, MAKEDATE(YEAR(CURDATE()) - 1, 320), 17, 2),
  (5003, MAKEDATE(YEAR(CURDATE()) - 1, 350), 14, 4),
  (5004, MAKEDATE(YEAR(CURDATE()), 3),  11, 1),
  (5005, MAKEDATE(YEAR(CURDATE()), 5),  17, 2),
  (5006, MAKEDATE(YEAR(CURDATE()), 9),  17, 1),
  (5007, MAKEDATE(YEAR(CURDATE()), 12), 14, 3),
  (5008, MAKEDATE(YEAR(CURDATE()), 15), 21, 4),
  (5009, MAKEDATE(YEAR(CURDATE()), 20), 17, 6),
  (5010, MAKEDATE(YEAR(CURDATE()), 24), 11, 2),
  (5011, MAKEDATE(YEAR(CURDATE()), 30), 21, 1),
  (5012, MAKEDATE(YEAR(CURDATE()), 33), 17, 7);

INSERT INTO Lieferpositionen (LPNr, LiNr, ETNr, Menge) VALUES
  (1, 5001, 101, 50), (2, 5001, 103, 20),
  (3, 5002, 102, 10),
  (4, 5003, 101, 30), (5, 5003, 106, 40),
  (6, 5004, 110, 60), (7, 5004, 101, 25),
  (8, 5005, 105, 15),
  (9, 5006, 101, 40), (10, 5006, 104, 20), (11, 5006, 109, 30),
  (12, 5007, 108, 100),
  (13, 5008, 102, 5), (14, 5008, 107, 30),
  (15, 5009, 103, 25), (16, 5009, 101, 10),
  (17, 5010, 102, 12),
  (18, 5011, 109, 20), (19, 5011, 110, 40),
  (20, 5012, 105, 8);
