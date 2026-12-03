-- E-Sport-Schulliga
-- Tabellen: spiele, teams, spieler, turniere, matches
-- Ideal für: Selbstbezug (zwei Fremdschlüssel auf dieselbe Tabelle), CASE, Ranglisten mit GROUP BY und ORDER BY

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS matches, turniere, spieler, teams, spiele;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE spiele (
  spiel_id INT PRIMARY KEY,
  titel    VARCHAR(50) NOT NULL,
  genre    VARCHAR(30) NOT NULL,
  usk      INT NOT NULL
);

CREATE TABLE teams (
  team_id  INT AUTO_INCREMENT PRIMARY KEY,
  name     VARCHAR(50) NOT NULL UNIQUE,
  schule   VARCHAR(80) NOT NULL,
  stadt    VARCHAR(40) NOT NULL,
  gegruendet DATE
);

CREATE TABLE spieler (
  spieler_id INT AUTO_INCREMENT PRIMARY KEY,
  gamertag   VARCHAR(30) NOT NULL UNIQUE,
  vorname    VARCHAR(40) NOT NULL,
  jahrgang   INT NOT NULL,
  team_id    INT NULL COMMENT 'NULL = (noch) ohne Team',
  rolle      ENUM('Kapitän','Stammspieler','Ersatz') NOT NULL DEFAULT 'Stammspieler',
  FOREIGN KEY (team_id) REFERENCES teams(team_id)
);

CREATE TABLE turniere (
  turnier_id INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(60) NOT NULL,
  spiel_id   INT NOT NULL,
  start      DATE NOT NULL,
  preisgeld  DECIMAL(8,2) NOT NULL DEFAULT 0,
  FOREIGN KEY (spiel_id) REFERENCES spiele(spiel_id)
);

CREATE TABLE matches (
  match_id    INT AUTO_INCREMENT PRIMARY KEY,
  turnier_id  INT NOT NULL,
  heim_id     INT NOT NULL,
  gast_id     INT NOT NULL,
  punkte_heim INT NULL,
  punkte_gast INT NULL COMMENT 'NULL = noch nicht gespielt',
  gespielt_am DATETIME NULL,
  FOREIGN KEY (turnier_id) REFERENCES turniere(turnier_id),
  FOREIGN KEY (heim_id) REFERENCES teams(team_id),
  FOREIGN KEY (gast_id) REFERENCES teams(team_id),
  CHECK (heim_id <> gast_id)
);

INSERT INTO spiele VALUES
  (1, 'Rocket Kickers', 'Sport', 0),
  (2, 'Kart Mayhem', 'Racing', 0),
  (3, 'Valor Arena', 'Taktik-Shooter', 16),
  (4, 'Block Builders', 'Sandbox', 6);

INSERT INTO teams (name, schule, stadt, gegruendet) VALUES
  ('City Nord Cyborgs', 'BS 28 City Nord', 'Hamburg', '2023-09-01'),
  ('Elbe Eagles', 'BS 18', 'Hamburg', '2022-10-15'),
  ('Alster Aliens', 'Gymnasium Alstertal', 'Hamburg', '2024-02-01'),
  ('Kiel Krakens', 'RBZ Technik', 'Kiel', '2023-01-10'),
  ('Lübeck Lynx', 'BS Lübeck', 'Lübeck', '2024-08-20'),
  ('Bremen Bytes', 'BBS Bremen', 'Bremen', '2025-01-15');

INSERT INTO spieler (gamertag, vorname, jahrgang, team_id, rolle) VALUES
  ('N0va', 'Lena', 2006, 1, 'Kapitän'), ('ByteMe', 'Mats', 2007, 1, 'Stammspieler'), ('Kekz', 'Ömer', 2006, 1, 'Ersatz'),
  ('Sk1pper', 'Ben', 2005, 2, 'Kapitän'), ('Moewe', 'Clara', 2007, 2, 'Stammspieler'),
  ('ZapZap', 'Anton', 2008, 3, 'Kapitän'), ('Lumi', 'Ida', 2008, 3, 'Stammspieler'),
  ('Krake9', 'Jannik', 2006, 4, 'Kapitän'), ('SaltyFish', 'Nele', 2007, 4, 'Stammspieler'),
  ('Lynxi', 'Elif', 2007, 5, 'Kapitän'),
  ('BitBoss', 'Can', 2006, 6, 'Kapitän'), ('Quokka', 'Marie', 2008, 6, 'Ersatz'),
  ('FreeAgent', 'Paul', 2007, NULL, 'Stammspieler'), ('Solo_Sam', 'Sam', 2006, NULL, 'Stammspieler');

INSERT INTO turniere (name, spiel_id, start, preisgeld) VALUES
  ('Nordcup Rocket Kickers', 1, MAKEDATE(YEAR(CURDATE()), 40), 500.00),
  ('Kart Masters Hamburg', 2, MAKEDATE(YEAR(CURDATE()), 120), 250.00),
  ('Block Builders Bauwettbewerb', 4, MAKEDATE(YEAR(CURDATE()), 200), 0.00);

INSERT INTO matches (turnier_id, heim_id, gast_id, punkte_heim, punkte_gast, gespielt_am) VALUES
  (1, 1, 2, 3, 1, MAKEDATE(YEAR(CURDATE()), 40) + INTERVAL 17 HOUR),
  (1, 3, 4, 2, 2, MAKEDATE(YEAR(CURDATE()), 40) + INTERVAL 18 HOUR),
  (1, 5, 6, 0, 4, MAKEDATE(YEAR(CURDATE()), 41) + INTERVAL 17 HOUR),
  (1, 1, 3, 5, 2, MAKEDATE(YEAR(CURDATE()), 47) + INTERVAL 17 HOUR),
  (1, 2, 4, 1, 3, MAKEDATE(YEAR(CURDATE()), 47) + INTERVAL 18 HOUR),
  (1, 6, 1, 2, 3, MAKEDATE(YEAR(CURDATE()), 54) + INTERVAL 19 HOUR),
  (2, 2, 5, 12, 8, MAKEDATE(YEAR(CURDATE()), 120) + INTERVAL 16 HOUR),
  (2, 4, 1, 10, 14, MAKEDATE(YEAR(CURDATE()), 120) + INTERVAL 17 HOUR),
  (2, 3, 6, NULL, NULL, NULL),
  (2, 1, 2, NULL, NULL, NULL);
