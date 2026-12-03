/* SQL-Labor – Kern der Oberflaeche: Hilfsfunktionen, Navigation, Router.
 * Weitere Bereiche registrieren sich ueber window.SQLLabor:
 *   workspace.js (SQL-Labor, Beispiele, Verlauf), learn.js (Lernen), admin.js (Lehrkraft/Admin). */
(function () {
  'use strict';

  // ------------------------------------------------------------ Hilfen
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const view = $('#view');
  const state = { me: null, dbs: [], db: null, schema: [], templates: null, editor: null, materials: null };

  async function api(method, url, body) {
    const opt = { method, headers: {} };
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    const r = await fetch(url, opt);
    if (r.status === 401) { location.replace('/'); throw new Error('Bitte anmelden.'); }
    const ct = r.headers.get('content-type') || '';
    const j = ct.includes('json') ? await r.json() : await r.text();
    if (!r.ok) throw new Error((j && j.error) || ('Fehler ' + r.status));
    return j;
  }

  function toast(msg, kind) {
    const t = document.createElement('div');
    t.className = 'toast ' + (kind || '');
    t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), kind === 'err' ? 7000 : 3500);
  }

  function modal(html, onMount, onClose) {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
    let closed = false;
    const close = () => { if (closed) return; closed = true; back.remove(); document.removeEventListener('keydown', onKey); if (onClose) onClose(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    back.addEventListener('mousedown', e => { if (e.target === back) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(back);
    back.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', close));
    if (onMount) onMount(back.firstElementChild, close);
    const f = back.querySelector('input,textarea,button.primary'); if (f) f.focus();
    return close;
  }

  function confirmBox(title, text, okLabel, danger) {
    return new Promise(resolve => {
      modal(`<h2>${esc(title)}</h2><p>${text}</p><div class="actions"><button class="btn" data-close>Abbrechen</button>
        <button class="btn ${danger ? 'danger' : 'primary'}" id="ok">${esc(okLabel || 'OK')}</button></div>`, (m, close) => {
        $('#ok', m).addEventListener('click', () => { resolve(true); close(); });
      }, () => resolve(false));
    });
  }

  function fmtBytes(b) { if (!b) return '0 KB'; if (b < 1024 * 1024) return Math.max(1, Math.round(b / 1024)) + ' KB'; return (b / 1024 / 1024).toFixed(1) + ' MB'; }
  function fmtTime(s) {
    if (!s) return '–';
    const d = new Date(s.replace(' ', 'T') + (s.includes('Z') ? '' : 'Z'));
    if (isNaN(d)) return s;
    return d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  }
  function isNum(v) { return typeof v === 'number' || (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) && v.length < 20); }

  function dataTable(columns, rows) {
    let h = '<div class="tbl-wrap"><table class="data"><thead><tr><th class="rn">#</th>';
    for (const c of columns) h += `<th>${esc(c)}</th>`;
    h += '</tr></thead><tbody>';
    rows.forEach((r, i) => {
      h += `<tr><td class="rn">${i + 1}</td>`;
      for (const v of r) {
        if (v === null) h += '<td class="null">NULL</td>';
        else h += `<td class="${isNum(v) ? 'num' : ''}" title="${esc(String(v).slice(0, 500))}">${esc(v)}</td>`;
      }
      h += '</tr>';
    });
    return h + '</tbody></table></div>';
  }

  // Ergebnisdarstellung (auch im Admin-Bereich genutzt)
  function renderRun(r) {
    let h = '';
    for (const res of r.results) {
      for (const set of res.sets) {
        if (set.type === 'rows') {
          h += `<div class="card res"><div class="res-head"><span class="badge acc">Zeile ${res.line}</span><code>${esc(res.sql.split('\n').join(' '))}</code>
            <span class="spacer"></span><span class="muted">${set.total} Zeile${set.total === 1 ? '' : 'n'}${set.truncated ? ` (erste ${set.rows.length} angezeigt)` : ''} · ${res.ms} ms</span></div>`;
          h += set.columns.length ? dataTable(set.columns, set.rows) : '';
          if (res.tip) h += `<div class="res-body"><div class="hint">${esc(res.tip)}</div></div>`;
          if (res.warnings && res.warnings.length) h += `<div class="res-body">${res.warnings.map(w => `<div class="hint">${esc(w)}</div>`).join('')}</div>`;
          h += '</div>';
        } else {
          let msg = 'Ausgeführt.';
          if (/^\s*(insert|replace)/i.test(res.sql)) msg = `${set.affectedRows} Datensatz/Datensätze eingefügt.` + (set.insertId ? ` Letzte ID: ${set.insertId}` : '');
          else if (/^\s*update/i.test(res.sql)) msg = `${set.affectedRows} Datensatz/Datensätze geändert. ${set.info ? '(' + esc(set.info) + ')' : ''}`;
          else if (/^\s*delete/i.test(res.sql)) msg = `${set.affectedRows} Datensatz/Datensätze gelöscht.`;
          else if (/^\s*create\s+database/i.test(res.sql)) msg = 'Datenbank angelegt.';
          else if (/^\s*create\s+table/i.test(res.sql)) msg = 'Tabelle angelegt.';
          else if (/^\s*alter\s+table/i.test(res.sql)) msg = 'Tabelle geändert.';
          else if (/^\s*drop/i.test(res.sql)) msg = 'Gelöscht.';
          else if (/^\s*use\s/i.test(res.sql)) msg = 'Datenbank gewechselt.';
          h += `<div class="card res"><div class="res-head"><span class="badge ok">${Icons.ic('check', 13)} OK</span><span class="badge">Zeile ${res.line}</span><code>${esc(res.sql.split('\n').join(' '))}</code>
            <span class="spacer"></span><span class="muted">${res.ms} ms</span></div><div class="res-body">${msg}
            ${(res.warnings || []).map(w => `<div class="hint">${esc(w)}</div>`).join('')}</div></div>`;
        }
      }
    }
    if (r.error) {
      h += `<div class="card res err"><div class="res-head"><b>${Icons.ic('fail')} Fehler</b>${r.error.line ? `<span class="badge err">Zeile ${r.error.line}</span>` : ''}
        ${r.error.errno ? `<span class="badge err">#${r.error.errno}</span>` : ''}<span class="spacer"></span></div>
        <div class="res-body"><div><code>${esc(r.error.message)}</code></div>
        ${r.error.sql ? `<div class="muted" style="margin-top:6px;font-size:13px">in: <code>${esc(r.error.sql)}</code></div>` : ''}
        ${r.error.hint ? `<div class="hint">${esc(r.error.hint)}</div>` : ''}
        ${r.results.length ? `<div class="muted" style="margin-top:8px;font-size:13px">Die ${r.results.length} Anweisung(en) davor wurden ausgeführt, die danach nicht.</div>` : ''}</div></div>`;
    }
    if (!h) h = '<div class="card pad muted">Keine Anweisung gefunden.</div>';
    return h;
  }

  // ------------------------------------------------------------ Rollen
  const isStaff = () => state.me && (state.me.role === 'admin' || state.me.role === 'teacher');
  const isAdmin = () => state.me && state.me.role === 'admin';

  // ------------------------------------------------------------ Kopfzeile / Navigation
  // Weitere Eintraege koennen Module ueber SQLLabor.navItems ergaenzen: { id, label, staff?, admin?, order }
  const navItems = [
    { id: 'sql', label: 'SQL-Labor', order: 10 },
    { id: 'lernen', label: 'Lernen', order: 20 },
    { id: 'beispiele', label: 'Beispiele', order: 30 },
    { id: 'verlauf', label: 'Verlauf', order: 40 },
  ];
  function setNav(active) {
    const items = navItems.filter(i => (!i.staff || isStaff()) && (!i.admin || isAdmin())).sort((a, b) => a.order - b.order);
    $('#nav').innerHTML = items.map(i => `<a href="#/${i.id}" class="${active === i.id ? 'active' : ''} ${i.staff ? 'staff' : ''}">${esc(i.label)}</a>`).join('');
  }

  $('#themeBtn').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') ||
      (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (e) { /* egal */ }
  });
  $('#logoutBtn').addEventListener('click', async () => { await api('POST', '/api/logout', {}); location.replace('/'); });

  // ------------------------------------------------------------ Konto
  // ------------------------------------------------------------ Konto
  function viewAccount() {
    setNav('');
    view.innerHTML = `<div class="page" style="max-width:560px"><h1>Mein Konto</h1>
      <div class="card pad"><p>Angemeldet als <b>${esc(state.me.vorname)}</b> (Benutzername <code>${esc(state.me.username)}</code>).</p>
      <h3>Passwort ändern</h3>
      <label for="op">Altes Passwort</label><input type="password" id="op" autocomplete="current-password">
      <label for="np">Neues Passwort (mind. 8 Zeichen)</label><input type="password" id="np" autocomplete="new-password">
      <label for="np2">Neues Passwort wiederholen</label><input type="password" id="np2" autocomplete="new-password">
      <div style="margin-top:16px"><button class="btn primary" id="pwBtn">Passwort ändern</button></div></div></div>`;
    $('#pwBtn').addEventListener('click', async () => {
      if ($('#np').value !== $('#np2').value) { toast('Die neuen Passwörter stimmen nicht überein.', 'err'); return; }
      try { await api('POST', '/api/password', { oldPassword: $('#op').value, newPassword: $('#np').value }); toast('Passwort geändert.', 'ok'); viewAccount(); }
      catch (e) { toast(e.message, 'err'); }
    });
  }

  // ------------------------------------------------------------ Router
  // Module tragen sich ein: SQLLabor.routes.name = async (parts) => {...}
  // Vor jedem Seitenwechsel laufen SQLLabor.beforeRoute-Funktionen (z. B. Editor abkoppeln).
  const routes = { konto: () => viewAccount() };
  const beforeRoute = [];
  async function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    for (const fn of beforeRoute) { try { fn(parts); } catch (e) { console.error(e); } }
    state.editor = null;
    try {
      const fn = routes[parts[0]];
      if (fn) { const r = await fn(parts); if (r !== false) return; }
      location.replace(isStaff() ? '#/admin' : '#/sql');
    } catch (e) {
      view.innerHTML = `<div class="page"><div class="card pad"><b>Fehler:</b> ${esc(e.message)}</div></div>`;
    }
  }

  window.SQLLabor = {
    $, esc, api, toast, modal, confirmBox, fmtBytes, fmtTime, isNum, dataTable, renderRun,
    state, view, setNav, navItems, routes, beforeRoute, route, isStaff, isAdmin, onInit: [],
  };

  window.addEventListener('DOMContentLoaded', async function init() {
    window.Icons.hydrate(document);
    const me = await fetch('/api/me').then(r => r.json());
    if (!me.user) { location.replace('/'); return; }
    state.me = me.user; state.version = me.version;
    $('#userName').textContent = me.user.vorname;
    $('#avatar').textContent = (me.user.vorname || '?').slice(0, 1).toUpperCase();
    for (const fn of (window.SQLLabor.onInit || [])) { try { await fn(me); } catch (e) { console.error(e); } }
    window.addEventListener('hashchange', route);
    route();
  });
})();
