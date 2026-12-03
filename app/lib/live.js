'use strict';
// Live-Funktionen: Server-Sent Events, gemeinsame Editor-Dokumente (Operational Transformation),
// Anwesenheit, Cursor und Versionsgeschichte mit Urheberschaft pro Zeichen.
const crypto = require('crypto');
const { TextOp } = require('../public/js/ot');
const { adminPool, M } = require('./db');

const MAX_DOC = 200000;          // Zeichen pro Dokument
const HIST_KEEP = 800;           // Operationen im Speicher (fuer Nachholen nach Verbindungsabbruch)
const HIST_CHARS = 1000000;      // ... aber hoechstens so viele eingefuegte Zeichen (Speicherschutz)
const VERSION_EVERY_MS = 3 * 60 * 1000;
const MAX_VERSIONS = 300;

// ---------------------------------------------------------------- Verbindungen
const clients = new Map(); // conn -> { id, user, res, docs:Set }

function sse(res, event, data) {
  try { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); } catch (_) { /* Verbindung weg */ }
}
function connect(req, res, user) {
  const own = [...clients.values()].filter(c => c.user.id === user.id);
  if (own.length >= 12) { try { own[0].res.end(); } catch (_) { /* egal */ } dropClient(own[0].id); }
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 2000\n\n');
  const id = crypto.randomBytes(9).toString('base64url');
  const c = { id, user: { id: user.id, username: user.username, vorname: user.vorname, role: user.role }, res, docs: new Set() };
  clients.set(id, c);
  sse(res, 'hello', { conn: id });
  const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (_) { /* egal */ } }, 20000);
  req.on('close', () => { clearInterval(ping); dropClient(id); });
  broadcastOnline();
}
function dropClient(id) {
  const c = clients.get(id); if (!c) return;
  clients.delete(id);
  for (const d of c.docs) presence(d);
  broadcastOnline();
}
function toUser(userId, event, data) { for (const c of clients.values()) if (c.user.id === userId) sse(c.res, event, data); }
function toDoc(docId, event, data, exceptConn) { for (const c of clients.values()) if (c.docs.has(docId) && c.id !== exceptConn) sse(c.res, event, data); }
function onlineUserIds() { return new Set([...clients.values()].map(c => c.user.id)); }
let onlineTimer = null;
function broadcastOnline() {
  clearTimeout(onlineTimer);
  onlineTimer = setTimeout(() => {
    const ids = [...onlineUserIds()];
    for (const c of clients.values()) sse(c.res, 'online', { users: ids });
  }, 300);
}
function presence(docId) {
  const users = [];
  for (const c of clients.values()) {
    if (!c.docs.has(docId)) continue;
    if (!users.some(u => u.username === c.user.username)) users.push({ id: c.user.id, username: c.user.username, vorname: c.user.vorname, role: c.user.role });
  }
  toDoc(docId, 'presence', { doc: docId, users });
}

// ---------------------------------------------------------------- Urheberschaft (Lauflaengen-kodiert)
function attrDecode(json, len) {
  let arr = [];
  try { for (const [uid, n] of JSON.parse(json || '[]')) for (let i = 0; i < n; i++) arr.push(uid); } catch (_) { arr = []; }
  if (arr.length !== len) arr = new Array(len).fill(0);
  return arr;
}
function attrEncode(arr) {
  const out = [];
  for (const v of arr) { const l = out[out.length - 1]; if (l && l[0] === v) l[1]++; else out.push([v, 1]); }
  return JSON.stringify(out);
}
function attrApply(arr, op, uid) {
  const out = []; let i = 0;
  for (const o of op.ops) {
    if (typeof o === 'string') for (let k = 0; k < o.length; k++) out.push(uid);
    else if (o > 0) { for (let k = 0; k < o; k++) out.push(arr[i + k]); i += o; }
    else i -= o;
  }
  return out;
}

// ---------------------------------------------------------------- Dokumente
const docs = new Map();     // id -> state
const loading = new Map();

async function loadDoc(id) {
  id = Number(id);
  if (docs.has(id)) return docs.get(id);
  if (loading.has(id)) return loading.get(id);
  const p = (async () => {
    const [r] = await adminPool.query(`SELECT * FROM ${M}.docs WHERE id = ?`, [id]);
    if (!r[0]) return null;
    const d = r[0];
    const st = {
      id, ownerId: d.owner_id, name: d.name, dbName: d.db_name, shared: !!d.shared,
      text: d.content, attr: attrDecode(d.authorship, d.content.length), rev: d.rev,
      hist: [], histBase: d.rev, histChars: 0, dirty: false, timer: null,
      versionAt: Date.now(), versionText: d.content, contributors: new Set(),
    };
    const [v] = await adminPool.query(`SELECT content, created_at FROM ${M}.doc_versions WHERE doc_id = ? ORDER BY id DESC LIMIT 1`, [id]);
    if (v[0]) st.versionText = v[0].content;
    docs.set(id, st);
    return st;
  })();
  loading.set(id, p);
  try { return await p; } finally { loading.delete(id); }
}
function peek(id) { return docs.get(Number(id)) || null; }
function forget(id) { const st = docs.get(Number(id)); if (st) clearTimeout(st.timer); docs.delete(Number(id)); }
function updateMeta(id, meta) {
  const st = docs.get(Number(id)); if (!st) return;
  if ('name' in meta) st.name = meta.name;
  if ('dbName' in meta) st.dbName = meta.dbName;
  if ('shared' in meta) st.shared = meta.shared;
}

function scheduleSave(st) {
  st.dirty = true;
  clearTimeout(st.timer);
  st.timer = setTimeout(() => save(st).catch(e => console.error('Speichern fehlgeschlagen', e.message)), 1500);
}
async function save(st) {
  if (!st.dirty) return;
  st.dirty = false;
  await adminPool.query(`UPDATE ${M}.docs SET content = ?, authorship = ?, rev = ?, updated_at = NOW() WHERE id = ?`,
    [st.text, attrEncode(st.attr), st.rev, st.id]);
  if (Date.now() - st.versionAt > VERSION_EVERY_MS) await snapshot(st, 'automatisch', null);
}
async function snapshot(st, reason, userId) {
  if (st.text === st.versionText && reason === 'automatisch') return null;
  const authors = [...st.contributors];
  const [r] = await adminPool.query(`INSERT INTO ${M}.doc_versions (doc_id, rev, content, authorship, authors, reason, created_by) VALUES (?,?,?,?,?,?,?)`,
    [st.id, st.rev, st.text, attrEncode(st.attr), JSON.stringify(authors), reason, userId]);
  st.versionAt = Date.now(); st.versionText = st.text; st.contributors = new Set();
  await adminPool.query(`DELETE FROM ${M}.doc_versions WHERE doc_id = ? AND id < (SELECT MIN(id) FROM (SELECT id FROM ${M}.doc_versions WHERE doc_id = ? ORDER BY id DESC LIMIT ?) x)`,
    [st.id, st.id, MAX_VERSIONS]);
  toDoc(st.id, 'versions', { doc: st.id });
  return r.insertId;
}
async function flushAll() { for (const st of docs.values()) { try { await save(st); } catch (_) { /* egal */ } } }

// Wendet eine Operation eines Clients an. Muss nach dem Laden ohne await laufen (Reihenfolge!).
function applyOp(st, user, rev, opJson, cid, src) {
  if (!Number.isInteger(rev) || rev > st.rev) { const e = new Error('resync'); e.status = 409; throw e; }
  if (rev < st.histBase) { const e = new Error('resync'); e.status = 409; throw e; }
  if (cid && st.hist.some(h => h.cid === cid)) return st.rev; // schon angekommen
  let op = TextOp.fromJSON(opJson);
  for (let i = rev - st.histBase; i < st.hist.length; i++) op = TextOp.transform(op, st.hist[i].op)[0];
  const text = op.apply(st.text);
  if (text.length > MAX_DOC) { const e = new Error('Das Dokument ist zu groß (max. 200 000 Zeichen).'); e.status = 413; throw e; }
  st.text = text;
  st.attr = attrApply(st.attr, op, user.id);
  st.rev++;
  st.contributors.add(user.id);
  const src2 = ['typed', 'paste', 'app'].includes(src) ? src : 'typed';
  const chars = op.ops.reduce((a, o) => a + (typeof o === 'string' ? o.length : 0), 0);
  st.hist.push({ op, cid: cid || null, user: user.username, uid: user.id, src: src2, chars });
  st.histChars = (st.histChars || 0) + chars;
  let n = Math.max(0, st.hist.length - HIST_KEEP);
  let dropChars = 0; for (let i = 0; i < n; i++) dropChars += st.hist[i].chars || 0;
  while (n < st.hist.length - 1 && st.histChars - dropChars > HIST_CHARS) { dropChars += st.hist[n].chars || 0; n++; }
  if (n) { st.hist.splice(0, n); st.histBase += n; st.histChars -= dropChars; }
  scheduleSave(st);
  toDoc(st.id, 'op', { doc: st.id, rev: st.rev, op: op.toJSON(), cid: cid || null, user: user.username, uid: user.id, src: src2 });
  return st.rev;
}
// Serverseitig ersetzter Text (z. B. Version wiederherstellen) als normale Operation fuer alle
function replaceText(st, user, newText) {
  const op = new TextOp().delete(st.text.length).insert(newText);
  return applyOp(st, user, st.rev, op.toJSON(), 'srv-' + crypto.randomBytes(6).toString('hex'), 'app');
}
function since(st, rev) {
  if (rev < st.histBase || rev > st.rev) return null;
  return st.hist.slice(rev - st.histBase).map((h, i) => ({ rev: rev + i + 1, op: h.op.toJSON(), cid: h.cid, user: h.user, uid: h.uid, src: h.src }));
}

function subscribe(connId, docIds) {
  const c = clients.get(connId); if (!c) return false;
  const before = new Set(c.docs);
  c.docs = new Set(docIds.map(Number));
  for (const d of new Set([...before, ...c.docs])) if (before.has(d) !== c.docs.has(d) || c.docs.has(d)) presence(d);
  return true;
}
function cursor(connId, docId, data) {
  const c = clients.get(connId); if (!c || !c.docs.has(docId)) return;
  toDoc(docId, 'cursor', { doc: docId, conn: connId, username: c.user.username, vorname: c.user.vorname, ...data }, connId);
}
// Prueft die Abos eines Kontos erneut (z. B. nach dem Verlassen eines Teams), damit danach keine
// Aenderungen und Cursor fremder Tabs mehr ankommen. check(docId) -> Promise<boolean>
async function revalidate(userId, check) {
  for (const c of [...clients.values()]) {
    if (c.user.id !== userId || !c.docs.size) continue;
    const keep = [];
    for (const d of c.docs) { try { if (await check(d)) keep.push(d); } catch (_) { /* weglassen */ } }
    if (keep.length !== c.docs.size && clients.get(c.id) === c) subscribe(c.id, keep);
  }
}
function clientUser(connId) { const c = clients.get(connId); return c ? c.user : null; }
function stats() { return { connections: clients.size, docsLoaded: docs.size }; }

module.exports = {
  connect, toUser, toDoc, onlineUserIds, subscribe, revalidate, cursor, clientUser, stats,
  loadDoc, peek, forget, updateMeta, applyOp, replaceText, since, snapshot, save, flushAll, attrDecode, attrEncode,
};
