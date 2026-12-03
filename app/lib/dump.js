'use strict';
// Einfacher SQL-Export einer Datenbank (Struktur + Daten), aehnlich wie HeidiSQL/phpMyAdmin.
const mysql = require('mysql2');
const { adminPool } = require('./db');

const q = id => '`' + String(id).replace(/`/g, '``') + '`';

async function dumpDatabase(dbName, { withCreateDb = true } = {}) {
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
  lines.push('SET FOREIGN_KEY_CHECKS = 1;');
  return lines.join('\n') + '\n';
}

module.exports = { dumpDatabase };
