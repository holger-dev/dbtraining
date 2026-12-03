'use strict';
// Anlegen, Zuruecksetzen und Loeschen von SuS samt eigenem MariaDB-Konto.
//
// Isolationskonzept:
//  - Jede/r SuS bekommt ein eigenes MariaDB-Konto  sus_<benutzername>.
//  - Das Konto hat NUR Rechte auf Datenbanken, deren Name mit "<benutzername>_" beginnt
//    (Grant auf das Muster `<benutzername>\_%`). Benutzernamen bestehen nur aus a-z und 0-9,
//    daher kann das Muster von "anna" niemals die Datenbanken von "anna2" treffen.
//  - Keine globalen Rechte (kein FILE, PROCESS, SUPER, CREATE USER, GRANT OPTION, EVENT).
//  - Ressourcengrenzen: MAX_USER_CONNECTIONS, MAX_QUERIES_PER_HOUR, MAX_STATEMENT_TIME.
//  - Die Datenbank ist nur im internen Docker-Netz erreichbar, nicht aus dem Internet.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { adminPool, M } = require('./db');
const config = require('./config');

const WORDS = ['apfel', 'birne', 'tiger', 'adler', 'wolke', 'sonne', 'mond', 'stern', 'fluss', 'wald',
  'insel', 'hafen', 'brise', 'kiesel', 'fuchs', 'dachs', 'eule', 'falke', 'koala', 'lachs', 'mango',
  'kiwi', 'gurke', 'tomate', 'kaktus', 'tulpe', 'rose', 'nebel', 'blitz', 'regen', 'welle', 'anker',
  'segel', 'kompass', 'pixel', 'daten', 'tabelle', 'schluessel', 'index', 'abfrage', 'zeile', 'spalte',
  // ab 2.1 mehr Woerter = deutlich mehr moegliche Passwoerter (Schutz gegen Durchprobieren)
  'ahorn', 'birke', 'eiche', 'linde', 'tanne', 'buche', 'moos', 'farn', 'kiefer', 'pappel',
  'biber', 'otter', 'luchs', 'wolf', 'hirsch', 'igel', 'marder', 'robbe', 'wal', 'delfin',
  'pinguin', 'zebra', 'panda', 'lama', 'kamel', 'papagei', 'rabe', 'specht', 'meise', 'kranich',
  'gipfel', 'tal', 'quelle', 'bucht', 'strand', 'duene', 'wiese', 'feld', 'garten', 'bruecke',
  'turm', 'burg', 'leuchte', 'laterne', 'rakete', 'komet', 'planet', 'orbit', 'galaxie', 'nova',
  'zitrone', 'kirsche', 'pflaume', 'melone', 'beere', 'nuss', 'mais', 'hafer', 'honig', 'zimt',
  'bit', 'byte', 'cache', 'modul', 'server', 'kabel', 'router', 'skript', 'schleife', 'objekt'];

// strong = true: vier Teile (fuer Lehrkraft-/Admin-Konten, die mehr Rechte haben)
function randomPassword(strong) {
  const w = () => WORDS[crypto.randomInt(WORDS.length)];
  return strong ? `${w()}-${w()}-${w()}-${crypto.randomInt(100, 1000)}` : `${w()}-${w()}-${crypto.randomInt(10, 100)}`;
}

function randomSecret(n = 32) {
  return crypto.randomBytes(n).toString('base64url').slice(0, n);
}

function baseUsername(vorname) {
  let s = String(vorname || '').trim().toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');
  if (!s) s = 'sus';
  if (/^[0-9]/.test(s)) s = 's' + s;
  return s.slice(0, 14);
}

async function uniqueUsername(vorname) {
  const base = baseUsername(vorname);
  const [rows] = await adminPool.query(`SELECT username FROM ${M}.users WHERE username LIKE ?`, [base + '%']);
  const taken = new Set(rows.map(r => r.username));
  taken.add('admin'); taken.add('root'); taken.add('mysql'); taken.add('sys');
  if (!taken.has(base)) return base;
  for (let i = 2; i < 1000; i++) if (!taken.has(base + i)) return base + i;
  throw new Error('Kein freier Benutzername gefunden');
}

function assertSafeName(username) {
  if (!/^[a-z][a-z0-9]{0,15}$/.test(username)) throw new Error('Ungültiger Benutzername');
}

function dbPattern(username) { assertSafeName(username); return username + '\\_%'; }
function defaultDb(username) { assertSafeName(username); return username + '_db'; }
function ownsDb(username, dbName) {
  return typeof dbName === 'string' && dbName.startsWith(username + '_') && /^[A-Za-z0-9_$]{1,64}$/.test(dbName);
}

async function listStudentDbs(username) {
  assertSafeName(username);
  const [rows] = await adminPool.query(
    `SELECT s.SCHEMA_NAME AS name,
            COALESCE(SUM(t.DATA_LENGTH + t.INDEX_LENGTH), 0) AS bytes,
            COUNT(t.TABLE_NAME) AS tables
       FROM information_schema.SCHEMATA s
       LEFT JOIN information_schema.TABLES t ON t.TABLE_SCHEMA = s.SCHEMA_NAME
      WHERE s.SCHEMA_NAME LIKE ?
      GROUP BY s.SCHEMA_NAME ORDER BY s.SCHEMA_NAME`, [dbPattern(username)]);
  return rows.map(r => ({ name: r.name, bytes: Number(r.bytes), tables: Number(r.tables) }));
}

const PRIVS = `SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX, REFERENCES,
      CREATE VIEW, SHOW VIEW, TRIGGER, CREATE ROUTINE, ALTER ROUTINE, EXECUTE, LOCK TABLES, CREATE TEMPORARY TABLES`;

// ---- Teamarbeit: einzelne Datenbank fuer ein anderes Konto freigeben.
// Im GRANT ist "_" ein Platzhalter, daher wird er maskiert (anna\_projekt trifft nur anna_projekt).
function grantName(dbName) {
  if (!/^[A-Za-z0-9_$]{1,64}$/.test(dbName)) throw new Error('Ungültiger Datenbankname');
  return '`' + dbName.replace(/_/g, '\\_') + '`';
}
async function grantShare(dbName, memberDbUser) {
  await adminPool.query(`GRANT ${PRIVS} ON ${grantName(dbName)}.* TO ?@?`, [memberDbUser, '%']);
}
async function revokeShare(dbName, memberDbUser) {
  try { await adminPool.query(`REVOKE ALL PRIVILEGES ON ${grantName(dbName)}.* FROM ?@?`, [memberDbUser, '%']); } catch (_) { /* hatte keine Rechte */ }
}
// Beendet alle Freigaben einer Datenbank (z. B. wenn sie geloescht wird). Die Eintraege bleiben als Historie.
async function endSharesForDb(dbName) {
  const [rows] = await adminPool.query(
    `SELECT s.id, u.db_user FROM ${M}.shares s JOIN ${M}.users u ON u.id = s.member_id WHERE s.db_name = ? AND s.status IN ('pending','accepted')`, [dbName]);
  for (const r of rows) if (r.db_user) await revokeShare(dbName, r.db_user);
  await adminPool.query(`UPDATE ${M}.shares SET status = 'removed', ended_at = NOW() WHERE db_name = ? AND status IN ('pending','accepted')`, [dbName]);
  await adminPool.query(`UPDATE ${M}.docs SET shared = 0 WHERE db_name = ? AND shared = 1`, [dbName]);
}
async function endSharesForUser(user) {
  const [own] = await adminPool.query(`SELECT DISTINCT db_name FROM ${M}.shares WHERE owner_id = ? AND status IN ('pending','accepted')`, [user.id]);
  for (const r of own) await endSharesForDb(r.db_name);
  const [mem] = await adminPool.query(`SELECT db_name FROM ${M}.shares WHERE member_id = ? AND status IN ('pending','accepted')`, [user.id]);
  for (const r of mem) if (user.db_user) await revokeShare(r.db_name, user.db_user);
  await adminPool.query(`UPDATE ${M}.shares SET status = 'removed', ended_at = NOW() WHERE member_id = ? AND status IN ('pending','accepted')`, [user.id]);
}

async function createDbAccount(username, dbPassword) {
  const acct = 'sus_' + username;
  const conn = await adminPool.getConnection();
  try {
    await conn.query('DROP USER IF EXISTS ?@?', [acct, '%']);
    await conn.query('CREATE USER ?@? IDENTIFIED BY ?', [acct, '%', dbPassword]);
    await conn.query(`GRANT ${PRIVS} ON \`${dbPattern(username)}\`.* TO ?@?`, [acct, '%']);
    await conn.query(`ALTER USER ?@? WITH MAX_USER_CONNECTIONS ${config.maxUserConnections}
      MAX_QUERIES_PER_HOUR ${config.maxQueriesPerHour} MAX_STATEMENT_TIME ${config.maxStatementTime}`, [acct, '%']);
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${defaultDb(username)}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } finally { conn.release(); }
  return acct;
}

async function createStudent(vorname, gruppe, createdBy) {
  vorname = String(vorname || '').trim().slice(0, 100);
  if (!vorname) throw new Error('Vorname fehlt');
  const username = await uniqueUsername(vorname);
  const password = randomPassword();
  const dbPassword = randomSecret(32);
  const hash = await bcrypt.hash(password, 10);
  const acct = await createDbAccount(username, dbPassword);
  await adminPool.query(
    `INSERT INTO ${M}.users (username, vorname, gruppe, role, pw_hash, db_user, db_password, created_by) VALUES (?,?,?,?,?,?,?,?)`,
    [username, vorname, gruppe ? String(gruppe).trim().slice(0, 100) : null, 'student', hash, acct, dbPassword, createdBy || null]);
  return { username, vorname, gruppe: gruppe || null, password };
}

// Lehrkraft-Konto: gleiche Isolation wie SuS (eigenes MariaDB-Konto, eigener Datenbankbereich).
// Die erweiterten Rechte (SuS anlegen, alles einsehen) gibt es nur in der Web-Anwendung.
async function createTeacher(vorname, kuerzel, createdBy) {
  vorname = String(vorname || '').trim().slice(0, 100);
  if (!vorname) throw new Error('Vorname fehlt');
  kuerzel = String(kuerzel || '').trim().slice(0, 100) || null;
  const username = await uniqueUsername(vorname);
  const password = randomPassword(true);
  const dbPassword = randomSecret(32);
  const hash = await bcrypt.hash(password, 10);
  const acct = await createDbAccount(username, dbPassword);
  await adminPool.query(
    `INSERT INTO ${M}.users (username, vorname, kuerzel, role, pw_hash, db_user, db_password, created_by) VALUES (?,?,?,?,?,?,?,?)`,
    [username, vorname, kuerzel, 'teacher', hash, acct, dbPassword, createdBy || null]);
  return { username, vorname, kuerzel, password };
}

async function killConnections(dbUser) {
  const [rows] = await adminPool.query('SELECT ID FROM information_schema.PROCESSLIST WHERE USER = ?', [dbUser]);
  for (const r of rows) { try { await adminPool.query('KILL CONNECTION ?', [r.ID]); } catch (_) { /* schon weg */ } }
}

async function dropAllDbs(username) {
  const dbs = await listStudentDbs(username);
  for (const d of dbs) {
    if (!ownsDb(username, d.name)) continue; // doppelte Sicherung
    await adminPool.query(`DROP DATABASE IF EXISTS \`${d.name}\``);
  }
}

async function resetStudent(user) {
  await killConnections(user.db_user);
  await endSharesForUser(user);
  await dropAllDbs(user.username);
  // Routinen/Trigger haengen an den Datenbanken und sind damit ebenfalls weg.
  await adminPool.query(`CREATE DATABASE IF NOT EXISTS \`${defaultDb(user.username)}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
}

async function dropOneDb(user, dbName, opts = {}) {
  if (!ownsDb(user.username, dbName)) throw new Error('Diese Datenbank gehört dir nicht.');
  if (!opts.keepShares) await endSharesForDb(dbName);
  await adminPool.query(`DROP DATABASE IF EXISTS \`${dbName}\``);
}

async function deleteStudent(user) {
  await killConnections(user.db_user);
  await endSharesForUser(user);
  await dropAllDbs(user.username);
  await adminPool.query('DROP USER IF EXISTS ?@?', [user.db_user, '%']);
  // Sicherungspunkte gehoeren zu den Datenbanknamen. Ohne Loeschen wuerde ein spaeter angelegtes Konto
  // mit gleichem Benutzernamen die Sicherungspunkte (und damit Daten) des alten Kontos sehen.
  await adminPool.query(`DELETE FROM ${M}.db_snapshots WHERE db_name LIKE ?`, [dbPattern(user.username)]);
  await adminPool.query(`DELETE FROM ${M}.users WHERE id = ?`, [user.id]);
}

async function resetPassword(userId, strong) {
  const password = randomPassword(strong);
  const hash = await bcrypt.hash(password, 10);
  await adminPool.query(`UPDATE ${M}.users SET pw_hash = ? WHERE id = ?`, [hash, userId]);
  await adminPool.query(`DELETE FROM ${M}.sessions WHERE user_id = ?`, [userId]);
  return password;
}

// Beim Start: alle SuS-Konten pruefen (z. B. nach Neuaufsetzen der DB oder geaenderten Grenzen).
async function repairAccounts() {
  const [users] = await adminPool.query(`SELECT * FROM ${M}.users`);
  for (const u of users) {
    if (!u.db_user || !u.db_password) {
      // z. B. Admin-Konto aus Version 1.0 ohne eigene Datenbank: jetzt nachruesten
      const dbPassword = randomSecret(32);
      const acct = await createDbAccount(u.username, dbPassword);
      await adminPool.query(`UPDATE ${M}.users SET db_user = ?, db_password = ? WHERE id = ?`, [acct, dbPassword, u.id]);
      continue;
    }
    const [ex] = await adminPool.query('SELECT COUNT(*) AS n FROM mysql.user WHERE User = ? AND Host = ?', [u.db_user, '%']);
    if (!ex[0].n) {
      await createDbAccount(u.username, u.db_password);
      // Freigaben fuer dieses Konto wiederherstellen
      const [sh] = await adminPool.query(`SELECT db_name FROM ${M}.shares WHERE member_id = ? AND status = 'accepted'`, [u.id]);
      for (const r of sh) await grantShare(r.db_name, u.db_user);
    } else {
      await adminPool.query(`ALTER USER ?@? WITH MAX_USER_CONNECTIONS ${config.maxUserConnections}
        MAX_QUERIES_PER_HOUR ${config.maxQueriesPerHour} MAX_STATEMENT_TIME ${config.maxStatementTime}`, [u.db_user, '%']);
    }
  }
}

async function ensureAdmin() {
  const [rows] = await adminPool.query(`SELECT id FROM ${M}.users WHERE role = 'admin' LIMIT 1`);
  if (rows.length) return null;
  const password = config.adminPassword || randomPassword(true);
  const hash = await bcrypt.hash(password, 10);
  assertSafeName(config.adminUser);
  const dbPassword = randomSecret(32);
  const acct = await createDbAccount(config.adminUser, dbPassword);
  await adminPool.query(`INSERT INTO ${M}.users (username, vorname, role, pw_hash, db_user, db_password) VALUES (?,?,?,?,?,?)`,
    [config.adminUser, 'Admin', 'admin', hash, acct, dbPassword]);
  return config.adminPassword ? null : password;
}

module.exports = {
  createStudent, createTeacher, deleteAccount: deleteStudent, resetStudent, deleteStudent, resetPassword, listStudentDbs, dropOneDb,
  ownsDb, defaultDb, ensureAdmin, grantShare, revokeShare, endSharesForDb, endSharesForUser, repairAccounts, killConnections, assertSafeName, randomPassword,
};
