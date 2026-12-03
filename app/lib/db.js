'use strict';
// Verbindungen zur MariaDB.
// - adminPool: root-Verbindung NUR fuer Verwaltungsaufgaben (Meta-DB, SuS anlegen, Rechte, Reset).
// - studentConnection(): eigene Verbindung mit dem MariaDB-Konto der SuS. Damit fuehrt
//   MariaDB selbst die Rechtepruefung durch: SuS koennen nur auf ihre eigenen Datenbanken zugreifen.
const mysql = require('mysql2/promise');
const config = require('./config');

const adminPool = mysql.createPool({
  host: config.dbHost,
  port: config.dbPort,
  user: 'root',
  password: config.dbRootPassword,
  waitForConnections: true,
  connectionLimit: 10,
  multipleStatements: false,
  charset: 'utf8mb4',
  dateStrings: true,
  flags: ['-LOCAL_FILES'],
});

const M = '`' + config.metaDb + '`';

async function initMeta() {
  // MariaDB braucht beim ersten Start ein paar Sekunden.
  for (let i = 0; i < 60; i++) {
    try { await adminPool.query('SELECT 1'); break; } catch (e) {
      if (i === 59) throw e;
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  await adminPool.query(`CREATE DATABASE IF NOT EXISTS ${M} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await adminPool.query(`CREATE TABLE IF NOT EXISTS ${M}.users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(32) NOT NULL UNIQUE,
    vorname VARCHAR(100) NOT NULL,
    gruppe VARCHAR(100) NULL,
    role ENUM('student','admin') NOT NULL DEFAULT 'student',
    pw_hash VARCHAR(100) NOT NULL,
    db_user VARCHAR(64) NULL,
    db_password VARCHAR(64) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_login DATETIME NULL,
    last_activity DATETIME NULL
  ) ENGINE=InnoDB`);
  // ---- ab Version 2.1: Rolle Lehrkraft (ENUM nur erweitern – bestehende Werte bleiben unveraendert)
  const [[rc]] = await adminPool.query(
    `SELECT COLUMN_TYPE AS t FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'`, [config.metaDb]);
  if (rc && !/'teacher'/.test(rc.t)) {
    await adminPool.query(`ALTER TABLE ${M}.users MODIFY role ENUM('student','admin','teacher') NOT NULL DEFAULT 'student'`);
  }
  await adminPool.query(`ALTER TABLE ${M}.users ADD COLUMN IF NOT EXISTS created_by INT NULL`);
  await adminPool.query(`ALTER TABLE ${M}.users ADD COLUMN IF NOT EXISTS kuerzel VARCHAR(100) NULL`);
  await adminPool.query(`CREATE TABLE IF NOT EXISTS ${M}.sessions (
    token_hash CHAR(64) PRIMARY KEY,
    user_id INT NOT NULL,
    expires_at DATETIME NOT NULL,
    INDEX (user_id),
    FOREIGN KEY (user_id) REFERENCES ${M}.users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`);
  await adminPool.query(`CREATE TABLE IF NOT EXISTS ${M}.query_log (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    db_name VARCHAR(64) NULL,
    sql_text MEDIUMTEXT NOT NULL,
    ok TINYINT(1) NOT NULL,
    info VARCHAR(1000) NULL,
    duration_ms INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX (user_id, created_at),
    FOREIGN KEY (user_id) REFERENCES ${M}.users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`);
  // ---- ab Version 2.0 (nur Ergaenzungen, bestehende Daten bleiben unveraendert)
  for (const col of ['src_typed INT NULL', 'src_pasted INT NULL', 'src_app INT NULL', 'src_team INT NULL', 'paste_events INT NULL', 'doc_id INT NULL']) {
    await adminPool.query(`ALTER TABLE ${M}.query_log ADD COLUMN IF NOT EXISTS ${col}`);
  }
  await adminPool.query(`CREATE TABLE IF NOT EXISTS ${M}.shares (
    id INT AUTO_INCREMENT PRIMARY KEY,
    db_name VARCHAR(64) NOT NULL,
    owner_id INT NOT NULL,
    member_id INT NOT NULL,
    status ENUM('pending','accepted','declined','removed') NOT NULL DEFAULT 'pending',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    responded_at DATETIME NULL,
    ended_at DATETIME NULL,
    UNIQUE KEY (db_name, member_id),
    FOREIGN KEY (owner_id) REFERENCES ${M}.users(id) ON DELETE CASCADE,
    FOREIGN KEY (member_id) REFERENCES ${M}.users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`);
  await adminPool.query(`CREATE TABLE IF NOT EXISTS ${M}.docs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    owner_id INT NOT NULL,
    name VARCHAR(40) NOT NULL,
    db_name VARCHAR(64) NULL,
    shared TINYINT(1) NOT NULL DEFAULT 0,
    content MEDIUMTEXT NOT NULL,
    authorship MEDIUMTEXT NULL,
    rev INT NOT NULL DEFAULT 0,
    position INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX (owner_id), INDEX (db_name),
    FOREIGN KEY (owner_id) REFERENCES ${M}.users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`);
  await adminPool.query(`CREATE TABLE IF NOT EXISTS ${M}.doc_versions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    doc_id INT NOT NULL,
    rev INT NOT NULL,
    content MEDIUMTEXT NOT NULL,
    authorship MEDIUMTEXT NULL,
    authors VARCHAR(500) NULL,
    reason VARCHAR(80) NULL,
    created_by INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX (doc_id, id),
    FOREIGN KEY (doc_id) REFERENCES ${M}.docs(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`);
  await adminPool.query(`CREATE TABLE IF NOT EXISTS ${M}.db_snapshots (
    id INT AUTO_INCREMENT PRIMARY KEY,
    db_name VARCHAR(64) NOT NULL,
    label VARCHAR(100) NULL,
    dump LONGBLOB NOT NULL,
    bytes INT NOT NULL,
    tables INT NOT NULL DEFAULT 0,
    created_by INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX (db_name, id),
    FOREIGN KEY (created_by) REFERENCES ${M}.users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB`);
  // ---- ab Version 2.1: Sichten/Routinen/Trigger eines Sicherungspunkts getrennt mit ihrem DEFINER (gzip-JSON)
  await adminPool.query(`ALTER TABLE ${M}.db_snapshots ADD COLUMN IF NOT EXISTS objects LONGBLOB NULL`);
  await adminPool.query(`DELETE FROM ${M}.sessions WHERE expires_at < NOW()`);
}

function studentConnection(user, database) {
  return mysql.createConnection({
    host: config.dbHost,
    port: config.dbPort,
    user: user.db_user,
    password: user.db_password,
    database: database || undefined,
    multipleStatements: false,
    charset: 'utf8mb4',
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: false,
    connectTimeout: 10000,
    flags: ['-LOCAL_FILES'],
    infileStreamFactory: () => { throw new Error('LOAD DATA LOCAL ist auf diesem Server deaktiviert.'); },
  });
}

module.exports = { adminPool, initMeta, studentConnection, M };
