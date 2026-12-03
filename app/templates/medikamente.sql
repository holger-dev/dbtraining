-- Medikamentenlieferungen (Aufgabe DB4.2 aus dem Lernfeld 5)
-- Tabellen: Aerzte, Lieferanten, Lieferungen, Lieferpositionen, Medikamente
-- Hinweis: Die Lieferungen werden immer ins aktuelle Jahr gelegt, damit die Aufgabe
-- "Lieferungen im aktuellen Jahr" funktioniert. Drei Lieferungen liegen im Vorjahr.

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS Lieferpositionen, Lieferungen, Medikamente, Lieferanten, Aerzte;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE Aerzte (
  ANr     INT PRIMARY KEY,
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

CREATE TABLE Medikamente (
  MNr          INT PRIMARY KEY,
  Bezeichnung  VARCHAR(80) NOT NULL,
  Preis        DECIMAL(8,2),
  Lagerbestand INT,
  Art          CHAR(1) NULL COMMENT 'A = apothekenpflichtig, R = rezeptpflichtig, F = frei verkäuflich'
);

CREATE TABLE Lieferungen (
  LiNr  INT PRIMARY KEY,
  Datum DATE NOT NULL,
  ANr   INT NOT NULL,
  LaNr  INT NOT NULL,
  FOREIGN KEY (ANr)  REFERENCES Aerzte(ANr),
  FOREIGN KEY (LaNr) REFERENCES Lieferanten(LaNr)
);

CREATE TABLE Lieferpositionen (
  LPNr  INT PRIMARY KEY,
  LiNr  INT NOT NULL,
  MNr   INT NOT NULL,
  Menge INT NOT NULL,
  FOREIGN KEY (LiNr) REFERENCES Lieferungen(LiNr),
  FOREIGN KEY (MNr)  REFERENCES Medikamente(MNr)
);

INSERT INTO Aerzte (ANr, Name, Vorname, EMail) VALUES
  (11, 'Rautenberg', 'Klaus', 'k.rautenberg@praxis-rautenberg.example'),
  (14, 'Yilmaz', 'Derya', 'd.yilmaz@praxis-rautenberg.example'),
  (17, 'Petersen', 'Jan', 'j.petersen@praxis-rautenberg.example'),
  (21, 'Nowak', 'Agnieszka', 'a.nowak@praxis-rautenberg.example');

INSERT INTO Lieferanten (LaNr, Name, Strasse, PLZ, Ort) VALUES
  (1, 'Pharma Nord GmbH',      'Hafenstraße 12',     'D-20457', 'Hamburg'),
  (2, 'MediLog AG',            'Am Klinikum 3',      'D-30625', 'Hannover'),
  (3, 'Weser Arznei KG',       'Schlachte 40',       'D-28195', 'Bremen'),
  (4, 'Fichtel Pharma',        'Opernstraße 8',      'D-95444', 'Bayreuth'),
  (5, 'Oberfranken Medizin',   'Maximilianstraße 2', 'D-95444', 'Bayreuth'),
  (6, 'Harz Apothekenbedarf',  'Bahnhofstraße 7',    'D-38640', 'Goslar'),
  (7, 'Rhein Pharma Logistik', 'Rheinufer 19',       'D-50668', 'Köln');

INSERT INTO Medikamente (MNr, Bezeichnung, Preis, Lagerbestand, Art) VALUES
  (101, 'KopfFrei',        4.95, 120, 'F'),
  (102, 'Hustenstopp',     6.50,  80, 'A'),
  (103, 'Nasenspray Plus', 3.80, 200, 'F'),
  (104, 'Antibiotikum X',  18.90, 35, 'R'),
  (105, 'Magenruhe',       5.25,  60, 'A'),
  (106, 'Schmerzex 400',   7.10, 150, 'A'),
  (107, 'Vitamin C Brause', 2.99, 300, NULL),
  (108, 'Wundsalbe',       4.20,  90, NULL),
  (109, 'Blutdruck forte', 22.40, 40, 'R'),
  (110, 'Allergo-Tabs',    8.75,  70, 'A');

INSERT INTO Lieferungen (LiNr, Datum, ANr, LaNr) VALUES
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

INSERT INTO Lieferpositionen (LPNr, LiNr, MNr, Menge) VALUES
  (1, 5001, 101, 50), (2, 5001, 102, 20),
  (3, 5002, 104, 10),
  (4, 5003, 101, 30), (5, 5003, 106, 40),
  (6, 5004, 103, 60), (7, 5004, 101, 25),
  (8, 5005, 109, 15),
  (9, 5006, 101, 40), (10, 5006, 105, 20), (11, 5006, 110, 30),
  (12, 5007, 107, 100),
  (13, 5008, 106, 50), (14, 5008, 108, 30),
  (15, 5009, 102, 25), (16, 5009, 101, 10),
  (17, 5010, 104, 12),
  (18, 5011, 110, 20), (19, 5011, 103, 40),
  (20, 5012, 109, 8);
