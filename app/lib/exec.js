'use strict';
// Fuehrt SQL mit dem MariaDB-Konto der SuS aus. Anweisung fuer Anweisung, Abbruch beim ersten Fehler.
const { adminPool, studentConnection, M } = require('./db');
const { split } = require('./splitter');
const config = require('./config');

const HINTS = {
  1044: 'Du darfst nur Datenbanken verwenden, deren Name mit "{u}_" beginnt, z. B. {u}_shop.',
  1142: 'Auf diese Tabelle/Datenbank hast du keinen Zugriff. Deine Datenbanken beginnen mit "{u}_".',
  1227: 'Dieser Befehl ist auf dem Lernserver nicht erlaubt.',
  1045: 'Anmeldung an der Datenbank fehlgeschlagen. Bitte Lehrkraft informieren.',
  1046: 'Es ist keine Datenbank ausgewählt. Wähle links eine Datenbank aus oder schreibe zuerst: USE {u}_db;',
  1049: 'Diese Datenbank gibt es nicht. Lege sie an mit CREATE DATABASE {u}_name; (Name muss mit "{u}_" beginnen).',
  1050: 'Eine Tabelle mit diesem Namen gibt es schon. Tipp: CREATE TABLE IF NOT EXISTS ... oder vorher DROP TABLE.',
  1054: 'Eine Spalte mit diesem Namen gibt es nicht. Prüfe die Schreibweise (links in der Tabellenübersicht).',
  1062: 'Doppelter Wert in einem Primärschlüssel oder UNIQUE-Feld.',
  1064: 'Syntaxfehler. Achte auf Kommas, Klammern, Anführungszeichen und das Semikolon am Ende.',
  1146: 'Diese Tabelle gibt es (in der ausgewählten Datenbank) nicht.',
  1216: 'Fremdschlüssel-Fehler: Der verknüpfte Datensatz existiert nicht.',
  1217: 'Fremdschlüssel-Fehler: Andere Datensätze verweisen noch auf diesen Datensatz.',
  1451: 'Fremdschlüssel-Fehler: Andere Datensätze verweisen noch auf diesen Datensatz. Lösche zuerst die abhängigen Datensätze.',
  1452: 'Fremdschlüssel-Fehler: Den Wert gibt es in der verknüpften Tabelle (noch) nicht.',
  1203: 'Zu viele gleichzeitige Verbindungen. Bitte kurz warten.',
  1226: 'Das Abfrage-Limit pro Stunde ist erreicht. Bitte später erneut versuchen.',
  1969: 'Die Abfrage hat zu lange gedauert und wurde abgebrochen ({t} s). Prüfe, ob eine JOIN-Bedingung fehlt.',
  3024: 'Die Abfrage hat zu lange gedauert und wurde abgebrochen ({t} s).',
};

function hintFor(err, username, sql) {
  let h = HINTS[err.errno];
  if (!h) return null;
  if (err.errno === 1064 && /like\s+'[^']*[*?][^']*'/i.test(sql)) {
    h += ' Hinweis: In MariaDB/MySQL sind die Platzhalter bei LIKE % (beliebig viele Zeichen) und _ (genau ein Zeichen), nicht * und ? wie in Access.';
  }
  return h.replace(/\{u\}/g, username).replace(/\{t\}/g, config.maxStatementTime);
}

// Schutz des App-Speichers: sehr lange Zellen werden gekuerzt, und pro Ausfuehrung wird nur eine
// begrenzte Datenmenge an den Browser geschickt (sonst koennte z. B. SELECT REPEAT('x', 16000000)
// mit vielen Zeilen den Node-Prozess sprengen).
const MAX_CELL_CHARS = 65536;
const MAX_RESULT_CHARS = 16 * 1024 * 1024;
const MAX_SCRIPT_MS = 5 * 60 * 1000;
function cell(v) {
  if (Buffer.isBuffer(v)) {
    const cut = v.length > MAX_CELL_CHARS / 2;
    return '0x' + (cut ? v.subarray(0, MAX_CELL_CHARS / 2) : v).toString('hex') + (cut ? ' … (gekürzt)' : '');
  }
  if (typeof v === 'string' && v.length > MAX_CELL_CHARS) return v.slice(0, MAX_CELL_CHARS) + ' … (gekürzt)';
  return v;
}
function cellSize(v) { return typeof v === 'string' ? v.length : 8; }

function runStatement(core, sql, limit, budget) {
  budget = budget || { chars: 0 };
  return new Promise((resolve, reject) => {
    const sets = [];
    let cur = null;
    // Der Server bricht nach MAX_STATEMENT_TIME ab; kann die Sitzung das abschalten
    // (SET SESSION max_statement_time = 0), greift spaetestens diese Zeitgrenze (danach KILL).
    const q = core.query({ sql, rowsAsArray: true, timeout: (config.maxStatementTime + 5) * 1000 });
    q.on('error', reject);
    q.on('fields', (fields) => {
      if (!fields) return;
      cur = { type: 'rows', columns: fields.map(f => f.name), rows: [], total: 0, truncated: false };
      sets.push(cur);
    });
    q.on('result', (row) => {
      if (Array.isArray(row) && cur) {
        cur.total++;
        if (cur.rows.length < limit && budget.chars < MAX_RESULT_CHARS) {
          const r = row.map(cell);
          for (const v of r) budget.chars += cellSize(v);
          cur.rows.push(r);
        } else cur.truncated = true;
      } else if (row && typeof row === 'object' && !Array.isArray(row)) {
        cur = null;
        sets.push({ type: 'ok', affectedRows: row.affectedRows, insertId: row.insertId, info: row.info || '', warnings: row.warningStatus || 0 });
      }
    });
    q.on('end', () => resolve(sets));
  });
}

async function runScript(user, database, sqlText, opts = {}) {
  const started = Date.now();
  const statements = opts.statements || split(sqlText);
  const budget = { chars: 0 };
  const results = [];
  let error = null;
  let currentDb = database || null;
  let conn;
  try {
    conn = await studentConnection(user, database);
  } catch (e) {
    return { results, error: { message: e.message, code: e.code, errno: e.errno, hint: hintFor(e, user.username, '') }, currentDb, durationMs: 0, statements: statements.length };
  }
  const core = conn.connection;
  try {
    for (let i = 0; i < statements.length; i++) {
      const st = statements[i];
      const t0 = Date.now();
      if (t0 - started > MAX_SCRIPT_MS) {
        error = { index: i, line: st.line, sql: st.sql.length > 500 ? st.sql.slice(0, 500) + ' …' : st.sql,
          message: `Das Skript läuft zu lange (über ${MAX_SCRIPT_MS / 60000} Minuten) und wurde vor dieser Anweisung abgebrochen.`, errno: null, code: 'SCRIPT_TIMEOUT', hint: null };
        break;
      }
      try {
        const sets = await runStatement(core, st.sql, opts.limit || config.maxResultRows, budget);
        const ms = Date.now() - t0;
        let warnings = [];
        if (sets.some(s => s.warnings)) {
          try { const [w] = await conn.query('SHOW WARNINGS LIMIT 5'); warnings = w.map(x => `${x.Level}: ${x.Message}`); } catch (_) { /* egal */ }
        }
        let tip = null;
        if (sets.some(s => s.type === 'rows' && s.total === 0) && /like\s+(['"])[^'"]*[*?]/i.test(st.sql)) {
          tip = 'Keine Treffer? In MariaDB/MySQL heißen die LIKE-Platzhalter % (beliebig viele Zeichen) und _ (genau ein Zeichen). * und ? stammen aus MS Access.';
        }
        if (!opts.quiet || i === statements.length - 1 || sets.some(s => s.type === 'rows')) {
          results.push({ index: i, line: st.line, sql: st.sql.length > 500 ? st.sql.slice(0, 500) + ' …' : st.sql, sets, ms, warnings, tip });
        }
      } catch (e) {
        if (e.code === 'PROTOCOL_SEQUENCE_TIMEOUT') {
          try { await adminPool.query('KILL CONNECTION ?', [core.threadId]); } catch (_) { /* egal */ }
        }
        error = { index: i, line: st.line, sql: st.sql.length > 500 ? st.sql.slice(0, 500) + ' …' : st.sql,
          message: e.code === 'PROTOCOL_SEQUENCE_TIMEOUT' ? 'Zeitüberschreitung – die Abfrage wurde abgebrochen.' : (e.sqlMessage || e.message), errno: e.errno || null, code: e.code || null, hint: hintFor(e, user.username, st.sql) };
        break;
      }
    }
    try { const [r] = await conn.query('SELECT DATABASE() AS db'); currentDb = r[0].db; } catch (_) { /* Verbindung evtl. weg */ }
  } finally {
    try { await conn.end(); } catch (_) { try { conn.destroy(); } catch (__) { /* egal */ } }
  }
  const durationMs = Date.now() - started;
  if (!opts.noLog) {
    const info = error ? `Fehler: ${error.message}`.slice(0, 1000) : `${statements.length} Anweisung(en) ok`;
    const src = opts.src || {};
    const n = v => (Number.isInteger(v) && v >= 0 && v < 1e7 ? v : null);
    await adminPool.query(`INSERT INTO ${M}.query_log (user_id, db_name, sql_text, ok, info, duration_ms, src_typed, src_pasted, src_app, src_team, paste_events, doc_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [user.id, database || null, opts.logText || sqlText.slice(0, 200000), error ? 0 : 1, info, durationMs,
        n(src.typed), n(src.pasted), n(src.app), n(src.team), n(src.pastes), n(src.doc)]);
    await adminPool.query(`UPDATE ${M}.users SET last_activity = NOW() WHERE id = ?`, [user.id]);
  }
  return { results, error, currentDb, durationMs, statements: statements.length };
}

module.exports = { runScript, runStatement };
