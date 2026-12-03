'use strict';
// Einfacher SQL-Export einer Datenbank (Struktur + Daten), aehnlich wie HeidiSQL/phpMyAdmin.
const mysql = require('mysql2');
const { adminPool, studentConnection, M } = require('./db');

const q = id => '`' + String(id).replace(/`/g, '``') + '`';

// skipObjects: Sichten, Routinen und Trigger weglassen (fuer Sicherungspunkte, siehe dumpObjects).
// maxDataBytes: Schutz des App-Speichers – der Export entsteht komplett im Speicher.
async function dumpDatabase(dbName, { withCreateDb = true, skipObjects = false, maxDataBytes = 64 * 1024 * 1024 } = {}) {
  const [[sz]] = await adminPool.query(`SELECT COALESCE(SUM(DATA_LENGTH), 0) AS b FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?`, [dbName]);
  if (Number(sz.b) > maxDataBytes) {
    const e = new Error(`Die Datenbank ist zu groß für einen Export (${Math.round(Number(sz.b) / 1048576)} MB, höchstens ${Math.round(maxDataBytes / 1048576)} MB).`);
    e.status = 400; throw e;
  }
  const lines = [];
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  lines.push('-- SQL-Export vom SQL-Labor (LF5)');
  lines.push(`-- Datenbank: ${dbName}`);
  lines.push(`-- Erstellt:  ${now} UTC`);
  lines.push('');
  lines.push('SET NAMES utf8mb4;');
  lines.push('SET FOREIGN_KEY_CHECKS = 0;');
  lines.push('');
  if (withCreateDb) {
    lines.push(`CREATE DATABASE IF NOT EXISTS ${q(dbName)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
    lines.push(`USE ${q(dbName)};`);
    lines.push('');
  }
  const conn = await adminPool.getConnection();
  try {
    const [tables] = await conn.query(
      `SELECT TABLE_NAME AS name, TABLE_TYPE AS type FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_TYPE, TABLE_NAME`, [dbName]);
    for (const t of tables.filter(t => t.type === 'BASE TABLE')) {
      const [[c]] = await conn.query(`SHOW CREATE TABLE ${q(dbName)}.${q(t.name)}`);
      lines.push(`-- Tabelle ${t.name}`);
      lines.push(`DROP TABLE IF EXISTS ${q(t.name)};`);
      lines.push(c['Create Table'] + ';');
      lines.push('');
      const [rows, fields] = await conn.query({ sql: `SELECT * FROM ${q(dbName)}.${q(t.name)}`, rowsAsArray: true });
      if (rows.length) {
        const cols = fields.map(f => q(f.name)).join(', ');
        for (let i = 0; i < rows.length; i += 100) {
          const chunk = rows.slice(i, i + 100).map(r => '  (' + r.map(v => mysql.escape(v)).join(', ') + ')');
          lines.push(`INSERT INTO ${q(t.name)} (${cols}) VALUES\n${chunk.join(',\n')};`);
        }
        lines.push('');
      }
    }
    if (skipObjects) return finish(lines);
    for (const v of tables.filter(t => t.type === 'VIEW')) {
      const [[c]] = await conn.query(`SHOW CREATE VIEW ${q(dbName)}.${q(v.name)}`);
      const def = c['Create View'].replace(/DEFINER=`[^`]*`@`[^`]*`\s*/i, '').replace(/SQL SECURITY DEFINER\s*/i, '');
      lines.push(`-- Sicht ${v.name}`);
      lines.push(`DROP VIEW IF EXISTS ${q(v.name)};`);
      lines.push(def + ';');
      lines.push('');
    }
    const [trg] = await conn.query(`SELECT TRIGGER_NAME AS name FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = ?`, [dbName]);
    const [rts] = await conn.query(`SELECT ROUTINE_NAME AS name, ROUTINE_TYPE AS type FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = ?`, [dbName]);
    if (trg.length || rts.length) lines.push('DELIMITER $$');
    for (const r of rts) {
      const [[c]] = await conn.query(`SHOW CREATE ${r.type} ${q(dbName)}.${q(r.name)}`);
      const body = (c['Create Procedure'] || c['Create Function'] || '').replace(/DEFINER=`[^`]*`@`[^`]*`\s*/i, '');
      lines.push(`DROP ${r.type} IF EXISTS ${q(r.name)}$$`);
      lines.push(body + '$$');
    }
    for (const t of trg) {
      const [[c]] = await conn.query(`SHOW CREATE TRIGGER ${q(dbName)}.${q(t.name)}`);
      lines.push(`DROP TRIGGER IF EXISTS ${q(t.name)}$$`);
      lines.push(c['SQL Original Statement'].replace(/DEFINER=`[^`]*`@`[^`]*`\s*/i, '') + '$$');
    }
    if (trg.length || rts.length) { lines.push('DELIMITER ;'); lines.push(''); }
  } finally { conn.release(); }
  return finish(lines);
}
function finish(lines) {
  lines.push('SET FOREIGN_KEY_CHECKS = 1;');
  return lines.join('\n') + '\n';
}

// ---- Sichten, Routinen und Trigger mit ihrem Eigentuemer (DEFINER) fuer Sicherungspunkte.
// Sie werden beim Wiederherstellen mit dem MariaDB-Konto ihres urspruenglichen Eigentuemers angelegt,
// nicht mit dem Konto der Person, die wiederherstellt. Sonst koennte ein Teammitglied einen Trigger
// anlegen, der nach dem Wiederherstellen durch die Eigentuemerin mit deren Rechten laeuft
// (und z. B. ihre privaten Datenbanken ausliest).
const stripDefiner = sql => String(sql).replace(/DEFINER=`(?:[^`]|``)*`@`(?:[^`]|``)*`\s*/i, '');
async function dumpObjects(dbName) {
  const out = [];
  const conn = await adminPool.getConnection();
  try {
    const [rts] = await conn.query(`SELECT ROUTINE_NAME AS name, ROUTINE_TYPE AS type, DEFINER AS definer FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = ? ORDER BY ROUTINE_NAME`, [dbName]);
    for (const r of rts) {
      const [[c]] = await conn.query(`SHOW CREATE ${r.type === 'FUNCTION' ? 'FUNCTION' : 'PROCEDURE'} ${q(dbName)}.${q(r.name)}`);
      const body = c['Create Procedure'] || c['Create Function'];
      if (body) out.push({ kind: r.type, name: r.name, definer: r.definer, sql: stripDefiner(body) });
    }
    const [views] = await conn.query(`SELECT TABLE_NAME AS name, DEFINER AS definer FROM information_schema.VIEWS WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME`, [dbName]);
    for (const v of views) {
      const [[c]] = await conn.query(`SHOW CREATE VIEW ${q(dbName)}.${q(v.name)}`);
      out.push({ kind: 'VIEW', name: v.name, definer: v.definer, sql: stripDefiner(c['Create View']) });
    }
    const [trg] = await conn.query(`SELECT TRIGGER_NAME AS name, DEFINER AS definer FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = ? ORDER BY ACTION_ORDER, TRIGGER_NAME`, [dbName]);
    for (const t of trg) {
      const [[c]] = await conn.query(`SHOW CREATE TRIGGER ${q(dbName)}.${q(t.name)}`);
      out.push({ kind: 'TRIGGER', name: t.name, definer: t.definer, sql: stripDefiner(c['SQL Original Statement']) });
    }
  } finally { conn.release(); }
  return out;
}

// Legt die Objekte eines Sicherungspunkts an. Jede Anweisung laeuft einzeln (kein Zerlegen, keine
// Mehrfach-Anweisungen) mit dem Konto des urspruenglichen Eigentuemers. Hat dieses Konto keinen
// Zugriff mehr oder gibt es das Konto nicht mehr, wird das Objekt ausgelassen (mit Hinweis).
async function restoreObjects(dbName, objects, restorer) {
  const warnings = [];
  const accounts = new Map();
  const conns = new Map();
  const label = { PROCEDURE: 'Prozedur', FUNCTION: 'Funktion', VIEW: 'Sicht', TRIGGER: 'Trigger' };
  async function connFor(definer) {
    const acct = String(definer || '').replace(/@[^@]*$/, '');
    if (!accounts.has(acct)) {
      let u = null;
      if (acct && acct === restorer.db_user) u = restorer;
      else if (acct) { const [r] = await adminPool.query(`SELECT * FROM ${M}.users WHERE db_user = ?`, [acct]); u = r[0] || null; }
      accounts.set(acct, u);
    }
    const u = accounts.get(acct);
    if (!u) return { error: `Konto ${acct || '?'} gibt es nicht mehr` };
    if (!conns.has(u.id)) {
      try { conns.set(u.id, { conn: await studentConnection(u, dbName), user: u }); } catch (e) { conns.set(u.id, { error: `${u.vorname} hat keinen Zugriff mehr` }); }
    }
    return conns.get(u.id);
  }
  const order = ['PROCEDURE', 'FUNCTION', 'VIEW', 'TRIGGER'];
  let todo = (objects || []).filter(o => o && order.includes(o.kind) && typeof o.sql === 'string')
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  let failed = [];
  try {
    // Sichten koennen voneinander abhaengen: mehrere Durchlaeufe, solange es vorangeht.
    for (let pass = 0; pass < 5 && todo.length; pass++) {
      failed = [];
      for (const o of todo) {
        const c = await connFor(o.definer);
        if (c.error) { failed.push({ o, msg: c.error }); continue; }
        try { await c.conn.query(o.sql); } catch (e) { failed.push({ o, msg: e.sqlMessage || e.message }); }
      }
      if (failed.length === todo.length) break; // kein Fortschritt mehr
      todo = failed.map(f => f.o);
    }
  } finally {
    for (const c of conns.values()) if (c.conn) { try { await c.conn.end(); } catch (_) { try { c.conn.destroy(); } catch (__) { /* egal */ } } }
  }
  for (const f of failed) warnings.push(`${label[f.o.kind] || f.o.kind} ${f.o.name} nicht wiederhergestellt: ${f.msg}`);
  return warnings;
}

module.exports = { dumpDatabase, dumpObjects, restoreObjects };
