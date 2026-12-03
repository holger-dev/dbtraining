-- VoltGo GmbH – Startdatenbank für Szenario S4 (Lernfeld 5)
-- Die Datenbank hat ein Werkstudent gebaut. Sie hat ABSICHTLICH Fehler (siehe Szenario S3).
-- Alle Personen und Daten sind erfunden.

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS schadensmeldung, scooter, kunden;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE kunden (
  Nachname     VARCHAR(50) NOT NULL,
  Vorname      VARCHAR(50) NOT NULL,
  Adresse      VARCHAR(150) DEFAULT NULL COMMENT 'Straße, PLZ und Ort in einem Feld',
  Telefon      BIGINT DEFAULT NULL,
  Zahlungsart  VARCHAR(20) DEFAULT NULL COMMENT 'wird jedes Mal ausgeschrieben',
  Geburtsdatum DATE DEFAULT NULL,
  KundeSeit    DATE DEFAULT NULL,
  PRIMARY KEY (Nachname, Vorname)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Kundinnen und Kunden der VoltGo GmbH';

CREATE TABLE scooter (
  ScooterNr VARCHAR(7) NOT NULL,
  Modell    VARCHAR(30) DEFAULT NULL,
  Hub       VARCHAR(50) DEFAULT NULL COMMENT 'Name des Lade-Hubs, frei eingetippt',
  PRIMARY KEY (ScooterNr)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='E-Scooter mit Standort';

CREATE TABLE schadensmeldung (
  MNr        INT NOT NULL AUTO_INCREMENT,
  Nachname   VARCHAR(50) DEFAULT NULL,
  Vorname    VARCHAR(50) DEFAULT NULL,
  ScooterNr  VARCHAR(7) DEFAULT NULL,
  Schaden    VARCHAR(60) DEFAULT NULL,
  Massnahme  VARCHAR(60) DEFAULT NULL,
  Meldedatum DATE DEFAULT NULL,
  PRIMARY KEY (MNr)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Schadensmeldungen aus der App';

INSERT INTO kunden (Nachname, Vorname, Adresse, Telefon, Zahlungsart, Geburtsdatum, KundeSeit) VALUES
  ('Schmidt', 'Lena', 'Osterstraße 121, 20357 Hamburg', 49405559004, 'Kreditkarte', '1963-10-10', '2023-09-06'),
  ('Schmidt2', 'Lena', 'Mühlenkamp 64, 22307 Hamburg', 49405553942, 'PayPal', '2005-10-06', '2025-05-16'),
  ('Yilmaz', 'Deniz', 'Lange Reihe 38, 20259 Hamburg', 49405553196, 'PayPal', '1999-07-08', '2023-12-17'),
  ('Petersen', 'Jan', 'Marktstraße 6, 22765 Hamburg', 49405557221, 'Lastschrift', '1983-10-21', '2025-01-14'),
  ('Nowak', 'Agnieszka', 'Gärtnerstraße 76, 20146 Hamburg', 49405554426, 'Kreditkarte', '1965-09-22', '2025-06-11'),
  ('Becker', 'Tim', 'Hoheluftchaussee 76, 20249 Hamburg', 49405556019, 'PayPal', '1960-07-13', '2024-01-20'),
  ('Hoffmann', 'Mia', 'Bahrenfelder Straße 4, 22299 Hamburg', 49405554043, 'Kreditkate', '1961-11-20', '2024-08-30'),
  ('Krüger', 'Paul', 'Fuhlsbüttler Straße 82, 21073 Hamburg', 49405555256, 'Lastschrift', '1984-01-15', '2025-11-03'),
  ('Wagner', 'Emma', 'Grindelallee 113, 20357 Hamburg', 49405551678, 'Kreditkarte', '1972-06-05', '2024-12-30'),
  ('Öztürk', 'Elif', 'Lüneburger Straße 18, 20259 Hamburg', 49405551660, 'PayPal', '1963-09-14', '2025-07-13'),
  ('Lange', 'Finn', 'Sachsentor 87, 22765 Hamburg', 49405555440, 'paypal', '1996-04-14', '2023-12-08'),
  ('Brandt', 'Sophie', 'Eppendorfer Weg 6, 20146 Hamburg', 49405552170, 'Lastschrift', '1964-12-16', '2025-09-20'),
  ('Hansen', 'Ole', 'Schulterblatt 85, 21029 Hamburg', 49405555665, 'Kreditkarte', '1969-05-11', '2024-05-06'),
  ('Meier', 'Lara', 'Bramfelder Straße 80, 20249 Hamburg', 49405552811, 'PayPal', '1968-08-05', '2025-04-27'),
  ('Schulz', 'Noah', 'Max-Brauer-Allee 72, 22307 Hamburg', 49405551526, 'Kreditkarte', '1970-03-27', '2025-08-22'),
  ('Kowalski', 'Marta', 'Hallerstraße 5, 20357 Hamburg', 49405553623, 'Lastschrift', '1974-06-25', '2024-01-23'),
  ('Jansen', 'Henrik', 'Wandsbeker Chaussee 80, 20144 Hamburg', 49405555105, 'PayPal', '1966-09-01', '2025-04-23'),
  ('Fischer', 'Clara', 'Holstenstraße 81, 21073 Hamburg', 49405557196, 'Kreditkarte', '1965-12-07', '2024-05-24'),
  ('Wolff', 'Jonas', 'Bebelallee 13, 22299 Hamburg', 49405553363, 'Lastschrift', '1969-08-06', '2023-11-08'),
  ('Ahmadi', 'Sara', 'Harburger Ring 74, 20259 Hamburg', 49405551761, 'Kreditkarte', '1999-11-15', '2024-02-26'),
  ('Vogel', 'Luca', 'Osterstraße 36, 20146 Hamburg', 49405557651, 'PayPal', '1964-09-24', '2024-07-16'),
  ('Lindqvist', 'Ida', 'Mühlenkamp 114, 22765 Hamburg', 49405558200, 'Kreditkarte', '1979-07-06', '2024-06-24'),
  ('Martens', 'Felix', 'Lange Reihe 19, 20249 Hamburg', 49405555283, 'Lastschrift', '1975-07-01', '2024-02-21'),
  ('Weber', 'Hannah', 'Marktstraße 18, 21029 Hamburg', 49405558969, 'PayPal', '2004-04-07', '2025-02-20'),
  ('Bach', 'Camilla', 'Gärtnerstraße 83, 20357 Hamburg', 49405554559, 'Kreditkarte', '2001-06-17', '2024-04-29'),
  ('Dittmer', 'Lukas', 'Hoheluftchaussee 123, 22307 Hamburg', 49405557275, 'Kredit-Karte', '1964-10-20', '2024-04-13'),
  ('Celik', 'Can', 'Bahrenfelder Straße 138, 20259 Hamburg', 49405555941, 'PayPal', '1995-08-09', '2024-03-19'),
  ('Graf', 'Maja', 'Fuhlsbüttler Straße 67, 21073 Hamburg', 49405554077, 'Lastschrift', '1966-05-16', '2025-01-08'),
  ('Ivanova', 'Nina', 'Grindelallee 19, 20144 Hamburg', 49405556011, 'Kreditkarte', '1981-08-22', '2025-02-17'),
  ('Kaiser', 'Ben', 'Lüneburger Straße 34, 20357 Hamburg', 49405558818, 'PayPal', '1998-12-20', '2025-10-07');

INSERT INTO scooter (ScooterNr, Modell, Hub) VALUES
  ('SC-0104', 'Voltis 1', 'Altona Bahnhof'),
  ('SC-0117', 'Voltis 2', 'Altona Bahnhof'),
  ('SC-0128', 'Voltis 3', 'Altona Bahnhof'),
  ('SC-0131', 'Voltis 1', 'Altona Bahnhof'),
  ('SC-0142', 'Voltis 2', 'Altona Bahnhof'),
  ('SC-0156', 'Voltis 3', 'Altona Bahnhof'),
  ('SC-0163', 'Voltis 1', 'Altona Bahnhof'),
  ('SC-0177', 'Voltis 2', 'Altona Bahnhof'),
  ('SC-0181', 'Voltis 3', 'Altona Bahnhof'),
  ('SC-0195', 'Voltis 1', 'Altona Bahnhof'),
  ('SC-0208', 'Voltis 2', 'Altona Bhf'),
  ('SC-0214', 'Voltis 3', 'Altona-Bahnhof'),
  ('SC-0226', 'Voltis 1', 'Eppendorf'),
  ('SC-0239', 'Voltis 2', 'Rotherbaum'),
  ('SC-0247', 'Voltis 3', 'Harburg'),
  ('SC-0252', 'Voltis 1', 'Bergedorf'),
  ('SC-0268', 'Voltis 2', 'Barmbek Nord'),
  ('SC-0273', 'Voltis 3', 'Sternschanze'),
  ('SC-0285', 'Voltis 1', 'Eimsbüttel'),
  ('SC-0291', 'Voltis 2', 'Winterhude'),
  ('SC-0304', 'Voltis 3', 'Eppendorf'),
  ('SC-0318', 'Voltis 1', 'Rotherbaum'),
  ('SC-0322', 'Voltis 2', 'Harburg'),
  ('SC-0337', 'Voltis 3', 'Bergedorf');

INSERT INTO schadensmeldung (MNr, Nachname, Vorname, ScooterNr, Schaden, Massnahme, Meldedatum) VALUES
  (1, 'Krüger', 'Paul', 'SC-0117', 'Ständer locker', 'Ständer festgezogen', '2024-04-15'),
  (2, 'Lindqvist', 'Ida', 'SC-0163', 'Reifen platt', 'Schlauch gewechselt', '2024-05-09'),
  (3, 'Lindqvist', 'Ida', 'SC-0117', 'Ständer locker', 'Ständer festgezogen', '2024-05-15'),
  (4, 'Ivanova', 'Nina', 'SC-0318', 'Bremse ohne Wirkung', 'Bremsbeläge getauscht', '2024-06-23'),
  (5, 'Celik', 'Can', 'SC-0208', 'Bremse ohne Wirkung', 'Bremsbeläge getauscht', '2024-06-27'),
  (6, 'Nowak', 'Agnieszka', 'SC-0214', 'Bremse ohne Wirkung', 'Bremsbeläge getauscht', '2024-07-14'),
  (7, 'Lange', 'Finn', 'SC-0273', 'Bremse ohne Wirkung', 'Bremsbeläge getauscht', '2024-08-13'),
  (8, 'Vogel', 'Luca', 'SC-0208', 'Ständer locker', 'Ständer festgezogen', '2024-08-15'),
  (9, 'Schulz', 'Noah', 'SC-0208', 'Akku lädt nicht', 'Akku getauscht', '2024-09-25'),
  (10, 'Wagner', 'Emma', 'SC-0268', 'Bremse ohne Wirkung', 'Bremsbeläge getauscht', '2024-10-09'),
  (11, 'Ivanova', 'Nina', 'SC-0117', 'Bremse ohne Wirkung', 'Bremsbeläge getauscht', '2024-10-26'),
  (12, 'Dittmer', 'Lukas', 'SC-0304', 'Bremse ohne Wirkung', 'Bremsbeläge getauscht', '2024-12-07'),
  (13, 'Jansen', 'Henrik', 'SC-0226', 'Display defekt', 'Display getauscht', '2025-01-28'),
  (14, 'Jansen', 'Henrik', 'SC-0214', 'Display defekt', 'Display getauscht', '2025-02-07'),
  (15, 'Öztürk', 'Elif', 'SC-0104', 'Bremse ohne Wirkung', 'Bremsbeläge getauscht', '2025-03-15'),
  (16, 'Hansen', 'Ole', 'SC-0104', 'Licht defekt', 'Lampe getauscht', '2025-03-25'),
  (17, 'Petersen', 'Jan', 'SC-0247', 'Ständer locker', 'Ständer festgezogen', '2025-04-04'),
  (18, 'Brandt', 'Sophie', 'SC-0163', 'Display defekt', 'Display getauscht', '2025-06-07'),
  (19, 'Kaiser', 'Ben', 'SC-0337', 'Reifen platt', 'Schlauch gewechselt', '2025-06-23'),
  (20, 'Martens', 'Felix', 'SC-0195', 'Bremse ohne Wirkung', 'Bremsbeläge getauscht', '2025-07-26'),
  (21, 'Lange', 'Finn', 'SC-0131', 'Ständer locker', 'Ständer festgezogen', '2025-08-23'),
  (22, 'Kowalski', 'Marta', 'SC-0247', 'Akku lädt nicht', 'Akku getauscht', '2025-09-29'),
  (23, 'Ivanova', 'Nina', 'SC-0285', 'Display defekt', 'Display getauscht', '2025-10-15'),
  (24, 'Schmidt', 'Lena', 'SC-0268', 'Bremse ohne Wirkung', 'Bremsbeläge getauscht', '2025-11-01'),
  (25, 'Öztürk', 'Elif', 'SC-0214', 'Ständer locker', 'Ständer festgezogen', '2025-11-10'),
  (26, 'Kowalski', 'Marta', 'SC-0163', 'Bremse ohne Wirkung', 'Bremsbeläge getauscht', '2025-12-08'),
  (27, 'Meier', 'Lara', 'SC-0226', 'Ständer locker', 'Ständer festgezogen', '2025-12-11'),
  (28, 'Fischer', 'Clara', 'SC-0104', 'Licht defekt', 'Lampe getauscht', '2025-12-20'),
  (29, 'Martens', 'Felix', 'SC-0177', 'Akku lädt nicht', 'Akku getauscht', '2026-01-11'),
  (30, 'Schmidt', 'Lena', 'SC-0239', 'Bremse ohne Wirkung', 'Bremsbeläge getauscht', '2026-01-16'),
  (31, 'Yilmaz', 'Deniz', 'SC-0226', 'Reifen platt', 'Schlauch gewechselt', '2026-02-08'),
  (32, 'Becker', 'Tim', 'SC-0273', 'Akku lädt nicht', 'Akku getauscht', '2026-04-19'),
  (33, 'Wagner', 'Emma', 'SC-0291', 'Akku lädt nicht', 'Akku getauscht', '2026-04-20'),
  (34, 'Kaiser', 'Ben', 'SC-0247', 'Display defekt', 'Display getauscht', '2026-05-12'),
  (35, 'Krüger', 'Paul', 'SC-0128', 'Licht defekt', 'Lampe getauscht', '2026-05-17'),
  (36, 'Nowak', 'Agnieszka', 'SC-0337', 'Akku lädt nicht', 'Akku getauscht', '2026-06-05'),
  (37, 'Ivanova', 'Nina', 'SC-0318', 'Display defekt', 'Display getauscht', '2026-06-29'),
  (38, 'Lange', 'Finn', 'SC-0318', 'Akku lädt nicht', 'Akku getauscht', '2026-07-01'),
  (39, 'Brandt', 'Sophie', 'SC-0318', 'Akku lädt nicht', 'Akku getauscht', '2026-07-24'),
  (40, 'Martens', 'Felix', 'SC-0156', 'Display defekt', 'Display getauscht', '2026-07-31');
