-- FlixBox – ein Streamingdienst
-- Tabellen: abos, nutzer, genres, serien, serien_genres (m:n), episoden, wiedergaben
-- Ideal für: SELECT, WHERE, JOIN über mehrere Tabellen, GROUP BY, m:n-Beziehungen, Datumsfunktionen

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS wiedergaben, episoden, serien_genres, serien, genres, nutzer, abos;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE abos (
  abo_id      INT PRIMARY KEY,
  bezeichnung VARCHAR(30) NOT NULL,
  preis_monat DECIMAL(5,2) NOT NULL,
  max_geraete INT NOT NULL,
  qualitaet   ENUM('HD','Full HD','4K') NOT NULL,
  werbung     BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE nutzer (
  nutzer_id    INT AUTO_INCREMENT PRIMARY KEY,
  benutzername VARCHAR(30) NOT NULL UNIQUE,
  email        VARCHAR(100) NOT NULL UNIQUE,
  geburtsjahr  INT,
  land         CHAR(2) NOT NULL DEFAULT 'DE',
  abo_id       INT NOT NULL,
  registriert  DATE NOT NULL,
  FOREIGN KEY (abo_id) REFERENCES abos(abo_id)
);

CREATE TABLE genres (
  genre_id INT PRIMARY KEY,
  name     VARCHAR(30) NOT NULL UNIQUE
);

CREATE TABLE serien (
  serie_id      INT AUTO_INCREMENT PRIMARY KEY,
  titel         VARCHAR(80) NOT NULL,
  erscheinungsjahr INT,
  altersfreigabe INT NOT NULL,
  produktionsland CHAR(2),
  bewertung     DECIMAL(3,1) COMMENT 'Durchschnitt 1.0 bis 10.0'
);

CREATE TABLE serien_genres (
  serie_id INT NOT NULL,
  genre_id INT NOT NULL,
  PRIMARY KEY (serie_id, genre_id),
  FOREIGN KEY (serie_id) REFERENCES serien(serie_id),
  FOREIGN KEY (genre_id) REFERENCES genres(genre_id)
);

CREATE TABLE episoden (
  episode_id  INT AUTO_INCREMENT PRIMARY KEY,
  serie_id    INT NOT NULL,
  staffel     INT NOT NULL,
  folge       INT NOT NULL,
  titel       VARCHAR(80) NOT NULL,
  dauer_min   INT NOT NULL,
  UNIQUE (serie_id, staffel, folge),
  FOREIGN KEY (serie_id) REFERENCES serien(serie_id)
);

CREATE TABLE wiedergaben (
  wiedergabe_id INT AUTO_INCREMENT PRIMARY KEY,
  nutzer_id     INT NOT NULL,
  episode_id    INT NOT NULL,
  gestartet     DATETIME NOT NULL,
  minuten       INT NOT NULL COMMENT 'tatsächlich angesehene Minuten',
  geraet        ENUM('TV','Smartphone','Tablet','Laptop','Konsole') NOT NULL,
  FOREIGN KEY (nutzer_id) REFERENCES nutzer(nutzer_id),
  FOREIGN KEY (episode_id) REFERENCES episoden(episode_id)
);

INSERT INTO abos VALUES
  (1, 'Basis mit Werbung', 4.99, 1, 'HD', TRUE),
  (2, 'Standard', 9.99, 2, 'Full HD', FALSE),
  (3, 'Premium', 15.99, 4, '4K', FALSE);

INSERT INTO nutzer (benutzername, email, geburtsjahr, land, abo_id, registriert) VALUES
  ('pixelpaula', 'paula@example.org', 2007, 'DE', 2, '2023-02-11'),
  ('nightowl_kai', 'kai@example.org', 2005, 'DE', 3, '2022-11-30'),
  ('lina.s', 'lina@example.org', 2008, 'AT', 1, '2024-06-02'),
  ('mo_gamer', 'mo@example.org', 2006, 'DE', 1, '2024-09-15'),
  ('serienjunkie', 'sj@example.org', 1999, 'CH', 3, '2021-04-20'),
  ('emre_hh', 'emre@example.org', 2004, 'DE', 2, '2023-08-08'),
  ('jule_k', 'jule@example.org', 2007, 'DE', 2, '2025-01-05'),
  ('tim404', 'tim@example.org', 2008, 'DE', 1, '2025-03-17'),
  ('zoe_streams', 'zoe@example.org', 2003, 'AT', 3, '2022-05-25'),
  ('neo_m', 'neo@example.org', NULL, 'DE', 2, '2025-07-01');

INSERT INTO genres VALUES
  (1, 'Drama'), (2, 'Komödie'), (3, 'Science-Fiction'), (4, 'Krimi'), (5, 'Fantasy'), (6, 'Doku'), (7, 'Anime'), (8, 'Thriller');

INSERT INTO serien (titel, erscheinungsjahr, altersfreigabe, produktionsland, bewertung) VALUES
  ('Neon City', 2023, 16, 'US', 8.4),
  ('Hafenkante Undercover', 2022, 12, 'DE', 7.1),
  ('Die Akademie der Drachen', 2024, 12, 'GB', 8.9),
  ('Code Red', 2021, 16, 'US', 7.8),
  ('Unser Planet von oben', 2023, 0, 'GB', 9.2),
  ('WG Chaos', 2024, 6, 'DE', 6.5),
  ('Sakura Protocol', 2022, 12, 'JP', 8.7),
  ('Die letzte Mission', 2025, 16, 'KR', NULL);

INSERT INTO serien_genres VALUES
  (1, 3), (1, 8), (2, 4), (3, 5), (3, 1), (4, 8), (4, 4), (5, 6), (6, 2), (7, 7), (7, 3), (8, 3), (8, 1);

INSERT INTO episoden (serie_id, staffel, folge, titel, dauer_min) VALUES
  (1, 1, 1, 'Erwachen', 52), (1, 1, 2, 'Schatten im Netz', 48), (1, 1, 3, 'Blackout', 55), (1, 2, 1, 'Neustart', 50),
  (2, 1, 1, 'Containerfund', 45), (2, 1, 2, 'Falsche Fracht', 44),
  (3, 1, 1, 'Das Ei', 61), (3, 1, 2, 'Erste Flugstunde', 58), (3, 1, 3, 'Feuerprobe', 63),
  (4, 1, 1, 'Zero Day', 47), (4, 1, 2, 'Backdoor', 49),
  (5, 1, 1, 'Ozeane', 50), (5, 1, 2, 'Wüsten', 50),
  (6, 1, 1, 'Der Putzplan', 24), (6, 1, 2, 'Kühlschrank-Krieg', 22), (6, 1, 3, 'Die Party', 25),
  (7, 1, 1, 'Kirschblüte', 23), (7, 1, 2, 'Protokoll 7', 24),
  (8, 1, 1, 'Countdown', 58);

INSERT INTO wiedergaben (nutzer_id, episode_id, gestartet, minuten, geraet) VALUES
  (1, 1, NOW() - INTERVAL 20 DAY, 52, 'Laptop'), (1, 2, NOW() - INTERVAL 19 DAY, 48, 'Laptop'), (1, 3, NOW() - INTERVAL 18 DAY, 30, 'Smartphone'),
  (2, 7, NOW() - INTERVAL 15 DAY, 61, 'TV'), (2, 8, NOW() - INTERVAL 15 DAY, 58, 'TV'), (2, 9, NOW() - INTERVAL 14 DAY, 63, 'TV'),
  (2, 10, NOW() - INTERVAL 3 DAY, 47, 'Konsole'),
  (3, 14, NOW() - INTERVAL 10 DAY, 24, 'Smartphone'), (3, 15, NOW() - INTERVAL 10 DAY, 22, 'Smartphone'), (3, 16, NOW() - INTERVAL 9 DAY, 12, 'Tablet'),
  (4, 17, NOW() - INTERVAL 7 DAY, 23, 'Smartphone'), (4, 18, NOW() - INTERVAL 7 DAY, 24, 'Smartphone'), (4, 1, NOW() - INTERVAL 2 DAY, 52, 'Konsole'),
  (5, 12, NOW() - INTERVAL 40 DAY, 50, 'TV'), (5, 13, NOW() - INTERVAL 39 DAY, 50, 'TV'), (5, 7, NOW() - INTERVAL 30 DAY, 61, 'TV'),
  (5, 5, NOW() - INTERVAL 5 DAY, 45, 'Laptop'), (5, 6, NOW() - INTERVAL 5 DAY, 44, 'Laptop'),
  (6, 1, NOW() - INTERVAL 12 DAY, 52, 'TV'), (6, 4, NOW() - INTERVAL 1 DAY, 20, 'TV'),
  (7, 14, NOW() - INTERVAL 6 DAY, 24, 'Tablet'), (7, 17, NOW() - INTERVAL 4 DAY, 23, 'Tablet'),
  (8, 10, NOW() - INTERVAL 2 DAY, 15, 'Smartphone'),
  (9, 7, NOW() - INTERVAL 25 DAY, 61, 'TV'), (9, 19, NOW() - INTERVAL 1 DAY, 58, 'TV'), (9, 12, NOW() - INTERVAL 8 DAY, 50, 'Laptop');
