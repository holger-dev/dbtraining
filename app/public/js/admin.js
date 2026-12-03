/* SQL-Labor – Bereich fuer Lehrkraefte und Admin
 *   #/admin            Schueler:innen (Liste)          – Admin + Lehrkraft
 *   #/admin/sus/:id/x  Detailseite einer/eines SuS     – Admin + Lehrkraft
 *   #/admin/doc/:id    Editor-Tab live ansehen (r/o)   – Admin + Lehrkraft
 *   #/teams            Teamarbeit-Uebersicht           – Admin + Lehrkraft
 *   #/feed             Live-Verlauf                    – Admin + Lehrkraft
 *   #/lehrkraefte      Lehrkraft-Konten verwalten      – nur Admin */
(function () {
  'use strict';
  const I = window.Icons.ic;
  const { $, esc, api, toast, modal, confirmBox, fmtBytes, fmtTime, dataTable, renderRun, state, setNav, navItems, routes, beforeRoute } = window.SQLLabor;
  const view = window.SQLLabor.view;
  const isStaff = () => window.SQLLabor.isStaff();
  const isAdmin = () => window.SQLLabor.isAdmin();

  // ------------------------------------------------------------ Aufraeumen beim Seitenwechsel
  // Seiten registrieren hier, was beim Verlassen beendet werden muss (Timer, Live-Abos, Editor).
  let cleanups = [];
  function onLeave(fn) { cleanups.push(fn); }
  beforeRoute.push(() => {
    const list = cleanups; cleanups = [];
    for (const fn of list) { try { fn(); } catch (e) { console.error(e); } }
  });

  // ------------------------------------------------------------ Hilfen
  const colorFor = name => (window.Live && window.Live.colorFor ? window.Live.colorFor(name) : 'var(--accent)');
  const STATUS = {
    pending: { label: 'eingeladen', cls: 'acc' },
    accepted: { label: 'angenommen', cls: 'ok' },
    declined: { label: 'abgelehnt', cls: 'err' },
    removed: { label: 'beendet', cls: '' },
  };
  const statusBadge = s => `<span class="badge ${(STATUS[s] || {}).cls || ''}">${esc((STATUS[s] || {}).label || s)}</span>`;
  const onlineDot = (on, uid) => `<span class="dot-on ${on ? 'on' : ''}" ${uid ? `data-uid="${Number(uid)}"` : ''} title="${on ? 'gerade online' : 'offline'}"></span>`;
  const userChip = (u, extra) => `<span class="uchip"><span class="uchip-sw" style="background:${colorFor(u.username)}"></span>${esc(u.vorname)} <code>${esc(u.username)}</code>${extra || ''}</span>`;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  function isRecent(t, min) { if (!t) return false; const d = new Date(t.replace(' ', 'T') + 'Z'); return Date.now() - d < min * 60 * 1000; }

  // Live-Client: wird normalerweise von workspace.js beim Start angelegt. Falls nicht, hier nachholen.
  function getLive() {
    let L = state.live;
    if (!L && window.Live && window.Live.LiveClient) {
      L = new window.Live.LiveClient(api, state.me);
      L.connect();
      state.live = L;
    }
    return L || null;
  }

  // Herkunft einer Ausfuehrung (Zeichen ohne Leerzeichen): getippt / eingefuegt / Vorlage / Team
  function srcBadges(r) {
    if ([r.src_typed, r.src_pasted, r.src_app, r.src_team].every(v => v === null || v === undefined)) return '';
    const t = Number(r.src_typed) || 0, p = Number(r.src_pasted) || 0, a = Number(r.src_app) || 0, m = Number(r.src_team) || 0;
    const total = t + p + a + m;
    if (!total) return '';
    const pct = n => Math.round(100 * n / total);
    const ev = Number(r.paste_events) || 0;
    const tip = [`Getippt: ${t} Zeichen`, `Eingefügt: ${p} Zeichen${ev ? ` (${plural(ev, 'Einfüge-Vorgang', 'Einfüge-Vorgänge')})` : ''}`,
      `Vorlage aus Lernmaterial: ${a} Zeichen`, `Vom Teampartner: ${m} Zeichen`, '(gezählt ohne Leerzeichen)'].join('\n');
    const out = [];
    if (!p && !a && !m) out.push(`<span class="badge src typed">${I('keyboard', 13)} getippt</span>`);
    if (p) out.push(`<span class="badge src ${pct(p) >= 50 ? 'warn' : ''}">${I('paste', 13)} eingefügt ${pct(p)} %</span>`);
    if (a) out.push(`<span class="badge src app">${I('book', 13)} Vorlage${pct(a) < 100 ? ' ' + pct(a) + ' %' : ''}</span>`);
    if (m) out.push(`<span class="badge src team">${I('team', 13)} Team ${pct(m)} %</span>`);
    return `<span class="src-wrap" title="${esc(tip)}">${out.join('')}</span>`;
  }
  const mostlyPasted = r => { const t = (+r.src_typed || 0) + (+r.src_pasted || 0) + (+r.src_app || 0) + (+r.src_team || 0); return t > 0 && +r.src_pasted > 0 && 2 * r.src_pasted >= t; };

  // Anteil pro Person als farbiger, gestapelter Balken + Legende
  function authorBar(authors) {
    if (!authors || !authors.length) return '<div class="muted small">Noch kein Text.</div>';
    return `<div class="abar" role="img" aria-label="${esc(authors.map(a => `${a.vorname}: ${a.pct} %`).join(', '))}">${authors.map(a =>
      `<span style="width:${Math.max(a.pct, 1)}%;background:${colorFor(a.username)}" title="${esc(a.vorname)} (${esc(a.username)}): ${a.chars} Zeichen · ${a.pct} %"></span>`).join('')}</div>
      <div class="alegend">${authors.map(a => `<span><i style="background:${colorFor(a.username)}"></i>${esc(a.vorname)} <b>${a.pct} %</b> <span class="muted">(${a.chars} Z.)</span></span>`).join('')}</div>`;
  }

  // Text mit farbig hinterlegten Abschnitten je Autor:in (Lauflaengen [[uid, anzahl], ...])
  function authoredPre(text, runsJson, users) {
    let runs = [];
    try { runs = typeof runsJson === 'string' ? JSON.parse(runsJson || '[]') : (runsJson || []); } catch (e) { runs = []; }
    let i = 0, h = '';
    for (const [uid, n] of runs) {
      const part = text.slice(i, i + n); i += n;
      const u = users[uid];
      if (!u) { h += esc(part); continue; }
      const c = colorFor(u.username);
      h += `<span class="aseg" style="background:color-mix(in srgb, ${c} 24%, transparent);border-bottom-color:${c}" title="${esc(u.vorname)} (${esc(u.username)})">${esc(part)}</span>`;
    }
    if (i < text.length) h += esc(text.slice(i));
    return h;
  }
  function usersLegend(users) {
    const list = Object.values(users || {});
    if (!list.length) return '';
    return `<div class="alegend">${list.map(u => `<span><i style="background:${colorFor(u.username)}"></i>${esc(u.vorname)} <code>${esc(u.username)}</code></span>`).join('')}</div>`;
  }

  async function loadTemplatesSafe() {
    if (typeof window.SQLLabor.loadTemplates === 'function') return window.SQLLabor.loadTemplates();
    return api('GET', '/api/templates');
  }

  function showSecret(title, username, password, note) {
    modal(`<h2>${esc(title)}</h2><p>Benutzer <code>${esc(username)}</code></p><p><span class="secret">${esc(password)}</span></p>
      <p class="muted">${note || 'Wird nur jetzt angezeigt.'}</p><div class="actions"><button class="btn primary" data-close>Fertig</button></div>`);
  }

  // ------------------------------------------------------------ Schueler:innen (Liste)
  async function viewAdmin() {
    setNav('admin');
    const list = await api('GET', '/api/admin/students');
    const groups = [...new Set(list.map(s => s.gruppe || ''))].sort();
    const totalQ = list.reduce((a, s) => a + s.queries, 0), totalE = list.reduce((a, s) => a + s.errors, 0);
    const active = list.filter(s => s.online || isRecent(s.last_activity, 15)).length;
    const inTeams = list.filter(s => s.teams > 0).length;
    view.innerHTML = `<div class="page">
      <div class="row"><div><h1>Schüler:innen</h1><p class="muted" style="margin:0">Konten anlegen, Arbeit einsehen, Passwörter und Datenbanken zurücksetzen.</p></div><span class="spacer"></span>
        <button class="btn primary" id="addBtn">${I('plus')} SuS anlegen</button></div>
      <div class="stats">
        <div class="card stat"><b>${list.length}</b><span>Konten</span></div>
        <div class="card stat"><b>${active}</b><span>gerade aktiv (online / 15 Min.)</span></div>
        <div class="card stat"><b>${inTeams}</b><span>arbeiten im Team</span></div>
        <div class="card stat"><b>${totalQ}</b><span>Ausführungen gesamt</span></div>
        <div class="card stat"><b>${totalQ ? Math.round(100 * totalE / totalQ) : 0} %</b><span>davon mit Fehler</span></div>
      </div>
      <div class="card">
        <div class="row" style="padding:12px 14px;border-bottom:1px solid var(--line)">
          <input type="search" id="q" placeholder="Suchen …" style="max-width:260px" aria-label="Suchen">
          <select id="g" style="max-width:220px" aria-label="Gruppe"><option value="">Alle Gruppen</option>${groups.filter(Boolean).map(g => `<option>${esc(g)}</option>`).join('')}</select>
          <label class="check"><input type="checkbox" id="on"> nur gerade aktiv</label>
        </div>
        <div style="overflow:auto"><table class="list"><thead><tr><th>Vorname</th><th>Benutzername</th><th>Gruppe</th><th>DBs</th><th>Tabellen</th><th>Größe</th><th>Team</th><th>Ausführungen</th><th>Zuletzt aktiv</th><th>Angelegt von</th></tr></thead>
        <tbody id="tb"></tbody></table></div>
        ${list.length ? '' : '<div class="empty">Noch keine Konten. Lege oben rechts SuS an.</div>'}
      </div></div>`;
    const draw = () => {
      const q = $('#q').value.toLowerCase(), g = $('#g').value, onlyOn = $('#on').checked;
      $('#tb').innerHTML = list.filter(s => (!g || s.gruppe === g) && (!onlyOn || s.online || isRecent(s.last_activity, 15)) && (!q || (s.vorname + ' ' + s.username).toLowerCase().includes(q))).map(s => `
        <tr class="click" data-id="${s.id}"><td>${onlineDot(s.online, s.id)} <b>${esc(s.vorname)}</b></td><td><code>${esc(s.username)}</code></td><td>${esc(s.gruppe || '')}</td>
        <td>${s.dbs}</td><td>${s.tables}</td><td>${fmtBytes(s.bytes)}</td>
        <td>${s.teams ? `<span class="badge acc" title="${plural(s.teams, 'geteilte Datenbank', 'geteilte Datenbanken')}">${I('team', 13)} ${s.teams}</span>` : '<span class="muted">–</span>'}${s.invites ? ` <span class="badge" title="offene Einladungen">✉ ${s.invites}</span>` : ''}</td>
        <td>${s.queries} ${s.errors ? `<span class="badge err">${s.errors} ${I('x', 12)}</span>` : ''}</td><td>${fmtTime(s.last_activity)}</td>
        <td class="muted">${s.created_by_vorname ? esc(s.created_by_vorname) : '–'}</td></tr>`).join('');
      view.querySelectorAll('tr.click').forEach(tr => tr.addEventListener('click', () => { location.hash = '#/admin/sus/' + tr.dataset.id; }));
    };
    $('#q').addEventListener('input', draw); $('#g').addEventListener('change', draw); $('#on').addEventListener('change', draw); draw();
    $('#addBtn').addEventListener('click', addStudentsDialog);
    watchOnline();
  }

  // Online-Punkte (data-uid) live nachfuehren, solange die Seite offen ist
  function watchOnline() {
    const L = state.live;
    if (!L) return;
    const fn = online => view.querySelectorAll('.dot-on[data-uid]').forEach(el => {
      const on = online.has(Number(el.dataset.uid)); el.classList.toggle('on', on); el.title = on ? 'gerade online' : 'offline';
    });
    L.on('online', fn);
    onLeave(() => L.off('online', fn));
  }

  // Gruppenauswahl: vorhandene Gruppen als Liste, dazu „Neue Gruppe …“ mit Eingabefeld
  async function loadGroups() {
    try { return [...new Set((await api('GET', '/api/admin/students')).map(s => s.gruppe).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de')); }
    catch (e) { return []; }
  }
  function groupPicker(id, groups, current, emptyLabel) {
    const known = current && !groups.includes(current) ? groups.concat([current]) : groups;
    return `<div class="grp-pick"><select id="${id}" aria-label="Gruppe"><option value="">${esc(emptyLabel || 'keine Gruppe')}</option>${known.map(g => `<option${g === current ? ' selected' : ''}>${esc(g)}</option>`).join('')}<option value="__neu">Neue Gruppe …</option></select>
      <input type="text" id="${id}New" class="hidden" placeholder="Name der neuen Gruppe, z. B. IT6012" maxlength="100"></div>`;
  }
  function groupPickerInit(m, id) {
    const sel = $('#' + id, m), inp = $('#' + id + 'New', m);
    sel.addEventListener('change', () => { inp.classList.toggle('hidden', sel.value !== '__neu'); if (sel.value === '__neu') inp.focus(); });
    return () => (sel.value === '__neu' ? inp.value : sel.value).trim();
  }

  async function addStudentsDialog() {
    const groups = await loadGroups();
    modal(`<h2>SuS anlegen</h2><p class="muted">Ein Vorname pro Zeile. Benutzername und Passwort werden automatisch erzeugt. Abweichende Gruppe für einzelne: <code>Vorname; Gruppe</code>.</p>
      <label for="grp">Gruppe</label>${groupPicker('grp', groups, groups.length === 1 ? groups[0] : '', 'keine Gruppe')}
      <label for="names">Vornamen</label><textarea id="names" rows="9" placeholder="Anna&#10;Ben&#10;Can"></textarea>
      <div class="actions"><button class="btn" data-close>Abbrechen</button><button class="btn primary" id="ok">Anlegen</button></div>`, (m, close) => {
      const grpVal = groupPickerInit(m, 'grp');
      $('#ok', m).addEventListener('click', async () => {
        const def = grpVal();
        const students = $('#names', m).value.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
          const [v, g] = l.split(/[;,\t]/).map(x => x.trim()); return { vorname: v, gruppe: g || def || null };
        });
        if (!students.length) { toast('Bitte mindestens einen Vornamen eingeben.', 'err'); return; }
        $('#ok', m).disabled = true;
        try { const r = await api('POST', '/api/admin/students', { students }); close(); showCredentials(r.created, 'Konten angelegt'); }
        catch (e) { toast(e.message, 'err'); $('#ok', m).disabled = false; }
      });
    });
  }

  function showCredentials(list, title, back) {
    back = back || { nav: 'admin', href: '#/admin' };
    setNav(back.nav);
    const url = location.origin;
    view.innerHTML = `<div class="page"><div class="row no-print"><h1>${esc(title)}</h1><span class="spacer"></span>
      <button class="btn" id="printBtn">${I('print')} Zugangskarten drucken</button><a class="btn primary" id="doneBtn" href="${back.href}">Fertig</a></div>
      <p class="muted no-print">Die Passwörter werden nur jetzt angezeigt. Bitte drucken oder notieren – später können sie nur neu gesetzt werden.</p>
      <div class="cards-print">${list.map(c => `<div class="cred card"><b>${esc(c.vorname)}</b> ${c.gruppe || c.kuerzel ? `<span class="muted">· ${esc(c.gruppe || c.kuerzel)}</span>` : ''}
        <div style="margin-top:6px" class="muted">SQL-Labor: ${esc(url)}</div>
        <div>Benutzer: <span class="u">${esc(c.username)}</span></div><div>Passwort: <span class="p">${esc(c.password)}</span></div></div>`).join('')}</div></div>`;
    $('#printBtn').addEventListener('click', () => window.print());
    // Die Seite ersetzt die Liste ohne Hash-Wechsel – "Fertig" muss daher selbst neu laden
    $('#doneBtn').addEventListener('click', e => { if (location.hash === back.href) { e.preventDefault(); window.SQLLabor.route(); } });
  }

  // ------------------------------------------------------------ Detailseite SuS
  async function viewStudent(id, tab) {
    setNav('admin');
    const d = await api('GET', '/api/admin/students/' + id);
    const u = d.user;
    tab = ['dbs', 'hist', 'team', 'console'].includes(tab) ? tab : 'dbs';
    view.innerHTML = `<div class="page">
      <a href="#/admin" class="muted" style="text-decoration:none">← Alle Schüler:innen</a>
      <div class="row" style="margin-top:8px"><div><h1>${onlineDot(u.online, u.id)} ${esc(u.vorname)} <span class="muted" style="font-weight:500;font-size:18px">· <code>${esc(u.username)}</code> ${u.gruppe ? '· ' + esc(u.gruppe) : ''}</span></h1>
        <p class="muted" style="margin:0">Angelegt ${fmtTime(u.created_at)}${u.created_by ? ` von ${esc(u.created_by.vorname)}` : ''} · letzte Anmeldung ${fmtTime(u.last_login)} · zuletzt aktiv ${fmtTime(u.last_activity)}</p></div>
        <span class="spacer"></span>
        <button class="btn" id="pwBtn">${I('key')} Passwort zurücksetzen</button>
        <button class="btn" id="editBtn">${I('pen')} Bearbeiten</button>
        <button class="btn danger" id="resetBtn">${I('reset')} DBs zurücksetzen</button>
        <button class="btn danger" id="delBtn">Konto löschen</button></div>
      <div class="tabs adm-tabs" style="margin-top:18px">
        <button data-tab="dbs" class="${tab === 'dbs' ? 'active' : ''}">Datenbanken (${d.dbs.length})</button>
        <button data-tab="hist" class="${tab === 'hist' ? 'active' : ''}">Verlauf</button>
        <button data-tab="team" class="${tab === 'team' ? 'active' : ''}">Editor &amp; Team</button>
        <button data-tab="console" class="${tab === 'console' ? 'active' : ''}">SQL als ${esc(u.vorname)} ausführen</button>
      </div><div id="tabOut"></div></div>`;
    view.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => { location.hash = `#/admin/sus/${id}/${b.dataset.tab}`; }));
    watchOnline();

    $('#pwBtn').addEventListener('click', async () => {
      const ok = await confirmBox('Passwort zurücksetzen?', `${esc(u.vorname)} bekommt ein neues Passwort und wird überall abgemeldet.`, 'Neues Passwort erzeugen');
      if (!ok) return;
      try { const r = await api('POST', `/api/admin/students/${id}/password`, {}); showSecret('Neues Passwort', r.username, r.password); }
      catch (e) { toast(e.message, 'err'); }
    });
    $('#editBtn').addEventListener('click', async () => {
      const groups = await loadGroups();
      modal(`<h2>Bearbeiten</h2><label for="ev">Vorname</label><input type="text" id="ev" value="${esc(u.vorname)}"><label for="eg">Gruppe</label>${groupPicker('eg', groups, u.gruppe || '')}
        <div class="actions"><button class="btn" data-close>Abbrechen</button><button class="btn primary" id="ok">Speichern</button></div>`, (m, close) => {
        const grpVal = groupPickerInit(m, 'eg');
        $('#ok', m).addEventListener('click', async () => {
          try { await api('POST', `/api/admin/students/${id}/update`, { vorname: $('#ev', m).value, gruppe: grpVal() }); close(); viewStudent(id, tab); }
          catch (e) { toast(e.message, 'err'); }
        });
      });
    });
    $('#resetBtn').addEventListener('click', async () => {
      const ok = await confirmBox('Datenbanken zurücksetzen?', `Alle Datenbanken von ${esc(u.vorname)} werden gelöscht, danach gibt es wieder eine leere <code>${esc(u.username)}_db</code>. Laufende Teamarbeit an diesen Datenbanken wird beendet. Der Verlauf bleibt erhalten.`, 'Zurücksetzen', true);
      if (!ok) return;
      try { await api('POST', `/api/admin/students/${id}/reset`, {}); toast('Zurückgesetzt.', 'ok'); viewStudent(id, tab); } catch (e) { toast(e.message, 'err'); }
    });
    $('#delBtn').addEventListener('click', async () => {
      const ok = await confirmBox('Konto löschen?', `Das Konto <code>${esc(u.username)}</code>, alle Datenbanken und der gesamte Verlauf werden endgültig gelöscht.`, 'Endgültig löschen', true);
      if (!ok) return;
      try { await api('POST', `/api/admin/students/${id}/delete`, {}); toast('Gelöscht.', 'ok'); location.hash = '#/admin'; } catch (e) { toast(e.message, 'err'); }
    });

    const out = $('#tabOut');
    if (tab === 'dbs') await tabDbs(out, id, u, d);
    else if (tab === 'hist') tabHistory(out, id);
    else if (tab === 'team') await tabTeam(out, id, u);
    else tabConsole(out, id, u, d);
  }

  async function tabDbs(out, id, u, d) {
    const tpls = await loadTemplatesSafe().catch(() => []);
    out.innerHTML = (d.dbs.length ? '' : '<div class="card pad muted">Keine Datenbanken.</div>') + d.dbs.map(db => `
      <div class="card pad dbcard" data-db="${esc(db.name)}"><div class="row"><h3>${esc(db.name)}</h3><span class="badge">${db.tables.length} Tabellen</span><span class="badge">${fmtBytes(db.bytes)}</span><span class="spacer"></span>
      <a class="btn small" href="/api/admin/students/${id}/export?db=${encodeURIComponent(db.name)}">${I('download')} Export</a>
      <button class="btn small danger" data-drop="${esc(db.name)}">${I('trash')} Löschen</button></div>
      <div class="chips">${db.tables.map(t => `<button class="chip" data-db="${esc(db.name)}" data-t="${esc(t.name)}" title="${esc(t.columns.map(c => c.name + ' ' + c.type).join('\n'))}">${t.view ? I('view', 13) : I('table', 13)} ${esc(t.name)} <span class="muted">(${t.columns.length} Sp.)</span></button>`).join('') || '<span class="muted">keine Tabellen</span>'}</div>
      <div class="preview" style="margin-top:12px"></div>
      <div class="snaps muted small">Sicherungspunkte werden geladen …</div></div>`).join('') +
      `<div class="card pad"><b>Beispiel-Datenbank für ${esc(u.vorname)} laden</b><div class="chips">${tpls.map(t => `<button class="chip" data-tpl="${esc(t.id)}">${esc(t.title)}</button>`).join('') || '<span class="muted">keine Vorlagen</span>'}</div></div>`;
    out.querySelectorAll('.chip[data-t]').forEach(c => c.addEventListener('click', async () => {
      const box = c.closest('.dbcard').querySelector('.preview');
      out.querySelectorAll('.chip[data-t]').forEach(x => x.classList.remove('active')); c.classList.add('active');
      const t = d.dbs.find(x => x.name === c.dataset.db).tables.find(x => x.name === c.dataset.t);
      try {
        const r = await api('GET', `/api/admin/students/${id}/table?db=${encodeURIComponent(c.dataset.db)}&table=${encodeURIComponent(c.dataset.t)}`);
        box.innerHTML = `<div class="split"><div><b>Struktur</b>${dataTable(['Spalte', 'Typ', 'Schlüssel', 'NULL'], t.columns.map(col => [col.name, col.type, (col.pk ? 'PK ' : '') + (col.fk ? 'FK → ' + col.fk : '') + (col.auto ? ' auto' : ''), col.nullable ? 'ja' : 'nein']))}</div>
          <div><b>Daten</b> <span class="muted">(max. 200 Zeilen)</span>${dataTable(r.columns, r.rows)}</div></div>`;
      } catch (e) { toast(e.message, 'err'); }
    }));
    out.querySelectorAll('[data-drop]').forEach(b => b.addEventListener('click', async () => {
      const db = b.dataset.drop;
      const ok = await confirmBox('Datenbank löschen?', `Die Datenbank <code>${esc(db)}</code> von ${esc(u.vorname)} wird endgültig gelöscht. Eine Freigabe für ein Team wird dabei beendet. Sicherungspunkte bleiben erhalten.`, 'Endgültig löschen', true);
      if (!ok) return;
      try { await api('POST', `/api/admin/students/${id}/dropdb`, { db }); toast('Gelöscht: ' + db, 'ok'); viewStudent(id, 'dbs'); } catch (e) { toast(e.message, 'err'); }
    }));
    out.querySelectorAll('.chip[data-tpl]').forEach(c => c.addEventListener('click', async () => {
      try { const r = await api('POST', `/api/admin/students/${id}/template`, { id: c.dataset.tpl }); toast('Geladen: ' + r.db, 'ok'); viewStudent(id, 'dbs'); } catch (e) { toast(e.message, 'err'); }
    }));
    // Sicherungspunkte je Datenbank
    await Promise.all([...out.querySelectorAll('.dbcard[data-db]')].map(async card => {
      const box = card.querySelector('.snaps');
      try {
        const rows = await api('GET', '/api/admin/snapshots?db=' + encodeURIComponent(card.dataset.db));
        box.classList.remove('muted');
        box.innerHTML = rows.length ? `<details class="snap-list"><summary>${I('snap')} ${plural(rows.length, 'Sicherungspunkt', 'Sicherungspunkte')}</summary>
          <table class="list compact"><thead><tr><th>Name</th><th>Angelegt</th><th>von</th><th>Tabellen</th><th>Größe</th></tr></thead><tbody>${rows.map(s =>
            `<tr><td>${esc(s.label || 'ohne Namen')}</td><td>${fmtTime(s.created_at)}</td><td>${esc(s.vorname || '–')}</td><td>${s.tables}</td><td>${fmtBytes(s.bytes)}</td></tr>`).join('')}</tbody></table></details>`
          : '<span class="muted">Keine Sicherungspunkte.</span>';
      } catch (e) { box.textContent = ''; }
    }));
  }

  function tabHistory(out, id) {
    let offset = 0;
    out.innerHTML = `<div class="card pad"><div class="row">
        <label class="check"><input type="checkbox" id="oe"> nur Fehler</label>
        <label class="check" title="Mindestens die Hälfte der Zeichen wurde eingefügt (Zwischenablage)"><input type="checkbox" id="op"> nur eingefügt</label>
        <span class="spacer"></span><span class="muted small">Herkunft: ${I('keyboard', 13)} getippt · ${I('paste', 13)} eingefügt · ${I('book', 13)} Vorlage aus dem Lernmaterial · ${I('team', 13)} vom Teampartner</span></div>
      <div class="log" id="log"></div>
      <div style="margin-top:10px"><button class="btn small" id="more">Ältere laden</button></div></div>`;
    const load = async (reset) => {
      if (reset) { offset = 0; $('#log').innerHTML = ''; }
      const q = `offset=${offset}${$('#oe').checked ? '&errors=1' : ''}${$('#op').checked ? '&pasted=1' : ''}`;
      const rows = await api('GET', `/api/admin/students/${id}/history?${q}`);
      offset += rows.length;
      $('#log').insertAdjacentHTML('beforeend', rows.map(r => logItem(r)).join('') || (reset ? '<div class="muted">Keine Einträge.</div>' : ''));
      $('#more').classList.toggle('hidden', rows.length < 100);
    };
    $('#oe').addEventListener('change', () => load(true));
    $('#op').addEventListener('change', () => load(true));
    $('#more').addEventListener('click', () => load(false));
    load(true).catch(e => toast(e.message, 'err'));
  }
  function logItem(r, who) {
    return `<div class="item"><div class="row" style="gap:8px"><span class="badge ${r.ok ? 'ok' : 'err'}">${r.ok ? I('check', 13) : I('x', 13)}</span>${who || ''}
      <span>${fmtTime(r.created_at)}</span>${r.db_name ? `<code>${esc(r.db_name)}</code>` : ''}${srcBadges(r)}<span class="muted">${esc(r.info || '')}</span></div><pre>${esc(r.sql_text)}</pre></div>`;
  }

  async function tabTeam(out, id, u) {
    out.innerHTML = '<div class="card pad muted">Wird geladen …</div>';
    const r = await api('GET', `/api/admin/students/${id}/docs`);
    const own = r.docs.filter(x => x.owner.username === u.username), other = r.docs.filter(x => x.owner.username !== u.username);
    const docCard = x => `<div class="card pad doc-card">
      <div class="row"><b>${esc(x.name)}</b>${x.shared ? `<span class="badge acc">${I('team', 13)} gemeinsam</span>` : '<span class="badge">privat</span>'}
        ${x.db ? `<code>${esc(x.db)}</code>` : '<span class="muted small">keine Datenbank</span>'}
        ${x.owner.username !== u.username ? `<span class="muted small">von ${esc(x.owner.vorname)}</span>` : ''}
        <span class="spacer"></span><span class="muted small">${plural(x.chars, 'Zeichen', 'Zeichen')} · ${plural(x.versions, 'Version', 'Versionen')} · geändert ${fmtTime(x.updated_at)}</span>
        <a class="btn small" href="#/admin/doc/${x.id}">${I('eye')} Live ansehen</a></div>
      ${x.shared || x.authors.length > 1 ? `<div style="margin-top:10px">${authorBar(x.authors)}</div>` : ''}
      ${x.preview.trim() ? `<pre class="doc-prev">${esc(x.preview)}${x.chars > x.preview.length ? '\n…' : ''}</pre>` : '<div class="muted small" style="margin-top:8px">(leer)</div>'}</div>`;
    out.innerHTML = `<h3 class="sec">Eigene Editor-Tabs (${own.length})</h3>${own.map(docCard).join('') || '<div class="card pad muted">Keine Tabs.</div>'}
      ${other.length ? `<h3 class="sec">Gemeinsame Tabs aus Teams anderer (${other.length})</h3>${other.map(docCard).join('')}` : ''}
      <h3 class="sec">Team-Historie</h3>
      <div class="card">${r.teams.length ? `<div style="overflow:auto"><table class="list"><thead><tr><th>Datenbank</th><th>Eigentümer:in</th><th>Eingeladen</th><th>Status</th><th>Einladung</th><th>Antwort</th><th>Beendet</th></tr></thead><tbody>
        ${r.teams.map(t => `<tr><td><code>${esc(t.db_name)}</code></td><td>${esc(t.owner_vorname)} <code>${esc(t.owner_username)}</code></td><td>${esc(t.member_vorname)} <code>${esc(t.member_username)}</code></td>
          <td>${statusBadge(t.status)}</td><td>${fmtTime(t.created_at)}</td><td>${fmtTime(t.responded_at)}</td><td>${fmtTime(t.ended_at)}</td></tr>`).join('')}</tbody></table></div>`
        : '<div class="empty">Bisher keine Teamarbeit.</div>'}</div>
      <p class="muted small" style="margin-top:10px">Alle Teams im Überblick: <a href="#/teams">Teamarbeit</a></p>`;
  }

  function tabConsole(out, id, u, d) {
    out.innerHTML = `<div class="card pad"><p class="muted" style="margin-top:0">Das SQL läuft mit den Rechten von ${esc(u.vorname)} (gleiche Isolation) und erscheint nicht in deren Verlauf. Praktisch zum Kontrollieren von Abgaben.</p>
      <div class="row"><select id="cdb" style="max-width:280px" aria-label="Datenbank">${d.dbs.map(db => `<option>${esc(db.name)}</option>`).join('')}</select>
      <button class="btn primary" id="crun">${I('play')} Ausführen</button></div>
      <textarea id="csql" rows="8" style="margin-top:10px" aria-label="SQL">SHOW TABLES;</textarea><div id="cout" style="margin-top:12px"></div></div>`;
    $('#crun').addEventListener('click', async () => {
      try { const r = await api('POST', `/api/admin/students/${id}/run`, { db: $('#cdb').value, sql: $('#csql').value }); $('#cout').innerHTML = renderRun(r); }
      catch (e) { toast(e.message, 'err'); }
    });
  }

  // ------------------------------------------------------------ Live-Verlauf
  async function viewFeed() {
    setNav('feed');
    view.innerHTML = `<div class="page"><div class="row"><div><h1>Live-Verlauf</h1><p class="muted" style="margin:0">Die letzten 150 Ausführungen aller SuS. Aktualisiert sich alle 10 Sekunden.</p></div><span class="spacer"></span>
      <label class="check"><input type="checkbox" id="fe"> nur Fehler</label>
      <label class="check" title="Mindestens die Hälfte der Zeichen wurde eingefügt (Zwischenablage)"><input type="checkbox" id="fp"> nur eingefügt</label></div>
      <div class="card pad log" id="feed" style="margin-top:14px"></div></div>`;
    let rows = [];
    const draw = () => {
      const onlyErr = $('#fe').checked, onlyPaste = $('#fp').checked;
      $('#feed').innerHTML = rows.filter(r => (!onlyErr || !r.ok) && (!onlyPaste || mostlyPasted(r))).map(r => logItem(r,
        `<a href="#/admin/sus/${r.user_id}/hist"><b>${esc(r.vorname)}</b></a><code>${esc(r.username)}</code>${r.gruppe ? `<span class="muted">${esc(r.gruppe)}</span>` : ''}`)).join('') || '<div class="muted">Keine passenden Einträge.</div>';
    };
    const load = async () => { if (!$('#feed')) return; rows = await api('GET', '/api/admin/feed'); draw(); };
    $('#fe').addEventListener('change', draw);
    $('#fp').addEventListener('change', draw);
    await load();
    const t = setInterval(() => { load().catch(() => {}); }, 10000);
    onLeave(() => clearInterval(t));
  }

  // ------------------------------------------------------------ Teamarbeit-Uebersicht
  async function viewTeams() {
    setNav('teams');
    view.innerHTML = '<div class="page"><h1>Teamarbeit</h1><div class="card pad muted">Wird geladen …</div></div>';
    const { teams } = await api('GET', '/api/admin/teams');
    const isOpen = t => t.shares.some(s => s.status === 'accepted' || s.status === 'pending');
    const pending = teams.reduce((a, t) => a + t.shares.filter(s => s.status === 'pending').length, 0);
    const onlineIds = new Set();
    teams.forEach(t => { if (t.owner.online) onlineIds.add(t.owner.id); t.shares.forEach(s => { if (s.member.online && s.status === 'accepted') onlineIds.add(s.member.id); }); });
    const groups = [...new Set(teams.map(t => t.owner.gruppe || ''))].filter(Boolean).sort();
    view.innerHTML = `<div class="page">
      <div class="row"><div><h1>Teamarbeit</h1><p class="muted" style="margin:0">Geteilte Datenbanken: wer mit wem arbeitet, wer was beiträgt und wer gerade online ist.</p></div>
        <span class="spacer"></span><button class="btn" id="reload">${I('refresh')} Aktualisieren</button></div>
      <div class="stats">
        <div class="card stat"><b>${teams.filter(isOpen).length}</b><span>aktive Teams</span></div>
        <div class="card stat"><b>${teams.length}</b><span>geteilte Datenbanken insgesamt</span></div>
        <div class="card stat"><b>${pending}</b><span>offene Einladungen</span></div>
        <div class="card stat"><b>${onlineIds.size}</b><span>Teammitglieder online</span></div>
      </div>
      <div class="row" style="margin-bottom:14px">
        <input type="search" id="tq" placeholder="Name oder Datenbank suchen …" style="max-width:300px" aria-label="Suchen">
        ${groups.length ? `<select id="tg" style="max-width:200px" aria-label="Gruppe"><option value="">Alle Gruppen</option>${groups.map(g => `<option>${esc(g)}</option>`).join('')}</select>` : ''}
        <label class="check"><input type="checkbox" id="ta" checked> nur laufende Teams</label>
      </div>
      <div id="teamList"></div></div>`;
    const draw = () => {
      const q = $('#tq').value.toLowerCase(), onlyOpen = $('#ta').checked, g = $('#tg') ? $('#tg').value : '';
      const list = teams.filter(t => (!onlyOpen || isOpen(t)) && (!g || t.owner.gruppe === g) && (!q ||
        [t.db, t.owner.vorname, t.owner.username, ...t.shares.map(s => s.member.vorname + ' ' + s.member.username)].join(' ').toLowerCase().includes(q)));
      $('#teamList').innerHTML = list.map(teamCard).join('') || `<div class="card pad muted">${teams.length ? 'Keine passenden Teams.' : 'Bisher hat niemand eine Datenbank geteilt.'}</div>`;
    };
    $('#tq').addEventListener('input', draw); $('#ta').addEventListener('change', draw); if ($('#tg')) $('#tg').addEventListener('change', draw);
    $('#reload').addEventListener('click', () => viewTeams().catch(e => toast(e.message, 'err')));
    draw();
    watchOnline();
  }

  function teamCard(t) {
    // Personen zusammenfuehren: Eigentuemer:in, Eingeladene und alle mit Aktivitaet auf der DB
    const people = new Map();
    const add = (uid, base) => { if (!people.has(uid)) people.set(uid, { id: uid, runs: 0, errors: 0, last: null, ...base }); return people.get(uid); };
    add(t.owner.id, { username: t.owner.username, vorname: t.owner.vorname, online: t.owner.online, owner: true });
    for (const s of t.shares) add(s.member.id, { username: s.member.username, vorname: s.member.vorname, online: s.member.online, share: s });
    for (const a of t.activity) Object.assign(add(a.user_id, { username: a.username, vorname: a.vorname }), { runs: a.runs, errors: a.errors, last: a.last });
    const rows = [...people.values()].map(p => {
      const s = p.share;
      let status = '', times = '';
      if (p.owner) status = '<span class="badge acc">Eigentümer:in</span>';
      else if (s) {
        status = statusBadge(s.status);
        times = [`eingeladen ${fmtTime(s.created_at)} von ${esc(t.owner.vorname)}`,
          s.responded_at ? `${s.status === 'declined' ? 'abgelehnt' : 'angenommen'} ${fmtTime(s.responded_at)}` : '',
          s.ended_at ? `beendet ${fmtTime(s.ended_at)}` : ''].filter(Boolean).join('<br>');
      } else status = '<span class="badge">nicht (mehr) im Team</span>';
      return `<tr><td>${onlineDot(p.online, p.id)} ${userChip(p)}</td><td>${status}</td><td class="small">${times || '<span class="muted">–</span>'}</td>
        <td>${p.runs}${p.errors ? ` <span class="badge err">${p.errors} ${I('x', 12)}</span>` : ''}</td><td>${fmtTime(p.last)}</td>
        <td><a class="btn small ghost" href="#/admin/sus/${p.id}/team" title="Detailseite">→</a></td></tr>`;
    }).join('');
    const open = t.shares.some(s => s.status === 'accepted' || s.status === 'pending');
    return `<div class="card team-card ${open ? '' : 'closed'}">
      <div class="team-head"><h3><code>${esc(t.db)}</code></h3>${t.owner.gruppe ? `<span class="badge">${esc(t.owner.gruppe)}</span>` : ''}
        ${t.exists ? '' : '<span class="badge err">Datenbank gelöscht</span>'}${open ? '' : '<span class="badge">beendet</span>'}
        <span class="spacer"></span><span class="muted small">${plural(t.shares.filter(s => s.status === 'accepted').length + 1, 'Person', 'Personen')} im Team</span></div>
      <div style="overflow:auto"><table class="list compact"><thead><tr><th>Person</th><th>Status</th><th>Zeitpunkte</th><th>Ausführungen</th><th>Zuletzt</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="team-docs">${t.docs.length ? t.docs.map(x => `<div class="team-doc">
        <div class="row"><b>${I('file')} ${esc(x.name)}</b><span class="muted small">${plural(x.chars, 'Zeichen', 'Zeichen')} · ${plural(x.versions, 'Version', 'Versionen')} · geändert ${fmtTime(x.updated_at)}</span>
          <span class="spacer"></span><a class="btn small" href="#/admin/doc/${x.id}">${I('eye')} Live ansehen</a></div>
        <div class="muted small" style="margin:6px 0 4px">Wer hat wie viel geschrieben?</div>${authorBar(x.authors)}</div>`).join('')
        : '<div class="muted small">Kein gemeinsamer Editor-Tab.</div>'}</div></div>`;
  }

  // ------------------------------------------------------------ Editor-Tab live ansehen (nur lesen)
  async function viewDoc(id) {
    setNav('teams');
    id = Number(id);
    const meta = await api('GET', '/api/docs/' + id);
    const L = getLive();
    view.innerHTML = `<div class="page wide">
      <a href="#/teams" class="muted" id="backLink" style="text-decoration:none">← Zurück</a>
      <div class="row" style="margin-top:8px"><div><h1>${I('file', 22)} ${esc(meta.name)}</h1>
        <p class="muted" style="margin:0">von ${esc(meta.owner.vorname)} <code>${esc(meta.owner.username)}</code>${meta.db ? ` · Datenbank <code>${esc(meta.db)}</code>` : ''}
        ${meta.shared ? ` · <span class="badge acc">${I('team', 13)} gemeinsamer Tab</span>` : ''} · <span class="badge">nur ansehen</span></p></div></div>
      <div class="lv-bar card"><span class="muted small">Gerade im Tab:</span><span id="pres" class="pres"><span class="muted small">–</span></span>
        <span class="spacer"></span><span id="liveState" class="muted small"></span>
        <button class="btn small" id="authBtn" aria-pressed="false">${I('palette')} Wer schrieb was</button></div>
      <div id="authLegend"></div>
      <div class="lv-grid">
        <div class="card lv-editor" id="cmHost"></div>
        <div class="card lv-side"><div class="lv-side-head"><b>Versionen</b><span class="spacer"></span><button class="btn small ghost" id="verReload" title="Neu laden" aria-label="Neu laden">${I('refresh')}</button></div>
          <div id="verList" class="ver-list"><div class="muted small" style="padding:10px">Wird geladen …</div></div></div>
      </div>
      <div id="verView"></div></div>`;
    $('#backLink').addEventListener('click', e => { if (history.length > 1) { e.preventDefault(); history.back(); } });

    // Editor: ein CodeMirror.Doc darf nur an EINEM Editor haengen.
    const ed = CodeMirror($('#cmHost'), { value: '', mode: 'text/x-mariadb', readOnly: true, lineNumbers: true, lineWrapping: true, cursorBlinkRate: -1 });
    let d = null, cmDoc = null, wasOpen = false;
    if (L) {
      wasOpen = L.docs && L.docs.has(id);
      d = L.open(wasOpen ? { ...meta } : { ...meta, readOnly: true, viewer: true });
      // War der Tab schon offen (z. B. eigener Tab im SQL-Labor), haengt d.cm dort – dann eine verknuepfte Kopie nutzen.
      cmDoc = wasOpen ? d.cm.linkedDoc({ sharedHist: false }) : d.cm;
      ed.swapDoc(cmDoc);
      L.want([id]);
    } else {
      ed.setValue(meta.text);
      $('#liveState').textContent = 'Live-Verbindung nicht verfügbar – Stand beim Öffnen.';
    }
    setTimeout(() => ed.refresh(), 0);

    const drawPresence = users => {
      $('#pres').innerHTML = (users || []).map(u => `<span class="uchip"><span class="uchip-sw" style="background:${colorFor(u.username)}"></span>${esc(u.vorname)}${
        u.role === 'teacher' || u.role === 'admin' ? ' <span class="muted small">(Lehrkraft)</span>' : ''}${u.username === state.me.username ? ' <span class="muted small">(du)</span>' : ''}</span>`).join('') || '<span class="muted small">niemand</span>';
    };
    const onPresence = ev => { if (ev.doc === id) drawPresence(ev.users); };
    const onVersions = ev => { if (ev.doc === id) loadVersions(); };
    const onMeta = ev => { if (ev.doc === id && ev.name) { const h = view.querySelector('h1'); if (h) h.innerHTML = I('file', 22) + ' ' + esc(ev.name); } };
    const onConn = () => { const el = $('#liveState'); if (el) el.textContent = ''; };
    const onDisc = () => { const el = $('#liveState'); if (el) el.textContent = 'Verbindung unterbrochen – wird neu aufgebaut …'; };
    if (L) {
      L.on('presence', onPresence); L.on('versions', onVersions); L.on('meta', onMeta); L.on('connected', onConn); L.on('disconnected', onDisc);
      if (d && d.users && d.users.length) drawPresence(d.users);
    }

    let authorsOn = false;
    $('#authBtn').addEventListener('click', async () => {
      if (!d) return;
      authorsOn = !authorsOn;
      $('#authBtn').classList.toggle('active', authorsOn);
      $('#authBtn').setAttribute('aria-pressed', String(authorsOn));
      try {
        const users = await d.showAuthors(authorsOn);
        $('#authLegend').innerHTML = authorsOn && users ? `<div class="card pad-s">${usersLegend(users)}</div>` : '';
      } catch (e) { toast(e.message, 'err'); }
    });

    let current = null;
    async function loadVersions() {
      const box = $('#verList'); if (!box) return;
      try {
        const r = await api('GET', `/api/docs/${id}/versions`);
        box.innerHTML = r.versions.length ? r.versions.map(v => `<button class="ver ${current === v.id ? 'active' : ''}" data-vid="${v.id}">
          <span class="ver-t">${fmtTime(v.created_at)}</span><span class="ver-r">${esc(v.reason || '')}${v.created_by && r.users[v.created_by] ? ' · ' + esc(r.users[v.created_by].vorname) : ''}</span>
          <span class="ver-a">${v.authors.map(a => r.users[a] ? `<i style="background:${colorFor(r.users[a].username)}" title="${esc(r.users[a].vorname)}"></i>` : '').join('')}<span class="muted">${plural(v.len, 'Zeichen', 'Zeichen')}</span></span></button>`).join('')
          : '<div class="muted small" style="padding:10px">Noch keine Versionen. Sie entstehen automatisch alle paar Minuten, wenn sich etwas ändert.</div>';
        box.querySelectorAll('.ver').forEach(b => b.addEventListener('click', () => showVersion(Number(b.dataset.vid))));
      } catch (e) { box.innerHTML = `<div class="muted small" style="padding:10px">${esc(e.message)}</div>`; }
    }
    async function showVersion(vid) {
      current = vid;
      $('#verList').querySelectorAll('.ver').forEach(b => b.classList.toggle('active', Number(b.dataset.vid) === vid));
      try {
        const v = await api('GET', `/api/docs/${id}/versions/${vid}`);
        $('#verView').innerHTML = `<div class="card pad" style="margin-top:14px"><div class="row"><b>Version vom ${fmtTime(v.created_at)}</b><span class="muted small">${esc(v.reason || '')}</span>
          <span class="spacer"></span><button class="btn small" id="verClose">Schließen</button></div>
          ${usersLegend(v.users)}<pre class="authored">${authoredPre(v.text, v.authorship, v.users) || '<span class="muted">(leer)</span>'}</pre></div>`;
        $('#verClose').addEventListener('click', () => { current = null; $('#verView').innerHTML = ''; $('#verList').querySelectorAll('.ver').forEach(b => b.classList.remove('active')); });
        $('#verView').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (e) { toast(e.message, 'err'); }
    }
    $('#verReload').addEventListener('click', loadVersions);
    loadVersions();

    onLeave(() => {
      ed.swapDoc(CodeMirror.Doc(''));
      if (!L) return;
      L.off('presence', onPresence); L.off('versions', onVersions); L.off('meta', onMeta); L.off('connected', onConn); L.off('disconnected', onDisc);
      if (wasOpen) { if (cmDoc && d) d.cm.unlinkDoc(cmDoc); return; }
      if (d && authorsOn) d.showAuthors(false).catch(() => {});
      L.unwant([id]);
      if (typeof L.close === 'function') L.close(id);
    });
  }

  // ------------------------------------------------------------ Lehrkraft-Konten (nur Admin)
  async function viewTeachers() {
    setNav('lehrkraefte');
    const list = await api('GET', '/api/admin/teachers');
    view.innerHTML = `<div class="page">
      <div class="row"><div><h1>Lehrkräfte</h1><p class="muted" style="margin:0">Lehrkräfte können SuS anlegen und alle Ergebnisse einsehen. Lehrkraft-Konten verwaltet nur der Admin.</p></div><span class="spacer"></span>
        <button class="btn primary" id="addT">${I('plus')} Lehrkraft anlegen</button></div>
      <div class="card" style="margin-top:18px">
        <div style="overflow:auto"><table class="list"><thead><tr><th>Name</th><th>Kürzel / Nachname</th><th>Benutzername</th><th>SuS angelegt</th><th>Letzte Anmeldung</th><th>Angelegt</th><th></th></tr></thead>
        <tbody>${list.map(t => `<tr data-id="${t.id}"><td>${onlineDot(t.online, t.id)} <b>${esc(t.vorname)}</b></td><td>${esc(t.kuerzel || '')}</td><td><code>${esc(t.username)}</code></td>
          <td>${t.students}</td><td>${fmtTime(t.last_login)}</td><td>${fmtTime(t.created_at)}${t.created_by_vorname ? ` <span class="muted">von ${esc(t.created_by_vorname)}</span>` : ''}</td>
          <td class="actions-cell"><button class="btn small" data-act="pw">${I('key')} Passwort</button><button class="btn small" data-act="edit" aria-label="Bearbeiten" title="Bearbeiten">${I('pen')}</button><button class="btn small danger" data-act="del">Löschen</button></td></tr>`).join('')}</tbody></table></div>
        ${list.length ? '' : '<div class="empty">Noch keine Lehrkraft-Konten.</div>'}
      </div>
      <div class="card pad" style="margin-top:14px"><b>Was dürfen Lehrkräfte?</b>
        <ul class="muted" style="margin:8px 0 0;padding-left:20px">
          <li>SuS anlegen, bearbeiten, Passwörter und Datenbanken zurücksetzen, Konten löschen</li>
          <li>alle Datenbanken, den Verlauf, den Live-Verlauf und die Teamarbeit einsehen – auch Editor-Tabs live</li>
          <li>SQL im Kontext von SuS ausführen</li>
          <li>wie SuS im SQL-Labor mit eigenem, abgeschottetem Datenbankbereich arbeiten</li>
          <li><b>nicht:</b> Lehrkraft-Konten oder das Admin-Konto verwalten</li></ul></div></div>`;
    watchOnline();
    $('#addT').addEventListener('click', () => {
      modal(`<h2>Lehrkraft anlegen</h2><p class="muted">Der Benutzername wird aus dem Vornamen erzeugt (wie bei SuS), das Passwort zufällig. Es wird nur einmal angezeigt.</p>
        <label for="tv">Vorname</label><input type="text" id="tv" autocomplete="off">
        <label for="tk">Nachname oder Kürzel (optional)</label><input type="text" id="tk" autocomplete="off" placeholder="z. B. Müller oder MÜL">
        <div class="actions"><button class="btn" data-close>Abbrechen</button><button class="btn primary" id="ok">Anlegen</button></div>`, (m, close) => {
        $('#ok', m).addEventListener('click', async () => {
          const vorname = $('#tv', m).value.trim();
          if (!vorname) { toast('Bitte einen Vornamen eingeben.', 'err'); return; }
          $('#ok', m).disabled = true;
          try {
            const r = await api('POST', '/api/admin/teachers', { vorname, kuerzel: $('#tk', m).value.trim() });
            close(); showCredentials([r.created], 'Lehrkraft angelegt', { nav: 'lehrkraefte', href: '#/lehrkraefte' });
          } catch (e) { toast(e.message, 'err'); $('#ok', m).disabled = false; }
        });
      });
    });
    view.querySelectorAll('tr[data-id] [data-act]').forEach(b => b.addEventListener('click', async () => {
      const t = list.find(x => x.id === Number(b.closest('tr').dataset.id));
      const act = b.dataset.act;
      try {
        if (act === 'pw') {
          if (!(await confirmBox('Passwort zurücksetzen?', `${esc(t.vorname)} bekommt ein neues Passwort und wird überall abgemeldet.`, 'Neues Passwort erzeugen'))) return;
          const r = await api('POST', `/api/admin/teachers/${t.id}/password`, {});
          showSecret('Neues Passwort', r.username, r.password);
        } else if (act === 'edit') {
          modal(`<h2>Lehrkraft bearbeiten</h2><label for="ev">Vorname</label><input type="text" id="ev" value="${esc(t.vorname)}">
            <label for="ek">Nachname oder Kürzel</label><input type="text" id="ek" value="${esc(t.kuerzel || '')}">
            <div class="actions"><button class="btn" data-close>Abbrechen</button><button class="btn primary" id="ok">Speichern</button></div>`, (m, close) => {
            $('#ok', m).addEventListener('click', async () => {
              try { await api('POST', `/api/admin/teachers/${t.id}/update`, { vorname: $('#ev', m).value, kuerzel: $('#ek', m).value }); close(); viewTeachers(); }
              catch (e) { toast(e.message, 'err'); }
            });
          });
        } else if (act === 'del') {
          if (!(await confirmBox('Lehrkraft-Konto löschen?', `Das Konto <code>${esc(t.username)}</code> mit allen eigenen Datenbanken und Editor-Tabs wird endgültig gelöscht. Die angelegten SuS bleiben erhalten.`, 'Endgültig löschen', true))) return;
          await api('POST', `/api/admin/teachers/${t.id}/delete`, {});
          toast('Gelöscht.', 'ok'); viewTeachers();
        }
      } catch (e) { toast(e.message, 'err'); }
    }));
  }

  // ------------------------------------------------------------ Registrierung
  navItems.push(
    { id: 'admin', label: 'Schüler:innen', staff: true, order: 50 },
    { id: 'teams', label: 'Teamarbeit', staff: true, order: 60 },
    { id: 'feed', label: 'Live-Verlauf', staff: true, order: 70 },
    { id: 'lehrkraefte', label: 'Lehrkräfte', staff: true, admin: true, order: 80 });
  routes.admin = parts => {
    if (!isStaff()) return false;
    if (parts[1] === 'sus' && parts[2]) return viewStudent(parts[2], parts[3]);
    if (parts[1] === 'doc' && parts[2]) return viewDoc(parts[2]);
    return viewAdmin();
  };
  routes.teams = () => (isStaff() ? viewTeams() : false);
  routes.feed = () => (isStaff() ? viewFeed() : false);
  routes.lehrkraefte = () => (isAdmin() ? viewTeachers() : false);
})();
