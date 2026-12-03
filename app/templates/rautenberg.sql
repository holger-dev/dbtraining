-- Praxis Dr. Rautenberg – Startdatenbank für Szenario S4 (aus dem Lernfeld 5)
-- Ursprünglich als HeidiSQL-Export für XAMPP (S4_rautenberg_start.sql).
-- Auf dem Lernserver wird sie direkt in deine Datenbank <name>_rautenberg geladen.

SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS `krankheit` (
  `KNr` varchar(50) NOT NULL,
  `Bezeichnung` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`KNr`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Eine Übersicht über mögliche Krankheiten. Vereinfacht ohne Symptome.';

INSERT INTO `krankheit` (`KNr`, `Bezeichnung`) VALUES
  ('A09.0', 'Gastroenteritis (Magen-Darm)'),
  ('B01.9', 'Windpocken'),
  ('B02.9', 'Gürtelrose'),
  ('B07', 'Dornwarze'),
  ('H10.9', 'Bindehautentzündung'),
  ('H65.0', 'Mittelohrentzündung'),
  ('I80.9', 'Phlebitis (Venenentzündung)'),
  ('J01.9', 'Nasennebenhöhlenentzündung'),
  ('J03.9', 'Mandelentzündung'),
  ('J20.9', 'Bronchitis'),
  ('J30.3', 'Heuschnupfen'),
  ('J38.5', 'Pseudokrupp'),
  ('L60.0', 'eingew. Zehnagel'),
  ('R11', 'Nausea (Übelkeit)');

CREATE TABLE IF NOT EXISTS `patienten` (
  `PNr` int(11) NOT NULL AUTO_INCREMENT,
  `Name` varchar(50) DEFAULT NULL,
  `Vorname` varchar(50) DEFAULT NULL,
  `Geschlecht` enum('männlich','weiblich','divers') DEFAULT NULL,
  `Geburtsdatum` date DEFAULT NULL,
  `Erstkontakt` date DEFAULT NULL,
  `Straße` varchar(100) DEFAULT NULL,
  `Hausnr` varchar(5) DEFAULT NULL,
  `PLZ` mediumint(5) DEFAULT NULL,
  `Wohnort` varchar(100) DEFAULT 'HH',
  `Telefon` bigint(15) DEFAULT NULL,
  `Versicherungsart` enum('kasse','privat') DEFAULT NULL,
  `AblaufKKarte` date DEFAULT NULL,
  PRIMARY KEY (`PNr`)
) ENGINE=InnoDB AUTO_INCREMENT=10000012 DEFAULT CHARSET=utf8mb4 COMMENT='In dieser Tabelle sind die Patienten mit ihren Daten angelegt.';

INSERT INTO `patienten` (`PNr`, `Name`, `Vorname`, `Geschlecht`, `Geburtsdatum`, `Erstkontakt`, `Straße`, `Hausnr`, `PLZ`, `Wohnort`, `Telefon`, `Versicherungsart`, `AblaufKKarte`) VALUES
  (10000001, 'Meyer', 'Peter', 'männlich', '1948-01-06', '2000-01-31', 'Kantstraße', '15', 22089, 'HH', 49405553521, 'kasse', '2025-03-31'),
  (10000002, 'Müller', 'Katrin', 'weiblich', '1960-08-07', '2010-01-20', 'Hallerplatz', '5', 20146, 'HH', 49405557841, 'kasse', '2026-07-12'),
  (10000003, 'Christ', 'Hanna', 'weiblich', '1970-06-01', '2010-01-31', 'Jungiusstraße', '37', 20355, 'HH', 49405557831, 'privat', NULL),
  (10000004, 'Schmitt', 'Karl', 'männlich', '1952-04-26', '2010-01-31', 'Johanneswall', '74', 20095, 'HH', 49405553213, 'kasse', '2022-05-03'),
  (10000005, 'Zaynab', 'Halabi', 'weiblich', '2000-01-31', '2011-10-10', 'Klingsberg', '50', 20095, 'HH', 49405553781, 'privat', NULL),
  (10000006, 'Bach', 'Camilla', 'weiblich', '1993-05-02', '2015-03-05', 'Marktstraße', '4', 20357, 'HH', 49405557616, 'kasse', '2026-07-01'),
  (10000007, 'Fanucci', 'Venerando', 'männlich', '1990-06-30', '2017-02-28', 'Turnerstraße', '28', 20357, 'HH', 49405552387, 'kasse', '2022-01-31'),
  (10000008, 'Hladka', 'Marcela', 'weiblich', '1976-03-17', '2018-12-06', 'Haynstraße', '17', 20249, 'HH', 49405552176, 'privat', NULL),
  (10000009, 'Maler', 'Frank', 'männlich', '1980-03-15', '2019-11-27', 'Rainweg', '20', 20249, 'HH', 49405551329, 'privat', NULL),
  (10000010, 'Blais', 'Fayme', 'weiblich', '1988-12-02', '2021-01-31', 'Ellenbogen', '3', 20144, 'HH', 49405557866, 'kasse', '2023-05-01'),
  (10000011, 'Maggot', 'Matilda', 'weiblich', '1979-09-13', '2021-01-31', 'Heidhorststieg', '33', 21031, 'HH', 49405558963, 'kasse', '2024-01-01');

CREATE TABLE IF NOT EXISTS `diagnose` (
  `DNr` int(11) NOT NULL AUTO_INCREMENT,
  `PNr` int(11) DEFAULT NULL,
  `KNr` varchar(50) DEFAULT NULL,
  `Feststellungsdatum` date DEFAULT NULL,
  PRIMARY KEY (`DNr`),
  KEY `FK_diagnose_krankheit` (`KNr`),
  KEY `FK_diagnose_patienten` (`PNr`),
  CONSTRAINT `FK_diagnose_krankheit` FOREIGN KEY (`KNr`) REFERENCES `krankheit` (`KNr`) ON UPDATE CASCADE,
  CONSTRAINT `FK_diagnose_patienten` FOREIGN KEY (`PNr`) REFERENCES `patienten` (`PNr`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Alle Diagnosen zu einem/einer PNr, inkl. LANr und Krankheit';

INSERT INTO `diagnose` (`DNr`, `PNr`, `KNr`, `Feststellungsdatum`) VALUES
  (2000010001, 10000001, 'J01.9', '2000-01-31'),
  (2010010001, 10000002, 'J03.9', '2010-01-20'),
  (2010010002, 10000003, 'J20.9', '2010-01-31'),
  (2010010003, 10000004, 'B07', '2010-01-31'),
  (2011100001, 10000005, 'B01.9', '2011-10-10'),
  (2015030001, 10000006, 'B07', '2015-03-05'),
  (2017020001, 10000007, 'H10.9', '2017-02-28'),
  (2018120001, 10000008, 'R11', '2018-12-06'),
  (2019110001, 10000009, 'L60.0', '2019-11-27'),
  (2021010001, 10000010, 'B07', '2021-01-31'),
  (2021010002, 10000011, 'J30.3', '2021-01-31');

SET FOREIGN_KEY_CHECKS = 1;
