'use strict';
const path = require('path');
const fs = require('fs');
const express = require('express');
const config = require('./lib/config');
const { adminPool, initMeta, studentConnection, M } = require('./lib/db');
const auth = require('./lib/auth');
const sus = require('./lib/sus');
const { runScript, runStatement } = require('./lib/exec');
const { split } = require('./lib/splitter');
const { dumpDatabase, dumpObjects, restoreObjects } = require('./lib/dump');
const materials = require('./lib/materials');
const live = require('./lib/live');
const zlib = require('zlib');
const VERSION = require('./package.json').version;

const app = express();
app.set('trust proxy', /^\d+$/.test(config.trustProxy) ? parseInt(config.trustProxy, 10) : config.trustProxy);
app.disable('x-powered-by');

app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
    "connect-src 'self'; font-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  if (config.cookieSecure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
  next();
});

app.use(express.json({ limit: Math.ceil(config.maxSqlBytes * 1.2) }));
app.use('/api', auth.sameOrigin);

const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
// Arbeitsplatz-Funktionen haben SuS UND Lehrkraft (jede/r mit eigenem Datenbankbereich)
const student = auth.requireUser();
const admin = auth.requireUser('admin');
const staff = auth.requireUser('staff'); // Admin ODER Lehrkraft
const anyUser = auth.requireUser();

const TEMPLATES = JSON.parse(fs.readFileSync(path.join(__dirname, 'templates', 'index.json'), 'utf8'));

// ---------------------------------------------------------------- Allgemein
app.post('/api/login', wrap(auth.login));
app.post('/api/logout', wrap(auth.logout));
app.get('/api/me', wrap(async (req, res) => {
  const u = await auth.loadUser(req);
  if (!u) return res.json({ user: null, site: config.siteName });
  res.json({ site: config.siteName, version: VERSION, user: { id: u.id, username: u.username, vorname: u.vorname, role: u.role, defaultDb: sus.defaultDb(u.username) } });
}));
app.post('/api/password', anyUser, wrap(auth.changePassword));

app.get('/api/materials', anyUser, (req, res) => res.json(materials.index()));
app.get('/api/materials-search', anyUser, (req, res) => res.json(materials.search(String(req.query.q || '').slice(0, 100))));
app.get('/api/materials/:id', anyUser, (req, res) => {
  const m = materials.get(req.params.id);
  if (!m) return res.status(404).json({ error: 'Nicht gefunden' });
  res.json(m);
});

// ---------------------------------------------------------------- Hilfen
async function schemaOf(dbName) {
  const [cols] = await adminPool.query(
    `SELECT c.TABLE_NAME AS t, c.COLUMN_NAME AS c, c.COLUMN_TYPE AS type, c.COLUMN_KEY AS k, c.IS_NULLABLE AS n, c.EXTRA AS x
       FROM information_schema.COLUMNS c WHERE c.TABLE_SCHEMA = ? ORDER BY c.TABLE_NAME, c.ORDINAL_POSITION`, [dbName]);
  const [tabs] = await adminPool.query(
    `SELECT TABLE_NAME AS t, TABLE_TYPE AS type, TABLE_ROWS AS nrows FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME`, [dbName]);
  const [fks] = await adminPool.query(
    `SELECT TABLE_NAME AS t, COLUMN_NAME AS c, REFERENCED_TABLE_NAME AS rt, REFERENCED_COLUMN_NAME AS rc
       FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL`, [dbName]);
  return tabs.map(t => ({
    name: t.t, view: t.type === 'VIEW', rows: t.nrows === null ? null : Number(t.nrows),
    columns: cols.filter(c => c.t === t.t).map(c => {
      const fk = fks.find(f => f.t === t.t && f.c === c.c);
      return { name: c.c, type: c.type, pk: c.k === 'PRI', nullable: c.n === 'YES', auto: /auto_increment/i.test(c.x), fk: fk ? `${fk.rt}.${fk.rc}` : null };
    }),
  }));
}

function needOwnDb(user, db) {
  if (!sus.ownsDb(user.username, db)) { const e = new Error('Diese Datenbank gehört dir nicht.'); e.status = 403; throw e; }
}
// Eigene Datenbank ODER per Einladung geteilte Datenbank
async function dbAccess(user, db) {
  if (typeof db !== 'string' || !/^[A-Za-z0-9_$]{1,64}$/.test(db)) return null;
  if (sus.ownsDb(user.username, db)) return 'own';
  const [r] = await adminPool.query(`SELECT id FROM ${M}.shares WHERE db_name = ? AND member_id = ? AND status = 'accepted'`, [db, user.id]);
  return r[0] ? 'shared' : null;
}
async function needDbAccess(user, db) {
  const a = await dbAccess(user, db);
  if (!a) { const e = new Error('Auf diese Datenbank hast du keinen Zugriff.'); e.status = 403; throw e; }
  return a;
}
// Alle Konten mit Zugriff auf eine Datenbank (Eigentuemer + Teammitglieder)
async function dbUsers(db) {
  const owner = db.split('_')[0];
  const [r] = await adminPool.query(
    `SELECT id FROM ${M}.users WHERE username = ? UNION SELECT member_id FROM ${M}.shares WHERE db_name = ? AND status = 'accepted'`, [owner, db]);
  return r.map(x => x.id);
}
async function notifyDb(db, event, data) { for (const id of await dbUsers(db)) live.toUser(id, event, data); }
async function logInfo(userId, db, text, info) {
  await adminPool.query(`INSERT INTO ${M}.query_log (user_id, db_name, sql_text, ok, info) VALUES (?,?,?,1,?)`, [userId, db, text, info]);
}

// Liest Tabelleninhalte mit dem MariaDB-Konto eines Kontos – niemals ueber die root-Verbindung:
// Eine Sicht mit SQL SECURITY INVOKER, die eine selbst geschriebene Funktion (ebenfalls INVOKER) aufruft,
// wuerde sonst mit root-Rechten laufen (z. B. mysql.user auslesen oder sich selbst zum Admin machen).
async function queryAs(user, db, sql, limit) {
  const conn = await studentConnection(user, db);
  try {
    const sets = await runStatement(conn.connection, sql, limit);
    return sets.find(x => x.type === 'rows') || { columns: [], rows: [] };
  } catch (e) {
    const err = new Error(e.sqlMessage || e.message); err.status = 400; throw err;
  } finally { try { await conn.end(); } catch (_) { try { conn.destroy(); } catch (__) { /* egal */ } } }
}

// ---- Speicher-Grenzen (Schutz gegen volllaufende Festplatte). Bewusst einfach gehalten:
// Ist ein Konto ueber der Grenze, sind nur noch Anweisungen erlaubt, die Platz schaffen oder nur lesen.
const quotaCache = new Map(); // username -> { t, bytes, count }
async function usageOf(username) {
  const c = quotaCache.get(username);
  if (c && Date.now() - c.t < 15000) return c;
  const dbs = await sus.listStudentDbs(username);
  const u = { t: Date.now(), bytes: dbs.reduce((a, d) => a + d.bytes, 0), count: dbs.length };
  quotaCache.set(username, u);
  return u;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of quotaCache) if (now - v.t > 60000) quotaCache.delete(k); }, 60000).unref();
function stmtHead(sql) {
  let t = String(sql);
  for (;;) { // fuehrende Kommentare entfernen (ausfuehrbare /*! ... */ bleiben stehen)
    const m = /^\s*(?:--[^\n]*(?:\n|$)|#[^\n]*(?:\n|$)|\/\*(?!!)[\s\S]*?\*\/)/.exec(t);
    if (!m || !m[0]) break;
    t = t.slice(m[0].length);
  }
  return t.trimStart();
}
const QUOTA_ALLOWED = /^(drop|delete|truncate|show|describe|desc|use|select)\b/i;
async function quotaError(user, db, sql, { createsDb = false } = {}) {
  const names = [user.username];
  if (db && !sus.ownsDb(user.username, db)) names.push(String(db).split('_')[0]);
  const stmts = sql === null ? [] : split(sql).map(s => stmtHead(s.sql));
  for (const name of names) {
    const u = await usageOf(name);
    if (u.bytes > config.maxDbMb * 1024 * 1024 && (createsDb || stmts.some(h => !QUOTA_ALLOWED.test(h)))) {
      return `Der Speicherplatz ist voll (${Math.round(u.bytes / 1048576)} MB von ${config.maxDbMb} MB${name !== user.username ? ' bei ' + name : ''}). ` +
        'Lösche zuerst Tabellen oder Datenbanken (DROP, DELETE, TRUNCATE) – bis dahin sind nur lesende Befehle erlaubt.';
    }
    if (name === user.username && u.count >= config.maxDbs &&
        (createsDb || stmts.some(h => /^create\s+(?:or\s+replace\s+)?(?:database|schema)\b/i.test(h) || (/^create\b/i.test(h) && h.includes('/*!')) || h.startsWith('/*!')))) {
      return `Du hast schon ${u.count} Datenbanken (höchstens ${config.maxDbs}). Lösche zuerst eine, bevor du eine neue anlegst.`;
    }
  }
  return null;
}

// ---- Geteilte Datenbanken: Routinen mit SQL SECURITY INVOKER laufen mit den Rechten der Person, die sie
// aufruft. Ein Teammitglied koennte so eine Funktion (z. B. in einer Sicht versteckt) anlegen, die beim
// Aufruf durch die Eigentuemerin oder eine Lehrkraft deren PRIVATE Datenbanken ausliest. Darum werden
// solche Routinen in geteilten Datenbanken auf SQL SECURITY DEFINER umgestellt (laufen dann mit den
// Rechten ihres Erstellers). Wird vor und nach jeder Ausfuehrung geprueft.
async function hardenSharedRoutines() {
  const [rows] = await adminPool.query(
    `SELECT ROUTINE_SCHEMA AS db, ROUTINE_NAME AS name, ROUTINE_TYPE AS type FROM information_schema.ROUTINES
      WHERE SECURITY_TYPE = 'INVOKER' AND ROUTINE_SCHEMA IN (SELECT db_name FROM ${M}.shares WHERE status = 'accepted')`);
  for (const r of rows) {
    const q = id => '`' + String(id).replace(/`/g, '``') + '`';
    try { await adminPool.query(`ALTER ${r.type === 'FUNCTION' ? 'FUNCTION' : 'PROCEDURE'} ${q(r.db)}.${q(r.name)} SQL SECURITY DEFINER`); }
    catch (e) { console.error('Routine nicht umgestellt', r.db, r.name, e.message); }
  }
}

async function dbExists(db) {
  const [r] = await adminPool.query('SELECT COUNT(*) AS n FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?', [db]);
  return r[0].n > 0;
}

function sendSql(res, filename, text) {
  res.setHeader('Content-Type', 'application/sql; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/[^A-Za-z0-9_.-]/g, '_')}"`);
  res.send(text);
}

// Import: Datenbanknamen ohne eigenes Praefix (z. B. dr_rautenberg_bs28 aus einem HeidiSQL-Export)
// werden automatisch zu <benutzer>_<name> umbenannt.
function renameForeignDbs(sql, username) {
  const names = new Set();
  const re = /\b(?:CREATE\s+(?:DATABASE|SCHEMA)\s+(?:IF\s+NOT\s+EXISTS\s+)?|USE\s+|DROP\s+(?:DATABASE|SCHEMA)\s+(?:IF\s+EXISTS\s+)?)`?([A-Za-z0-9_$]+)`?/gi;
  let m;
  while ((m = re.exec(sql))) if (!m[1].startsWith(username + '_')) names.add(m[1]);
  const renamed = [];
  for (const n of names) {
    const target = (username + '_' + n.toLowerCase()).slice(0, 64);
    const esc = n.replace(/[$]/g, '\\$&');
    sql = sql.replace(new RegExp('`' + esc + '`', 'g'), '`' + target + '`')
             .replace(new RegExp('(^|[^A-Za-z0-9_$.`])' + esc + '(?=[^A-Za-z0-9_$`]|$)', 'g'), (all, pre) => pre + target);
    renamed.push({ from: n, to: target });
  }
  return { sql, renamed };
}

async function loadUserById(id) {
  const [r] = await adminPool.query(`SELECT * FROM ${M}.users WHERE id = ? AND role = 'student'`, [id]);
  if (!r[0]) { const e = new Error('SuS nicht gefunden'); e.status = 404; throw e; }
  return r[0];
}

// ---------------------------------------------------------------- SuS-Arbeitsplatz
app.get('/api/dbs', student, wrap(async (req, res) => {
  const dbs = await sus.listStudentDbs(req.user.username);
  const [mem] = await adminPool.query(
    `SELECT s.id, s.db_name, s.status, u.username, u.vorname FROM ${M}.shares s JOIN ${M}.users u ON u.id = s.member_id
      WHERE s.owner_id = ? AND s.status IN ('pending','accepted')`, [req.user.id]);
  for (const d of dbs) d.members = mem.filter(m => m.db_name === d.name).map(m => ({ share: m.id, username: m.username, vorname: m.vorname, status: m.status }));
  const [sh] = await adminPool.query(
    `SELECT s.id, s.db_name, u.username, u.vorname,
            COALESCE((SELECT COUNT(*) FROM information_schema.TABLES t WHERE t.TABLE_SCHEMA = s.db_name), 0) AS tables,
            (SELECT COUNT(*) FROM information_schema.SCHEMATA x WHERE x.SCHEMA_NAME = s.db_name) AS present
       FROM ${M}.shares s JOIN ${M}.users u ON u.id = s.owner_id WHERE s.member_id = ? AND s.status = 'accepted'`, [req.user.id]);
  const shared = [];
  for (const r of sh) {
    if (!Number(r.present)) continue;
    const [others] = await adminPool.query(
      `SELECT u.username, u.vorname FROM ${M}.shares s JOIN ${M}.users u ON u.id = s.member_id WHERE s.db_name = ? AND s.status = 'accepted' AND s.member_id <> ?`, [r.db_name, req.user.id]);
    shared.push({ name: r.db_name, tables: Number(r.tables), bytes: 0, share: r.id, owner: { username: r.username, vorname: r.vorname }, members: others });
  }
  res.json({ dbs: dbs.concat(shared), prefix: req.user.username + '_', defaultDb: sus.defaultDb(req.user.username) });
}));

app.get('/api/schema', student, wrap(async (req, res) => {
  const db = String(req.query.db || '');
  await needDbAccess(req.user, db);
  res.json({ db, tables: await schemaOf(db) });
}));

app.post('/api/run', student, wrap(async (req, res) => {
  const sql = String(req.body.sql || '');
  const db = req.body.db ? String(req.body.db) : null;
  if (!sql.trim()) return res.status(400).json({ error: 'Kein SQL eingegeben.' });
  if (Buffer.byteLength(sql) > config.maxSqlBytes) return res.status(413).json({ error: 'Das SQL ist zu groß.' });
  const src = req.body.src && typeof req.body.src === 'object' ? req.body.src : {};
  if (db) await needDbAccess(req.user, db);
  const qe = await quotaError(req.user, db, sql);
  if (qe) return res.status(400).json({ error: qe });
  await hardenSharedRoutines();
  if (db) { if (!(await dbExists(db))) return res.json(await runScript(req.user, null, sql, { src })); }
  const r = await runScript(req.user, db, sql, { src });
  await hardenSharedRoutines();
  // Andere Tabs und Teammitglieder ueber Aenderungen informieren
  if (/\b(create|alter|drop|rename|insert|update|delete|truncate|replace|load)\b/i.test(sql)) {
    const changed = new Set([db, r.currentDb].filter(Boolean));
    for (const d of changed) if (await dbAccess(req.user, d)) await notifyDb(d, 'dbchange', { db: d, by: req.user.username, vorname: req.user.vorname });
    if (/\b(create|drop)\s+(database|schema)\b/i.test(sql)) live.toUser(req.user.id, 'dbchange', { db: null, by: req.user.username });
  }
  res.json(r);
}));

app.post('/api/import', student, wrap(async (req, res) => {
  const sql = String(req.body.sql || '');
  const db = req.body.db ? String(req.body.db) : null;
  if (Buffer.byteLength(sql) > config.maxSqlBytes) return res.status(413).json({ error: 'Die Datei ist zu groß.' });
  if (db) await needDbAccess(req.user, db);
  const qe = await quotaError(req.user, db, sql);
  if (qe) return res.status(400).json({ error: qe });
  const name = String(req.body.filename || 'datei.sql').slice(0, 100);
  const { sql: fixed, renamed } = req.body.rename === false ? { sql, renamed: [] } : renameForeignDbs(sql, req.user.username);
  await hardenSharedRoutines();
  const r = await runScript(req.user, db, fixed, { quiet: true, logText: `-- [Import: ${name}]\n` + fixed.slice(0, 200000) });
  await hardenSharedRoutines();
  r.renamed = renamed;
  res.json(r);
}));

app.get('/api/export', student, wrap(async (req, res) => {
  const db = String(req.query.db || '');
  await needDbAccess(req.user, db);
  sendSql(res, `${db}.sql`, await dumpDatabase(db));
}));

app.post('/api/createdb', student, wrap(async (req, res) => {
  const suffix = String(req.body.name || '').trim().toLowerCase();
  if (!/^[a-z0-9_]{1,40}$/.test(suffix)) return res.status(400).json({ error: 'Name nur aus a–z, 0–9 und _ (max. 40 Zeichen).' });
  const db = `${req.user.username}_${suffix}`;
  const qe = await quotaError(req.user, null, null, { createsDb: true });
  if (qe) return res.status(400).json({ error: qe });
  const r = await runScript(req.user, null, `CREATE DATABASE \`${db}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
  if (r.error) return res.status(400).json({ error: r.error.message });
  res.json({ ok: true, db });
}));

app.post('/api/dropdb', student, wrap(async (req, res) => {
  const db = String(req.body.db || '');
  if (await dbAccess(req.user, db) === 'shared') return res.status(400).json({ error: 'Diese Datenbank gehört jemand anderem. Du kannst das Team nur verlassen.' });
  needOwnDb(req.user, db);
  const members = await dbUsers(db);
  await sus.dropOneDb(req.user, db);
  await logInfo(req.user.id, db, `-- [Datenbank gelöscht: ${db}]`, 'Datenbank gelöscht');
  for (const id of members) live.toUser(id, 'dbchange', { db: null, by: req.user.username });
  live.toUser(req.user.id, 'shares', {});
  await recheckLive(members);
  res.json({ ok: true });
}));

app.post('/api/reset', student, wrap(async (req, res) => {
  await sus.resetStudent(req.user);
  await adminPool.query(`INSERT INTO ${M}.query_log (user_id, db_name, sql_text, ok, info) VALUES (?,?,?,1,?)`,
    [req.user.id, null, '-- [Alles zurückgesetzt]', 'Alle Datenbanken zurückgesetzt']);
  res.json({ ok: true, defaultDb: sus.defaultDb(req.user.username) });
}));

app.get('/api/templates', anyUser, (req, res) => res.json(TEMPLATES.filter(t => !t.hidden || req.query.all === '1')
  .map(t => ({ id: t.id, title: t.title, description: t.description, icon: t.icon || 'db', tags: t.tags || [], hidden: !!t.hidden }))));

async function loadTemplate(user, id) {
  const t = TEMPLATES.find(x => x.id === id);
  if (!t) { const e = new Error('Unbekannte Beispiel-Datenbank'); e.status = 404; throw e; }
  const db = `${user.username}_${t.id}`;
  await sus.dropOneDb(user, db, { keepShares: true });
  const sql = `CREATE DATABASE \`${db}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;\nUSE \`${db}\`;\n` +
    fs.readFileSync(path.join(__dirname, 'templates', t.file), 'utf8');
  const r = await runScript(user, null, sql, { quiet: true, logText: `-- [Beispiel-Datenbank geladen: ${t.title} -> ${db}]` });
  return { db, error: r.error };
}

app.post('/api/templates/load', student, wrap(async (req, res) => {
  // Neu laden einer vorhandenen Beispiel-Datenbank ersetzt sie nur – das ist immer erlaubt.
  const tdb = `${req.user.username}_${String(req.body.id || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 40)}`;
  const qe = (await dbExists(tdb)) ? null : await quotaError(req.user, null, null, { createsDb: true });
  if (qe) return res.status(400).json({ error: qe });
  const r = await loadTemplate(req.user, String(req.body.id || ''));
  if (r.error) return res.status(500).json({ error: r.error.message });
  res.json({ ok: true, db: r.db });
}));

app.get('/api/count', student, wrap(async (req, res) => {
  const db = String(req.query.db || ''), table = String(req.query.table || '');
  await needDbAccess(req.user, db);
  const [ok] = await adminPool.query(`SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND TABLE_TYPE = 'BASE TABLE'`, [db, table]);
  if (!ok[0].n) return res.json({ exists: false, count: 0 });
  // Mit dem Konto der SuS zaehlen, NICHT als root (siehe queryAs)
  const set = await queryAs(req.user, db, `SELECT COUNT(*) FROM \`${db}\`.\`${table.replace(/`/g, '``')}\``, 1);
  res.json({ exists: true, count: Number(set.rows[0][0]) });
}));

app.get('/api/history', student, wrap(async (req, res) => {
  // Suche: q (Text im SQL), db (Datenbank), status (ok|err); ohne Filter die letzten 100
  const where = ['user_id = ?'], args = [req.user.id];
  const q = String(req.query.q || '').trim().slice(0, 200);
  if (q) { where.push("sql_text LIKE ? ESCAPE '!'"); args.push('%' + q.replace(/[!%_]/g, m => '!' + m) + '%'); }
  const db = String(req.query.db || '').slice(0, 64);
  if (db) { where.push('db_name = ?'); args.push(db); }
  if (req.query.status === 'ok') where.push('ok = 1');
  if (req.query.status === 'err') where.push('ok = 0');
  const limit = (q || db || req.query.status) ? 300 : 100;
  const [rows] = await adminPool.query(
    `SELECT id, db_name, LEFT(sql_text, 4000) AS sql_text, ok, info, duration_ms, created_at, src_typed, src_pasted, src_app, src_team, paste_events FROM ${M}.query_log
      WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT ${limit}`, args);
  res.json(rows);
}));
app.get('/api/history/dbs', student, wrap(async (req, res) => {
  const [rows] = await adminPool.query(`SELECT db_name, COUNT(*) AS n FROM ${M}.query_log WHERE user_id = ? AND db_name IS NOT NULL AND db_name <> '' GROUP BY db_name ORDER BY db_name`, [req.user.id]);
  res.json(rows);
}));

// ---------------------------------------------------------------- Live-Verbindung (Server-Sent Events)
app.get('/api/events', anyUser, (req, res) => live.connect(req, res, req.user));

app.post('/api/live/sub', anyUser, wrap(async (req, res) => {
  const ids = (Array.isArray(req.body.docs) ? req.body.docs : []).slice(0, 60).map(Number).filter(Number.isInteger);
  const ok = [];
  for (const id of ids) { const d = await docRow(id); if (d && await canReadDoc(req.user, d)) ok.push(id); }
  const c = live.clientUser(String(req.body.conn || ''));
  if (!c || c.id !== req.user.id) return res.status(400).json({ error: 'Verbindung unbekannt' });
  live.subscribe(String(req.body.conn), ok);
  res.json({ docs: ok });
}));

app.post('/api/live/cursor', anyUser, (req, res) => {
  const c = live.clientUser(String(req.body.conn || ''));
  if (c && c.id === req.user.id) {
    const n = v => (Number.isInteger(v) && v >= 0 && v <= 300000 ? v : 0);
    live.cursor(String(req.body.conn), Number(req.body.doc), { index: n(req.body.index), head: n(req.body.head), rev: n(req.body.rev) });
  }
  res.json({ ok: true });
});

// ---------------------------------------------------------------- Editor-Dokumente (Tabs)
async function docRow(id) {
  const [r] = await adminPool.query(`SELECT d.*, u.username AS owner_username, u.vorname AS owner_vorname, u.role AS owner_role FROM ${M}.docs d JOIN ${M}.users u ON u.id = d.owner_id WHERE d.id = ?`, [Number(id)]);
  return r[0] || null;
}
async function canEditDoc(user, d) {
  if (d.owner_id === user.id) return true;
  return !!(d.shared && d.db_name && await dbAccess(user, d.db_name));
}
// Lehrkraefte duerfen die Tabs von SuS einsehen (nicht die von anderen Lehrkraeften/Admin), der Admin alle.
async function canReadDoc(user, d) {
  if (user.role === 'admin' || (auth.isStaff(user) && d.owner_role === 'student')) return true;
  return canEditDoc(user, d);
}
async function needDoc(user, id, edit) {
  const d = await docRow(id);
  if (!d || !(await (edit ? canEditDoc(user, d) : canReadDoc(user, d)))) { const e = new Error('Dokument nicht gefunden'); e.status = 404; throw e; }
  return d;
}
function docJson(d, st, userId) {
  if (st) live.updateMeta(d.id, { name: d.name, dbName: d.db_name, shared: !!d.shared }); // DB ist massgeblich fuer Metadaten
  return { id: d.id, name: d.name, db: d.db_name, shared: !!d.shared, position: d.position,
    owner: { username: d.owner_username, vorname: d.owner_vorname }, mine: d.owner_id === userId,
    text: st ? st.text : d.content, rev: st ? st.rev : d.rev, updated_at: d.updated_at };
}
async function docMembers(d) { return d.shared && d.db_name ? dbUsers(d.db_name) : [d.owner_id]; }
async function notifyDocList(d) { for (const id of await docMembers(d)) live.toUser(id, 'docs', { doc: d.id }); }
// Nach Rechte-Aenderungen (Team verlassen, Tab nicht mehr geteilt, DB geloescht) die Live-Abos pruefen,
// damit Aenderungen/Cursor fremder Tabs nicht weiter an Konten ohne Zugriff gehen.
async function recheckLive(userIds) {
  for (const uid of new Set(userIds)) {
    const [u] = await adminPool.query(`SELECT * FROM ${M}.users WHERE id = ?`, [uid]);
    if (!u[0]) continue;
    await live.revalidate(uid, async id => { const d = await docRow(id); return !!d && await canReadDoc(u[0], d); });
  }
}

app.get('/api/docs', student, wrap(async (req, res) => {
  const [rows] = await adminPool.query(
    `SELECT d.*, u.username AS owner_username, u.vorname AS owner_vorname FROM ${M}.docs d JOIN ${M}.users u ON u.id = d.owner_id
      WHERE d.owner_id = ?
         OR (d.shared = 1 AND d.db_name IN (SELECT db_name FROM ${M}.shares WHERE member_id = ? AND status = 'accepted'))
         OR (d.shared = 1 AND d.db_name LIKE ?)
      ORDER BY d.position, d.id`, [req.user.id, req.user.id, req.user.username + '\\_%']);
  res.json(rows.map(d => docJson(d, live.peek(d.id), req.user.id)));
}));

app.post('/api/docs', student, wrap(async (req, res) => {
  const name = String(req.body.name || 'Abfrage').trim().slice(0, 40) || 'Abfrage';
  const text = String(req.body.text || '').slice(0, 200000);
  const db = req.body.db ? String(req.body.db) : null;
  const shared = !!req.body.shared;
  if (db && !(await dbAccess(req.user, db))) return res.status(403).json({ error: 'Kein Zugriff auf diese Datenbank.' });
  if (shared && !db) return res.status(400).json({ error: 'Ein gemeinsamer Tab braucht eine Datenbank.' });
  const [[c]] = await adminPool.query(`SELECT COUNT(*) AS n FROM ${M}.docs WHERE owner_id = ?`, [req.user.id]);
  if (c.n >= 30) return res.status(400).json({ error: 'Du hast schon 30 Tabs. Bitte schließe zuerst welche.' });
  const [r] = await adminPool.query(`INSERT INTO ${M}.docs (owner_id, name, db_name, shared, content, authorship, position) VALUES (?,?,?,?,?,?,?)`,
    [req.user.id, name, db, shared ? 1 : 0, text, live.attrEncode(new Array(text.length).fill(req.user.id)), Date.now() % 2000000000]);
  const d = await docRow(r.insertId);
  await notifyDocList(d);
  res.json(docJson(d, null, req.user.id));
}));

app.get('/api/docs/:id', anyUser, wrap(async (req, res) => {
  const d = await needDoc(req.user, req.params.id, false);
  const st = await live.loadDoc(d.id);
  const j = docJson(d, st, req.user.id);
  j.authorship = live.attrEncode(st.attr);
  j.users = await userMap([...new Set(st.attr)]);
  res.json(j);
}));

app.post('/api/docs/:id/meta', student, wrap(async (req, res) => {
  const d = await needDoc(req.user, req.params.id, true);
  const st = await live.loadDoc(d.id);
  const meta = {};
  if (req.body.name !== undefined) { const n = String(req.body.name).trim().slice(0, 40); if (n) meta.name = n; }
  if (req.body.db !== undefined && !st.shared) {
    const db = req.body.db ? String(req.body.db) : null;
    if (db && !(await dbAccess(req.user, db))) return res.status(403).json({ error: 'Kein Zugriff' });
    if (d.owner_id === req.user.id) meta.dbName = db;
  }
  if (req.body.shared !== undefined && d.owner_id === req.user.id) {
    const sh = !!req.body.shared;
    if (sh && !(st.dbName && await dbAccess(req.user, st.dbName))) return res.status(400).json({ error: 'Erst eine Datenbank wählen.' });
    meta.shared = sh;
  }
  if (!Object.keys(meta).length) return res.json({ ok: true });
  const before = { ...d };
  live.updateMeta(d.id, meta);
  await adminPool.query(`UPDATE ${M}.docs SET name = ?, db_name = ?, shared = ? WHERE id = ?`, [st.name, st.dbName, st.shared ? 1 : 0, d.id]);
  await notifyDocList(before);
  if (st.shared) await notifyDocList({ ...d, shared: 1, db_name: st.dbName });
  if (before.shared && !st.shared) await recheckLive(await docMembers(before));
  live.toDoc(d.id, 'meta', { doc: d.id, name: st.name, db: st.dbName, shared: st.shared });
  res.json({ ok: true });
}));

app.post('/api/docs/:id/delete', student, wrap(async (req, res) => {
  const d = await needDoc(req.user, req.params.id, true);
  if (d.owner_id !== req.user.id) return res.status(403).json({ error: 'Nur wer den Tab angelegt hat, kann ihn löschen.' });
  live.forget(d.id);
  await adminPool.query(`DELETE FROM ${M}.docs WHERE id = ?`, [d.id]);
  await notifyDocList(d);
  res.json({ ok: true });
}));

app.post('/api/docs/order', student, wrap(async (req, res) => {
  const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).slice(0, 100).map(Number);
  for (let i = 0; i < ids.length; i++) await adminPool.query(`UPDATE ${M}.docs SET position = ? WHERE id = ? AND owner_id = ?`, [i, ids[i], req.user.id]);
  res.json({ ok: true });
}));

app.post('/api/docs/:id/op', student, wrap(async (req, res) => {
  const d = await needDoc(req.user, req.params.id, true);
  const st = await live.loadDoc(d.id);
  // ab hier synchron: Reihenfolge der Operationen ist dadurch eindeutig
  const rev = live.applyOp(st, req.user, Number(req.body.rev), req.body.op, String(req.body.cid || '').slice(0, 60), String(req.body.src || 'typed'));
  res.json({ ok: true, rev });
}));

app.get('/api/docs/:id/since', anyUser, wrap(async (req, res) => {
  const d = await needDoc(req.user, req.params.id, false);
  const st = await live.loadDoc(d.id);
  const ops = live.since(st, Number(req.query.rev));
  if (ops) return res.json({ ops });
  res.json({ resync: true, text: st.text, rev: st.rev });
}));

// ---- Versionen eines Tabs
async function userMap(ids) {
  ids = ids.filter(x => x);
  if (!ids.length) return {};
  const [r] = await adminPool.query(`SELECT id, username, vorname FROM ${M}.users WHERE id IN (?)`, [ids]);
  const m = {}; for (const u of r) m[u.id] = { username: u.username, vorname: u.vorname }; return m;
}
app.get('/api/docs/:id/versions', anyUser, wrap(async (req, res) => {
  const d = await needDoc(req.user, req.params.id, false);
  const [rows] = await adminPool.query(
    `SELECT v.id, v.rev, v.reason, v.authors, v.created_by, v.created_at, CHAR_LENGTH(v.content) AS len FROM ${M}.doc_versions v WHERE v.doc_id = ? ORDER BY v.id DESC LIMIT 300`, [d.id]);
  const ids = new Set();
  for (const r of rows) { r.authors = (() => { try { return JSON.parse(r.authors || '[]'); } catch (_) { return []; } })(); r.authors.forEach(a => ids.add(a)); if (r.created_by) ids.add(r.created_by); }
  res.json({ versions: rows, users: await userMap([...ids]) });
}));
app.get('/api/docs/:id/versions/:vid', anyUser, wrap(async (req, res) => {
  const d = await needDoc(req.user, req.params.id, false);
  const [r] = await adminPool.query(`SELECT * FROM ${M}.doc_versions WHERE id = ? AND doc_id = ?`, [Number(req.params.vid), d.id]);
  if (!r[0]) return res.status(404).json({ error: 'Version nicht gefunden' });
  const attr = live.attrDecode(r[0].authorship, r[0].content.length);
  res.json({ id: r[0].id, text: r[0].content, authorship: live.attrEncode(attr), users: await userMap([...new Set(attr)]), created_at: r[0].created_at, reason: r[0].reason });
}));
app.post('/api/docs/:id/versions', student, wrap(async (req, res) => {
  const d = await needDoc(req.user, req.params.id, true);
  const st = await live.loadDoc(d.id);
  const label = String(req.body.label || '').trim().slice(0, 60);
  const id = await live.snapshot(st, label ? 'Gespeichert: ' + label : 'von Hand gespeichert', req.user.id);
  res.json({ ok: true, id });
}));
app.post('/api/docs/:id/versions/:vid/restore', student, wrap(async (req, res) => {
  const d = await needDoc(req.user, req.params.id, true);
  const st = await live.loadDoc(d.id);
  const [r] = await adminPool.query(`SELECT * FROM ${M}.doc_versions WHERE id = ? AND doc_id = ?`, [Number(req.params.vid), d.id]);
  if (!r[0]) return res.status(404).json({ error: 'Version nicht gefunden' });
  await live.snapshot(st, 'vor dem Wiederherstellen', req.user.id);
  live.replaceText(st, req.user, r[0].content);
  st.attr = live.attrDecode(r[0].authorship, r[0].content.length);
  await live.snapshot(st, `wiederhergestellt (Stand ${r[0].created_at})`, req.user.id);
  res.json({ ok: true, rev: st.rev });
}));

// ---------------------------------------------------------------- Teamarbeit (Einladungen)
app.get('/api/classmates', student, wrap(async (req, res) => {
  const [rows] = await adminPool.query(`SELECT id, username, vorname, gruppe, role FROM ${M}.users WHERE id <> ? ORDER BY role = 'student', gruppe, vorname`, [req.user.id]);
  const online = live.onlineUserIds();
  res.json(rows.map(r => ({ ...r, online: online.has(r.id) })));
}));

app.get('/api/shares', student, wrap(async (req, res) => {
  const [incoming] = await adminPool.query(
    `SELECT s.id, s.db_name, s.created_at, u.username, u.vorname FROM ${M}.shares s JOIN ${M}.users u ON u.id = s.owner_id
      WHERE s.member_id = ? AND s.status = 'pending' ORDER BY s.id DESC`, [req.user.id]);
  const [teams] = await adminPool.query(
    `SELECT s.id, s.db_name, s.responded_at, u.username, u.vorname FROM ${M}.shares s JOIN ${M}.users u ON u.id = s.owner_id
      WHERE s.member_id = ? AND s.status = 'accepted' ORDER BY s.db_name`, [req.user.id]);
  const [outgoing] = await adminPool.query(
    `SELECT s.id, s.db_name, s.status, s.created_at, u.username, u.vorname FROM ${M}.shares s JOIN ${M}.users u ON u.id = s.member_id
      WHERE s.owner_id = ? AND s.status IN ('pending','accepted') ORDER BY s.db_name, u.vorname`, [req.user.id]);
  res.json({ incoming, teams, outgoing });
}));

app.post('/api/shares/invite', student, wrap(async (req, res) => {
  const db = String(req.body.db || '');
  needOwnDb(req.user, db);
  if (!(await dbExists(db))) return res.status(400).json({ error: 'Die Datenbank gibt es nicht.' });
  const ids = (Array.isArray(req.body.users) ? req.body.users : []).slice(0, 10).map(Number);
  const [[cnt]] = await adminPool.query(`SELECT COUNT(*) AS n FROM ${M}.shares WHERE db_name = ? AND status IN ('pending','accepted')`, [db]);
  if (cnt.n + ids.length > 8) return res.status(400).json({ error: 'Höchstens 8 Teammitglieder pro Datenbank.' });
  const invited = [];
  for (const id of ids) {
    const [u] = await adminPool.query(`SELECT id, username, vorname FROM ${M}.users WHERE id = ? AND id <> ?`, [id, req.user.id]);
    if (!u[0]) continue;
    const [ex] = await adminPool.query(`SELECT id, status FROM ${M}.shares WHERE db_name = ? AND member_id = ?`, [db, id]);
    if (ex[0] && ['pending', 'accepted'].includes(ex[0].status)) continue;
    if (ex[0]) await adminPool.query(`UPDATE ${M}.shares SET status = 'pending', owner_id = ?, created_at = NOW(), responded_at = NULL, ended_at = NULL WHERE id = ?`, [req.user.id, ex[0].id]);
    else await adminPool.query(`INSERT INTO ${M}.shares (db_name, owner_id, member_id) VALUES (?,?,?)`, [db, req.user.id, id]);
    invited.push(u[0]);
    live.toUser(id, 'invite', { db, from: req.user.vorname });
  }
  if (invited.length) await logInfo(req.user.id, db, `-- [Einladung zu ${db}: ${invited.map(u => u.vorname + ' (' + u.username + ')').join(', ')}]`, 'Team: eingeladen');
  // Gemeinsamen Tab anlegen, falls es fuer diese DB noch keinen gibt
  if (req.body.createDoc) {
    const [has] = await adminPool.query(`SELECT id FROM ${M}.docs WHERE db_name = ? AND shared = 1 LIMIT 1`, [db]);
    if (!has[0]) {
      const text = `-- Gemeinsamer Tab für ${db}\n-- Alle im Team sehen hier live, was geschrieben wird.\n\n`;
      await adminPool.query(`INSERT INTO ${M}.docs (owner_id, name, db_name, shared, content, authorship, position) VALUES (?,?,?,?,?,?,?)`,
        [req.user.id, 'Team ' + db.slice(req.user.username.length + 1).slice(0, 30), db, 1, text, live.attrEncode(new Array(text.length).fill(req.user.id)), Date.now() % 2000000000]);
    }
  }
  live.toUser(req.user.id, 'shares', {}); live.toUser(req.user.id, 'docs', {});
  res.json({ ok: true, invited: invited.length });
}));

async function shareRow(id) {
  const [r] = await adminPool.query(`SELECT * FROM ${M}.shares WHERE id = ?`, [Number(id)]);
  if (!r[0]) { const e = new Error('Einladung nicht gefunden'); e.status = 404; throw e; }
  return r[0];
}
app.post('/api/shares/:id/accept', student, wrap(async (req, res) => {
  const s = await shareRow(req.params.id);
  if (s.member_id !== req.user.id || s.status !== 'pending') return res.status(400).json({ error: 'Diese Einladung ist nicht mehr gültig.' });
  if (!(await dbExists(s.db_name))) return res.status(400).json({ error: 'Die Datenbank gibt es nicht mehr.' });
  await sus.grantShare(s.db_name, req.user.db_user);
  await adminPool.query(`UPDATE ${M}.shares SET status = 'accepted', responded_at = NOW() WHERE id = ?`, [s.id]);
  await hardenSharedRoutines();
  await logInfo(req.user.id, s.db_name, `-- [Team beigetreten: ${s.db_name}]`, 'Team: angenommen');
  for (const id of await dbUsers(s.db_name)) { live.toUser(id, 'shares', {}); live.toUser(id, 'docs', {}); }
  res.json({ ok: true, db: s.db_name });
}));
app.post('/api/shares/:id/decline', student, wrap(async (req, res) => {
  const s = await shareRow(req.params.id);
  if (s.member_id !== req.user.id || s.status !== 'pending') return res.status(400).json({ error: 'Diese Einladung ist nicht mehr gültig.' });
  await adminPool.query(`UPDATE ${M}.shares SET status = 'declined', responded_at = NOW() WHERE id = ?`, [s.id]);
  live.toUser(s.owner_id, 'shares', {});
  res.json({ ok: true });
}));
// Eigentuemer entfernt ein Mitglied oder Mitglied verlaesst das Team
app.post('/api/shares/:id/remove', student, wrap(async (req, res) => {
  const s = await shareRow(req.params.id);
  if (s.owner_id !== req.user.id && s.member_id !== req.user.id) return res.status(403).json({ error: 'Nicht erlaubt' });
  if (!['pending', 'accepted'].includes(s.status)) return res.json({ ok: true });
  const notify = await dbUsers(s.db_name);
  const [m] = await adminPool.query(`SELECT db_user, vorname FROM ${M}.users WHERE id = ?`, [s.member_id]);
  if (m[0] && m[0].db_user) await sus.revokeShare(s.db_name, m[0].db_user);
  await adminPool.query(`UPDATE ${M}.shares SET status = 'removed', ended_at = NOW() WHERE id = ?`, [s.id]);
  await logInfo(req.user.id, s.db_name, s.member_id === req.user.id ? `-- [Team verlassen: ${s.db_name}]` : `-- [Aus Team entfernt: ${m[0] ? m[0].vorname : '?'} (${s.db_name})]`, 'Team: beendet');
  for (const id of new Set([...notify, s.member_id])) { live.toUser(id, 'shares', {}); live.toUser(id, 'docs', {}); live.toUser(id, 'dbchange', { db: null }); }
  await recheckLive([s.member_id]);
  res.json({ ok: true });
}));

// ---------------------------------------------------------------- Sicherungspunkte von Datenbanken
async function snapshotDb(user, db, label) {
  // Tabellen + Daten als SQL; Sichten, Routinen und Trigger getrennt mit ihrem DEFINER (siehe lib/dump.js)
  const dump = await dumpDatabase(db, { withCreateDb: false, skipObjects: true, maxDataBytes: 24 * 1024 * 1024 });
  const objects = JSON.stringify(await dumpObjects(db));
  if (Buffer.byteLength(dump) + Buffer.byteLength(objects) > 8 * 1024 * 1024) { const e = new Error('Die Datenbank ist für einen Sicherungspunkt zu groß (max. 8 MB).'); e.status = 400; throw e; }
  const [[t]] = await adminPool.query('SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [db]);
  const gz = zlib.gzipSync(dump);
  const [r] = await adminPool.query(`INSERT INTO ${M}.db_snapshots (db_name, label, dump, objects, bytes, tables, created_by) VALUES (?,?,?,?,?,?,?)`,
    [db, label, gz, zlib.gzipSync(objects), Buffer.byteLength(dump), t.n, user.id]);
  await adminPool.query(`DELETE FROM ${M}.db_snapshots WHERE db_name = ? AND id < (SELECT MIN(id) FROM (SELECT id FROM ${M}.db_snapshots WHERE db_name = ? ORDER BY id DESC LIMIT 20) x)`, [db, db]);
  return r.insertId;
}
app.get('/api/snapshots', student, wrap(async (req, res) => {
  const db = String(req.query.db || '');
  await needDbAccess(req.user, db);
  const [rows] = await adminPool.query(
    `SELECT s.id, s.label, s.bytes, s.tables, s.created_at, u.username, u.vorname FROM ${M}.db_snapshots s LEFT JOIN ${M}.users u ON u.id = s.created_by
      WHERE s.db_name = ? ORDER BY s.id DESC`, [db]);
  res.json(rows);
}));
app.post('/api/snapshots', student, wrap(async (req, res) => {
  const db = String(req.body.db || '');
  await needDbAccess(req.user, db);
  const label = String(req.body.label || '').trim().slice(0, 100) || null;
  const id = await snapshotDb(req.user, db, label);
  await logInfo(req.user.id, db, `-- [Sicherungspunkt angelegt: ${label || 'ohne Namen'}]`, 'Sicherungspunkt');
  await notifyDb(db, 'snapshots', { db });
  res.json({ ok: true, id });
}));
app.post('/api/snapshots/:id/restore', student, wrap(async (req, res) => {
  const [r] = await adminPool.query(`SELECT * FROM ${M}.db_snapshots WHERE id = ?`, [Number(req.params.id)]);
  if (!r[0]) return res.status(404).json({ error: 'Sicherungspunkt nicht gefunden' });
  const db = r[0].db_name;
  await needDbAccess(req.user, db);
  if (await dbExists(db)) await snapshotDb(req.user, db, 'automatisch: vor dem Wiederherstellen');
  await adminPool.query(`DROP DATABASE IF EXISTS \`${db}\``);
  await adminPool.query(`CREATE DATABASE \`${db}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  const sql = zlib.gunzipSync(r[0].dump).toString('utf8');
  const out = await runScript(req.user, db, sql, { quiet: true, logText: `-- [Sicherungspunkt wiederhergestellt: ${r[0].label || r[0].created_at}]` });
  // Sichten/Routinen/Trigger mit dem Konto ihres urspruenglichen Eigentuemers anlegen (Sicherungspunkte ab 2.1;
  // aeltere Sicherungspunkte enthalten sie noch im SQL-Text oben).
  let warnings = [];
  if (!out.error && r[0].objects) {
    let objs = [];
    try { objs = JSON.parse(zlib.gunzipSync(r[0].objects).toString('utf8')); } catch (_) { warnings.push('Sichten/Routinen/Trigger konnten nicht gelesen werden.'); }
    warnings = warnings.concat(await restoreObjects(db, objs, req.user));
  }
  await hardenSharedRoutines();
  await notifyDb(db, 'dbchange', { db, by: req.user.username, vorname: req.user.vorname });
  await notifyDb(db, 'snapshots', { db });
  if (out.error) return res.status(500).json({ error: out.error.message });
  res.json({ ok: true, warnings });
}));
app.post('/api/snapshots/:id/delete', student, wrap(async (req, res) => {
  const [r] = await adminPool.query(`SELECT * FROM ${M}.db_snapshots WHERE id = ?`, [Number(req.params.id)]);
  if (!r[0]) return res.json({ ok: true });
  await needDbAccess(req.user, r[0].db_name);
  await adminPool.query(`DELETE FROM ${M}.db_snapshots WHERE id = ?`, [r[0].id]);
  await notifyDb(r[0].db_name, 'snapshots', { db: r[0].db_name });
  res.json({ ok: true });
}));

// ---------------------------------------------------------------- Lehrkraft: Teamarbeit
function authorStats(attr, users) {
  const cnt = {}; let total = 0;
  for (const uid of attr) { if (!uid) continue; cnt[uid] = (cnt[uid] || 0) + 1; total++; }
  return Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([uid, n]) => ({ uid: Number(uid), ...(users[uid] || { username: '?', vorname: '?' }), chars: n, pct: total ? Math.round(100 * n / total) : 0 }));
}
async function docsWithStats(where, params) {
  const [rows] = await adminPool.query(
    `SELECT d.id, d.name, d.db_name, d.shared, d.owner_id, d.updated_at, d.content, d.authorship, u.username AS owner_username, u.vorname AS owner_vorname
       FROM ${M}.docs d JOIN ${M}.users u ON u.id = d.owner_id WHERE ${where} ORDER BY d.updated_at DESC`, params);
  const out = [];
  for (const d of rows) {
    const st = await live.loadDoc(d.id);
    const um = await userMap([...new Set(st.attr)]);
    const [[v]] = await adminPool.query(`SELECT COUNT(*) AS n FROM ${M}.doc_versions WHERE doc_id = ?`, [d.id]);
    out.push({ id: d.id, name: st.name, db: st.dbName, shared: st.shared, owner: { username: d.owner_username, vorname: d.owner_vorname },
      updated_at: d.updated_at, chars: st.text.length, versions: Number(v.n), authors: authorStats(st.attr, um), preview: st.text.slice(0, 300) });
  }
  return out;
}
app.get('/api/admin/teams', staff, wrap(async (req, res) => {
  const [shares] = await adminPool.query(
    `SELECT s.id, s.db_name, s.status, s.created_at, s.responded_at, s.ended_at,
            o.id AS owner_id, o.username AS owner_username, o.vorname AS owner_vorname, o.gruppe AS owner_gruppe,
            m.id AS member_id, m.username AS member_username, m.vorname AS member_vorname
       FROM ${M}.shares s JOIN ${M}.users o ON o.id = s.owner_id JOIN ${M}.users m ON m.id = s.member_id
      ORDER BY s.db_name, s.created_at`);
  const dbsNames = [...new Set(shares.map(s => s.db_name))];
  const teams = [];
  const online = live.onlineUserIds();
  for (const db of dbsNames) {
    const list = shares.filter(s => s.db_name === db);
    const [act] = await adminPool.query(
      `SELECT q.user_id, u.username, u.vorname, COUNT(*) AS runs, SUM(q.ok = 0) AS errors, MAX(q.created_at) AS last
         FROM ${M}.query_log q JOIN ${M}.users u ON u.id = q.user_id WHERE q.db_name = ? AND q.sql_text NOT LIKE '-- [%' GROUP BY q.user_id`, [db]);
    teams.push({ db, exists: await dbExists(db), owner: { id: list[0].owner_id, username: list[0].owner_username, vorname: list[0].owner_vorname, gruppe: list[0].owner_gruppe, online: online.has(list[0].owner_id) },
      shares: list.map(s => ({ id: s.id, status: s.status, created_at: s.created_at, responded_at: s.responded_at, ended_at: s.ended_at,
        member: { id: s.member_id, username: s.member_username, vorname: s.member_vorname, online: online.has(s.member_id) } })),
      activity: act.map(a => ({ ...a, runs: Number(a.runs), errors: Number(a.errors) })),
      docs: await docsWithStats('d.shared = 1 AND d.db_name = ?', [db]) });
  }
  res.json({ teams });
}));
app.get('/api/admin/students/:id/docs', staff, wrap(async (req, res) => {
  const u = await loadUserById(req.params.id);
  const own = await docsWithStats('d.owner_id = ?', [u.id]);
  const shared = await docsWithStats(`d.shared = 1 AND d.owner_id <> ? AND d.db_name IN (SELECT db_name FROM ${M}.shares WHERE member_id = ? AND status = 'accepted')`, [u.id, u.id]);
  const [teams] = await adminPool.query(
    `SELECT s.db_name, s.status, s.created_at, s.responded_at, s.ended_at, o.vorname AS owner_vorname, o.username AS owner_username, m.vorname AS member_vorname, m.username AS member_username
       FROM ${M}.shares s JOIN ${M}.users o ON o.id = s.owner_id JOIN ${M}.users m ON m.id = s.member_id
      WHERE s.owner_id = ? OR s.member_id = ? ORDER BY s.created_at DESC`, [u.id, u.id]);
  res.json({ docs: own.concat(shared), teams });
}));
app.get('/api/admin/snapshots', staff, wrap(async (req, res) => {
  // Lehrkraefte sehen nur Sicherungspunkte von SuS-Datenbanken, der Admin alle
  if (req.user.role !== 'admin') {
    const owner = String(req.query.db || '').split('_')[0];
    const [o] = await adminPool.query(`SELECT role FROM ${M}.users WHERE username = ?`, [owner]);
    if (!o[0] || o[0].role !== 'student') return res.status(403).json({ error: 'Keine Berechtigung' });
  }
  const [rows] = await adminPool.query(
    `SELECT s.id, s.db_name, s.label, s.bytes, s.tables, s.created_at, u.vorname FROM ${M}.db_snapshots s LEFT JOIN ${M}.users u ON u.id = s.created_by WHERE s.db_name = ? ORDER BY s.id DESC`, [String(req.query.db || '')]);
  res.json(rows);
}));


// ---------------------------------------------------------------- Admin
app.get('/api/admin/students', staff, wrap(async (req, res) => {
  const [rows] = await adminPool.query(
    `SELECT u.id, u.username, u.vorname, u.gruppe, u.created_at, u.last_login, u.last_activity,
            cb.vorname AS created_by_vorname, cb.username AS created_by_username, cb.role AS created_by_role,
            (SELECT COUNT(*) FROM ${M}.query_log q WHERE q.user_id = u.id) AS queries,
            (SELECT COUNT(*) FROM ${M}.query_log q WHERE q.user_id = u.id AND q.ok = 0) AS errors,
            (SELECT COUNT(DISTINCT s.db_name) FROM ${M}.shares s WHERE (s.owner_id = u.id OR s.member_id = u.id) AND s.status = 'accepted') AS teams,
            (SELECT COUNT(*) FROM ${M}.shares s WHERE s.member_id = u.id AND s.status = 'pending') AS invites
       FROM ${M}.users u LEFT JOIN ${M}.users cb ON cb.id = u.created_by
      WHERE u.role = 'student' ORDER BY u.gruppe, u.vorname, u.username`);
  const online = live.onlineUserIds();
  const [sizes] = await adminPool.query(
    `SELECT s.SCHEMA_NAME AS name, COALESCE(SUM(t.DATA_LENGTH + t.INDEX_LENGTH),0) AS bytes, COUNT(t.TABLE_NAME) AS tables
       FROM information_schema.SCHEMATA s LEFT JOIN information_schema.TABLES t ON t.TABLE_SCHEMA = s.SCHEMA_NAME
      GROUP BY s.SCHEMA_NAME`);
  res.json(rows.map(r => {
    const mine = sizes.filter(s => sus.ownsDb(r.username, s.name));
    return { ...r, queries: Number(r.queries), errors: Number(r.errors), teams: Number(r.teams), invites: Number(r.invites), online: online.has(r.id), dbs: mine.length,
      tables: mine.reduce((a, s) => a + Number(s.tables), 0), bytes: mine.reduce((a, s) => a + Number(s.bytes), 0) };
  }));
}));

app.post('/api/admin/students', staff, wrap(async (req, res) => {
  const list = Array.isArray(req.body.students) ? req.body.students : [];
  if (!list.length || list.length > 200) return res.status(400).json({ error: 'Bitte 1 bis 200 Namen angeben.' });
  const created = [];
  for (const s of list) {
    if (!s || !String(s.vorname || '').trim()) continue;
    created.push(await sus.createStudent(s.vorname, s.gruppe, req.user.id));
  }
  res.json({ created });
}));

app.get('/api/admin/students/:id', staff, wrap(async (req, res) => {
  const u = await loadUserById(req.params.id);
  const dbs = await sus.listStudentDbs(u.username);
  for (const d of dbs) d.tables = await schemaOf(d.name);
  const [cb] = u.created_by ? await adminPool.query(`SELECT vorname, username, role FROM ${M}.users WHERE id = ?`, [u.created_by]) : [[]];
  res.json({ user: { id: u.id, username: u.username, vorname: u.vorname, gruppe: u.gruppe, created_at: u.created_at, last_login: u.last_login, last_activity: u.last_activity,
    created_by: cb[0] || null, online: live.onlineUserIds().has(u.id) }, dbs });
}));

app.get('/api/admin/students/:id/history', staff, wrap(async (req, res) => {
  const u = await loadUserById(req.params.id);
  const offset = Math.max(0, parseInt(req.query.offset || '0', 10) || 0);
  const onlyErrors = req.query.errors === '1';
  // nur eingefuegt: mindestens die Haelfte der Zeichen stammt aus der Zwischenablage
  const onlyPasted = req.query.pasted === '1';
  const [rows] = await adminPool.query(
    `SELECT id, db_name, sql_text, ok, info, duration_ms, created_at, src_typed, src_pasted, src_app, src_team, paste_events FROM ${M}.query_log
      WHERE user_id = ? ${onlyErrors ? 'AND ok = 0' : ''}
        ${onlyPasted ? 'AND src_pasted > 0 AND 2 * src_pasted >= COALESCE(src_typed,0) + src_pasted + COALESCE(src_app,0) + COALESCE(src_team,0)' : ''}
      ORDER BY id DESC LIMIT 100 OFFSET ?`, [u.id, offset]);
  res.json(rows);
}));

app.get('/api/admin/students/:id/table', staff, wrap(async (req, res) => {
  const u = await loadUserById(req.params.id);
  const db = String(req.query.db || ''), table = String(req.query.table || '');
  if (!sus.ownsDb(u.username, db)) return res.status(400).json({ error: 'Ungültige Datenbank' });
  const [ok] = await adminPool.query('SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [db, table]);
  if (!ok[0].n) return res.status(404).json({ error: 'Tabelle nicht gefunden' });
  // Mit dem Konto der SuS lesen, nicht als root (Sichten/Funktionen koennten sonst mit root-Rechten laufen)
  const set = await queryAs(u, db, `SELECT * FROM \`${db}\`.\`${table.replace(/`/g, '``')}\` LIMIT 200`, 200);
  res.json({ columns: set.columns, rows: set.rows });
}));

app.get('/api/admin/students/:id/export', staff, wrap(async (req, res) => {
  const u = await loadUserById(req.params.id);
  const db = String(req.query.db || '');
  if (!sus.ownsDb(u.username, db)) return res.status(400).json({ error: 'Ungültige Datenbank' });
  sendSql(res, `${db}.sql`, await dumpDatabase(db));
}));

app.post('/api/admin/students/:id/run', staff, wrap(async (req, res) => {
  const u = await loadUserById(req.params.id);
  const db = req.body.db ? String(req.body.db) : null;
  if (db && !sus.ownsDb(u.username, db)) return res.status(400).json({ error: 'Ungültige Datenbank' });
  // Lehrkraft fuehrt SQL im Kontext der SuS aus (gleiche Rechte), wird nicht im SuS-Verlauf protokolliert.
  res.json(await runScript(u, db, String(req.body.sql || ''), { noLog: true }));
}));

app.post('/api/admin/students/:id/password', staff, wrap(async (req, res) => {
  const u = await loadUserById(req.params.id);
  res.json({ password: await sus.resetPassword(u.id), username: u.username });
}));

app.post('/api/admin/students/:id/reset', staff, wrap(async (req, res) => {
  const u = await loadUserById(req.params.id);
  await sus.resetStudent(u);
  await adminPool.query(`INSERT INTO ${M}.query_log (user_id, db_name, sql_text, ok, info) VALUES (?,?,?,1,?)`,
    [u.id, null, '-- [Von der Lehrkraft zurückgesetzt]', 'Zurückgesetzt durch Lehrkraft']);
  res.json({ ok: true });
}));

app.post('/api/admin/students/:id/template', staff, wrap(async (req, res) => {
  const u = await loadUserById(req.params.id);
  const r = await loadTemplate(u, String(req.body.id || ''));
  if (r.error) return res.status(500).json({ error: r.error.message });
  res.json({ ok: true, db: r.db });
}));

app.post('/api/admin/students/:id/update', staff, wrap(async (req, res) => {
  const u = await loadUserById(req.params.id);
  const vorname = String(req.body.vorname || u.vorname).trim().slice(0, 100) || u.vorname;
  const gruppe = req.body.gruppe === undefined ? u.gruppe : (String(req.body.gruppe).trim().slice(0, 100) || null);
  await adminPool.query(`UPDATE ${M}.users SET vorname = ?, gruppe = ? WHERE id = ?`, [vorname, gruppe, u.id]);
  res.json({ ok: true });
}));

app.post('/api/admin/students/:id/dropdb', staff, wrap(async (req, res) => {
  const u = await loadUserById(req.params.id);
  const db = String(req.body.db || '');
  await sus.dropOneDb(u, db);
  await adminPool.query(`INSERT INTO ${M}.query_log (user_id, db_name, sql_text, ok, info) VALUES (?,?,?,1,?)`,
    [u.id, db, `-- [Datenbank von der Lehrkraft gelöscht: ${db}]`, 'Datenbank gelöscht (Lehrkraft)']);
  res.json({ ok: true });
}));

app.post('/api/admin/students/:id/delete', staff, wrap(async (req, res) => {
  const u = await loadUserById(req.params.id);
  await sus.deleteStudent(u);
  res.json({ ok: true });
}));

app.get('/api/admin/feed', staff, wrap(async (req, res) => {
  const [rows] = await adminPool.query(
    `SELECT q.id, q.user_id, u.username, u.vorname, u.gruppe, q.db_name, LEFT(q.sql_text, 2000) AS sql_text, q.ok, q.info, q.created_at,
            q.src_typed, q.src_pasted, q.src_app, q.src_team, q.paste_events
       FROM ${M}.query_log q JOIN ${M}.users u ON u.id = q.user_id WHERE u.role = 'student' ORDER BY q.id DESC LIMIT 150`);
  res.json(rows);
}));

// ---------------------------------------------------------------- Admin: Lehrkraft-Konten (nur Admin)
async function loadTeacherById(id) {
  const [r] = await adminPool.query(`SELECT * FROM ${M}.users WHERE id = ? AND role = 'teacher'`, [Number(id)]);
  if (!r[0]) { const e = new Error('Lehrkraft nicht gefunden'); e.status = 404; throw e; }
  return r[0];
}
app.get('/api/admin/teachers', admin, wrap(async (req, res) => {
  const [rows] = await adminPool.query(
    `SELECT u.id, u.username, u.vorname, u.kuerzel, u.created_at, u.last_login, u.last_activity,
            cb.vorname AS created_by_vorname, cb.username AS created_by_username,
            (SELECT COUNT(*) FROM ${M}.users x WHERE x.created_by = u.id AND x.role = 'student') AS students
       FROM ${M}.users u LEFT JOIN ${M}.users cb ON cb.id = u.created_by
      WHERE u.role = 'teacher' ORDER BY u.vorname, u.username`);
  const online = live.onlineUserIds();
  res.json(rows.map(r => ({ ...r, students: Number(r.students), online: online.has(r.id) })));
}));
app.post('/api/admin/teachers', admin, wrap(async (req, res) => {
  const vorname = String(req.body.vorname || '').trim();
  if (!vorname) return res.status(400).json({ error: 'Bitte einen Vornamen angeben.' });
  res.json({ created: await sus.createTeacher(vorname, req.body.kuerzel, req.user.id) });
}));
app.post('/api/admin/teachers/:id/update', admin, wrap(async (req, res) => {
  const u = await loadTeacherById(req.params.id);
  const vorname = String(req.body.vorname || u.vorname).trim().slice(0, 100) || u.vorname;
  const kuerzel = req.body.kuerzel === undefined ? u.kuerzel : (String(req.body.kuerzel).trim().slice(0, 100) || null);
  await adminPool.query(`UPDATE ${M}.users SET vorname = ?, kuerzel = ? WHERE id = ?`, [vorname, kuerzel, u.id]);
  res.json({ ok: true });
}));
app.post('/api/admin/teachers/:id/password', admin, wrap(async (req, res) => {
  const u = await loadTeacherById(req.params.id);
  res.json({ password: await sus.resetPassword(u.id, true), username: u.username });
}));
app.post('/api/admin/teachers/:id/delete', admin, wrap(async (req, res) => {
  const u = await loadTeacherById(req.params.id);
  await sus.deleteAccount(u);
  res.json({ ok: true });
}));

// ---------------------------------------------------------------- Statische Dateien
app.use('/vendor/codemirror', express.static(path.join(__dirname, 'node_modules', 'codemirror'), { maxAge: '7d' }));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
app.get('/healthz', (req, res) => res.send('ok'));

app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Die Anfrage ist zu groß.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Ungültige Anfrage.' });
  // Interne Datenbankfehler (root-Verbindung) nicht nach aussen geben – sie stehen im Log.
  const internalSql = status >= 500 && (err.sqlMessage || /^ER_|^PROTOCOL_|^ECONN/.test(String(err.code || '')));
  res.status(status).json({ error: status >= 500 ? 'Interner Fehler' + (internalSql ? '.' : ': ' + err.message) : err.message });
});

(async () => {
  await initMeta();
  const pw = await sus.ensureAdmin();
  if (pw) {
    console.log('==================================================');
    console.log(`Admin-Konto angelegt: Benutzer "${config.adminUser}", Passwort: ${pw}`);
    console.log('==================================================');
  }
  await sus.repairAccounts();
  app.listen(config.port, () => console.log(`SQL-Labor ${VERSION} läuft auf Port ${config.port}`));
  const bye = async () => { await live.flushAll(); process.exit(0); };
  process.on('SIGTERM', bye); process.on('SIGINT', bye);
})().catch(e => { console.error(e); process.exit(1); });

module.exports = { studentConnection };
