'use strict';
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { adminPool, M } = require('./db');
const config = require('./config');

const COOKIE = 'sid';
const DUMMY_HASH = bcrypt.hashSync('dummy-passwort', 10);
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function setCookie(res, value, maxAgeSec) {
  const parts = [`${COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSec}`];
  if (config.cookieSecure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

// --- einfache Bremse gegen Passwort-Raten (pro IP und pro Benutzername) ---
// Pro Benutzername 10 Fehlversuche in 10 Minuten. Pro IP-Adresse 100: In der Schule sitzt meist die
// ganze Klasse hinter EINER oeffentlichen Adresse – ein zu niedriges IP-Limit sperrt sonst alle aus.
const attempts = new Map();
function tooMany(key, max) {
  const now = Date.now();
  const a = (attempts.get(key) || []).filter(t => now - t < 10 * 60 * 1000);
  if (a.length) attempts.set(key, a); else attempts.delete(key);
  return a.length >= max;
}
function noteFail(key) { const a = attempts.get(key) || []; a.push(Date.now()); attempts.set(key, a); }
setInterval(() => { const now = Date.now(); for (const [k, a] of attempts) if (!a.some(t => now - t < 600000)) attempts.delete(k); }, 60000).unref();

async function login(req, res) {
  const username = String(req.body.username || '').trim().toLowerCase().slice(0, 64);
  const password = String(req.body.password || '').slice(0, 200);
  const ipKey = 'ip:' + req.ip, userKey = 'u:' + username;
  if (tooMany(ipKey, 100) || tooMany(userKey, 10)) {
    return res.status(429).json({ error: 'Zu viele Fehlversuche. Bitte 10 Minuten warten.' });
  }
  const [rows] = await adminPool.query(`SELECT * FROM ${M}.users WHERE username = ?`, [username]);
  const user = rows[0];
  const ok = user ? await bcrypt.compare(password, user.pw_hash) : await bcrypt.compare(password, DUMMY_HASH);
  if (!user || !ok) {
    noteFail(ipKey); noteFail(userKey);
    return res.status(401).json({ error: 'Benutzername oder Passwort falsch.' });
  }
  const token = crypto.randomBytes(32).toString('base64url');
  await adminPool.query(`INSERT INTO ${M}.sessions (token_hash, user_id, expires_at) VALUES (?, ?, NOW() + INTERVAL ? HOUR)`,
    [sha(token), user.id, config.sessionHours]);
  await adminPool.query(`UPDATE ${M}.users SET last_login = NOW() WHERE id = ?`, [user.id]);
  setCookie(res, token, config.sessionHours * 3600);
  res.json({ ok: true, role: user.role });
}

async function logout(req, res) {
  const token = parseCookies(req)[COOKIE];
  if (token) await adminPool.query(`DELETE FROM ${M}.sessions WHERE token_hash = ?`, [sha(token)]);
  setCookie(res, '', 0);
  res.json({ ok: true });
}

async function loadUser(req) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  const [rows] = await adminPool.query(
    `SELECT u.* FROM ${M}.sessions s JOIN ${M}.users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > NOW()`, [sha(token)]);
  return rows[0] || null;
}

// Schutz gegen Cross-Site-Anfragen: schreibende Anfragen muessen JSON sein und vom selben Origin kommen.
function sameOrigin(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const ct = String(req.headers['content-type'] || '');
  if (!ct.startsWith('application/json')) return res.status(415).json({ error: 'JSON erwartet' });
  const origin = req.headers.origin;
  if (origin) {
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    try { if (new URL(origin).host !== host) return res.status(403).json({ error: 'Fremder Origin' }); }
    catch (_) { return res.status(403).json({ error: 'Fremder Origin' }); }
  }
  next();
}

// role: undefined (alle angemeldeten), 'admin', 'staff' (Admin ODER Lehrkraft) oder Liste von Rollen
const STAFF = ['admin', 'teacher'];
function isStaff(user) { return !!user && STAFF.includes(user.role); }
function requireUser(role) {
  const roles = !role ? null : role === 'staff' ? STAFF : (Array.isArray(role) ? role : [role]);
  return async (req, res, next) => {
    try {
      const user = await loadUser(req);
      if (!user) return res.status(401).json({ error: 'Bitte anmelden.' });
      if (roles && !roles.includes(user.role)) return res.status(403).json({ error: 'Keine Berechtigung.' });
      req.user = user;
      next();
    } catch (e) { next(e); }
  };
}

async function changePassword(req, res) {
  const oldPw = String(req.body.oldPassword || '');
  const newPw = String(req.body.newPassword || '');
  if (newPw.length < 8) return res.status(400).json({ error: 'Das neue Passwort braucht mindestens 8 Zeichen.' });
  if (!(await bcrypt.compare(oldPw, req.user.pw_hash))) return res.status(400).json({ error: 'Das alte Passwort stimmt nicht.' });
  const hash = await bcrypt.hash(newPw, 10);
  await adminPool.query(`UPDATE ${M}.users SET pw_hash = ? WHERE id = ?`, [hash, req.user.id]);
  const token = parseCookies(req)[COOKIE];
  await adminPool.query(`DELETE FROM ${M}.sessions WHERE user_id = ? AND token_hash <> ?`, [req.user.id, sha(token || '')]);
  res.json({ ok: true });
}

module.exports = { login, logout, loadUser, requireUser, isStaff, sameOrigin, changePassword };
