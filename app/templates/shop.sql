-- ByteBay – ein Online-Shop für Technik und Sneaker
-- Tabellen: kategorien, produkte, kunden, bestellungen, bestellpositionen, bewertungen
-- Ideal für: Umsätze berechnen (SUM, Preis * Menge), GROUP BY / HAVING, LEFT JOIN (Produkte ohne Bestellung), Unterabfragen

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS bewertungen, bestellpositionen, bestellungen, kunden, produkte, kategorien;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE kategorien (
  kategorie_id INT PRIMARY KEY,
  name         VARCHAR(40) NOT NULL UNIQUE
);

CREATE TABLE produkte (
  produkt_id   INT AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(80) NOT NULL,
  marke        VARCHAR(40),
  kategorie_id INT NOT NULL,
  preis        DECIMAL(8,2) NOT NULL,
  lagerbestand INT NOT NULL DEFAULT 0,
  FOREIGN KEY (kategorie_id) REFERENCES kategorien(kategorie_id)
);

CREATE TABLE kunden (
  kunden_id  INT AUTO_INCREMENT PRIMARY KEY,
  vorname    VARCHAR(40) NOT NULL,
  nachname   VARCHAR(40) NOT NULL,
  email      VARCHAR(100) NOT NULL UNIQUE,
  plz        CHAR(5),
  ort        VARCHAR(50),
  newsletter BOOLEAN NOT NULL DEFAULT FALSE,
  seit       DATE NOT NULL
);

CREATE TABLE bestellungen (
  bestell_id  INT AUTO_INCREMENT PRIMARY KEY,
  kunden_id   INT NOT NULL,
  bestelldatum DATE NOT NULL,
  status      ENUM('offen','bezahlt','versendet','storniert') NOT NULL DEFAULT 'offen',
  zahlungsart ENUM('PayPal','Kreditkarte','Rechnung','Klarna') NOT NULL,
  FOREIGN KEY (kunden_id) REFERENCES kunden(kunden_id)
);

CREATE TABLE bestellpositionen (
  position_id INT AUTO_INCREMENT PRIMARY KEY,
  bestell_id  INT NOT NULL,
  produkt_id  INT NOT NULL,
  menge       INT NOT NULL CHECK (menge > 0),
  einzelpreis DECIMAL(8,2) NOT NULL COMMENT 'Preis zum Zeitpunkt der Bestellung',
  FOREIGN KEY (bestell_id) REFERENCES bestellungen(bestell_id),
  FOREIGN KEY (produkt_id) REFERENCES produkte(produkt_id)
);

CREATE TABLE bewertungen (
  bewertung_id INT AUTO_INCREMENT PRIMARY KEY,
  produkt_id   INT NOT NULL,
  kunden_id    INT NOT NULL,
  sterne       TINYINT NOT NULL CHECK (sterne BETWEEN 1 AND 5),
  kommentar    VARCHAR(255),
  datum        DATE NOT NULL,
  FOREIGN KEY (produkt_id) REFERENCES produkte(produkt_id),
  FOREIGN KEY (kunden_id) REFERENCES kunden(kunden_id)
);

INSERT INTO kategorien VALUES
  (1, 'Smartphones'), (2, 'Audio'), (3, 'Gaming'), (4, 'Sneaker'), (5, 'Zubehör'), (6, 'Laptops');

INSERT INTO produkte (name, marke, kategorie_id, preis, lagerbestand) VALUES
  ('Galaxy Nova 5', 'Samsara', 1, 699.00, 25),
  ('iFruit 16', 'Fruit', 1, 999.00, 12),
  ('Pixelino 9a', 'Gugel', 1, 449.00, 30),
  ('NoiseAway Pro', 'Sonix', 2, 279.00, 40),
  ('BassBuds 3', 'Beatz', 2, 129.00, 75),
  ('Station 6', 'Sonix', 3, 549.00, 8),
  ('ProController X', 'Microsofa', 3, 69.99, 60),
  ('Gaming-Headset Storm', 'HyperZ', 3, 89.90, 0),
  ('Air Flow 90', 'Naik', 4, 149.95, 18),
  ('Runner Boost 22', 'Adibas', 4, 179.95, 9),
  ('Classic Court', 'Puna', 4, 89.95, 22),
  ('USB-C Ladegerät 65W', 'Ankr', 5, 39.99, 120),
  ('Displayschutz 2er', 'Ankr', 5, 12.99, 300),
  ('UltraBook 14', 'Lenova', 6, 1149.00, 7),
  ('Studentenbook 15', 'Acerr', 6, 599.00, 14);

INSERT INTO kunden (vorname, nachname, email, plz, ort, newsletter, seit) VALUES
  ('Leonie', 'Hansen', 'leonie.hansen@example.org', '20095', 'Hamburg', TRUE, '2023-03-14'),
  ('Yusuf', 'Demir', 'yusuf.d@example.org', '22041', 'Hamburg', FALSE, '2024-01-20'),
  ('Mia', 'Schröder', 'mia.s@example.org', '10115', 'Berlin', TRUE, '2022-09-01'),
  ('Finn', 'Wolf', 'finn.wolf@example.org', '80331', 'München', FALSE, '2025-02-10'),
  ('Aylin', 'Kaya', 'aylin.k@example.org', '21029', 'Hamburg', TRUE, '2024-05-05'),
  ('Jonas', 'Becker', 'jonas.b@example.org', '50667', 'Köln', FALSE, '2023-11-11'),
  ('Sofia', 'Rossi', 'sofia.r@example.org', '01067', 'Dresden', TRUE, '2025-06-30'),
  ('Noah', 'Weber', 'noah.w@example.org', '20357', 'Hamburg', FALSE, '2025-09-12');

INSERT INTO bestellungen (kunden_id, bestelldatum, status, zahlungsart) VALUES
  (1, CURDATE() - INTERVAL 60 DAY, 'versendet', 'PayPal'),
  (2, CURDATE() - INTERVAL 45 DAY, 'versendet', 'Klarna'),
  (1, CURDATE() - INTERVAL 30 DAY, 'versendet', 'PayPal'),
  (3, CURDATE() - INTERVAL 28 DAY, 'storniert', 'Kreditkarte'),
  (4, CURDATE() - INTERVAL 20 DAY, 'versendet', 'Rechnung'),
  (5, CURDATE() - INTERVAL 12 DAY, 'bezahlt', 'PayPal'),
  (6, CURDATE() - INTERVAL 9 DAY, 'versendet', 'Kreditkarte'),
  (3, CURDATE() - INTERVAL 5 DAY, 'bezahlt', 'Klarna'),
  (2, CURDATE() - INTERVAL 2 DAY, 'offen', 'Rechnung'),
  (7, CURDATE() - INTERVAL 1 DAY, 'offen', 'PayPal');

INSERT INTO bestellpositionen (bestell_id, produkt_id, menge, einzelpreis) VALUES
  (1, 1, 1, 699.00), (1, 13, 2, 12.99),
  (2, 4, 1, 279.00), (2, 12, 1, 39.99),
  (3, 9, 1, 149.95),
  (4, 2, 1, 999.00),
  (5, 6, 1, 549.00), (5, 7, 2, 69.99),
  (6, 5, 2, 129.00), (6, 11, 1, 89.95),
  (7, 14, 1, 1149.00), (7, 12, 1, 39.99),
  (8, 10, 1, 179.95), (8, 13, 1, 12.99),
  (9, 3, 1, 449.00),
  (10, 7, 1, 69.99), (10, 5, 1, 119.00);

INSERT INTO bewertungen (produkt_id, kunden_id, sterne, kommentar, datum) VALUES
  (1, 1, 5, 'Top Akku, super Kamera!', CURDATE() - INTERVAL 50 DAY),
  (13, 1, 3, 'Okay, aber Blasen beim Anbringen.', CURDATE() - INTERVAL 50 DAY),
  (4, 2, 4, 'Noise Cancelling stark, etwas schwer.', CURDATE() - INTERVAL 40 DAY),
  (9, 1, 5, NULL, CURDATE() - INTERVAL 25 DAY),
  (6, 4, 5, 'Endlich! Lieferung war schnell.', CURDATE() - INTERVAL 15 DAY),
  (7, 4, 2, 'Stick-Drift nach 2 Wochen.', CURDATE() - INTERVAL 10 DAY),
  (14, 6, 4, 'Leicht und schnell.', CURDATE() - INTERVAL 5 DAY),
  (5, 5, 4, 'Guter Sound für den Preis.', CURDATE() - INTERVAL 6 DAY);
