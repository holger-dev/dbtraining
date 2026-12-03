/* SQL-Labor – Arbeitsplatz: SQL-Editor mit Live-Tabs, Teamarbeit, Versionen, Layout, Tour und Tutorial */
(function () {
  'use strict';
  const I = window.Icons.ic;
  const { $, esc, api, toast, modal, confirmBox, fmtBytes, fmtTime, renderRun, state, setNav, navItems, routes } = window.SQLLabor;
  const view = window.SQLLabor.view;
  const Live = window.Live;

  // ------------------------------------------------------------ Arbeitsplatz (SuS und Lehrkraft)
  const LS = k => `sqllabor:${state.me.username}:${k}`;
  function lsGet(k, d) { try { const v = localStorage.getItem(LS(k)); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(LS(k), v); } catch (e) { /* egal */ } }
  function lsJson(k, d) { try { const v = JSON.parse(lsGet(k, 'null')); return v === null ? d : v; } catch (e) { return d; } }

  // Betriebssystem erkennen, damit die Tastenkuerzel richtig angezeigt werden
  const IS_MAC = /Mac|iPhone|iPad|iPod/i.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || navigator.userAgent);
  const K = IS_MAC
    ? { mod: '⌘', shift: '⇧', alt: '⌥', ctrl: '⌃', enter: '↩', space: 'Leertaste', hintKey: '⌥' }
    : { mod: 'Strg', shift: 'Umschalt', alt: 'Alt', ctrl: 'Strg', enter: 'Enter', space: 'Leertaste', hintKey: 'Strg' };
  const kbd = (...keys) => keys.map(k => `<kbd>${esc(k)}</kbd>`).join(IS_MAC ? ' ' : '+');
  const SHORTCUTS = () => [
    [kbd(K.mod, K.enter), 'Alles im Tab ausführen'],
    [kbd(K.mod, K.shift, K.enter), 'Markierung bzw. Anweisung unter dem Cursor ausführen'],
    [kbd(K.hintKey, K.space), 'Vorschläge für Befehle, Tabellen und Spalten'],
    [kbd(K.mod, '/'), 'Zeile(n) aus- bzw. einkommentieren'],
    [kbd(K.alt, 'T'), 'Neuer Abfrage-Tab'],
    [kbd(K.alt, 'B'), 'Seitenleiste ein-/ausblenden'],
  ];

  const ICON = {
    side: I('side', 18), swap: I('swap', 18), below: I('below', 18), right: I('right', 18), reset: I('reset', 18),
    snap: I('snap', 15), team: I('team', 15), book: I('book', 18), clock: I('versions', 18), pen: I('pen', 18), trash: I('trash', 15),
    split: I('columns', 18),
  };

  async function refreshDbs() {
    const r = await api('GET', '/api/dbs');
    state.dbs = r.dbs; state.defaultDb = r.defaultDb;
    const has = n => state.dbs.some(d => d.name === n);
    if (!state.db || !has(state.db)) {
      const saved = lsGet('db', r.defaultDb);
      state.db = has(saved) ? saved : has(r.defaultDb) ? r.defaultDb : (state.dbs[0] ? state.dbs[0].name : null);
    }
  }

  async function refreshSchema() {
    if (!state.db) { state.schema = []; return; }
    try { state.schema = (await api('GET', '/api/schema?db=' + encodeURIComponent(state.db))).tables; } catch (e) { state.schema = []; }
    if (state.editor) {
      const tables = {};
      for (const t of state.schema) tables[t.name] = t.columns.map(c => c.name);
      state.editor.setOption('hintOptions', { tables, completeSingle: false });
    }
  }

  function renderSidebar() {
    const list = $('#dblist');
    if (!list) return;
    const own = state.dbs.filter(d => !d.owner), shared = state.dbs.filter(d => d.owner);
    const item = d => {
      const team = d.owner ? `<span class="dbsub">${I('team', 12)} von ${esc(d.owner.vorname)}</span>` : (d.members && d.members.length ? `<span class="dbsub">${I('team', 12)} ${d.members.map(m => esc(m.vorname)).join(', ')}</span>` : '');
      return `<div class="dbitem ${d.name === state.db ? 'active' : ''} ${d.owner ? 'shared' : ''}">
        <button class="dbpick" data-db="${esc(d.name)}" title="Auswählen"><span class="dbn">${esc(d.name)}</span>${team}</button><span class="cnt" title="Tabellen">${d.tables}</span>
        <span class="dbacts"><button class="dbact" data-share="${esc(d.name)}" title="${d.owner ? 'Team anzeigen' : 'Mit anderen teilen'}" aria-label="Teilen">${ICON.team}</button>
        <button class="dbact" data-snap="${esc(d.name)}" title="Sicherungspunkte" aria-label="Sicherungspunkte">${ICON.snap}</button>
        ${d.owner ? '' : `<button class="dbact del" data-del="${esc(d.name)}" title="Datenbank löschen" aria-label="Datenbank ${esc(d.name)} löschen">${ICON.trash}</button>`}</span></div>`;
    };
    list.innerHTML = (own.length ? own.map(item).join('') : '<div class="empty" style="padding:8px">Keine eigene Datenbank – lege mit „Neu“ eine an.</div>') +
      (shared.length ? '<div class="dbgroup">Geteilt mit mir</div>' + shared.map(item).join('') : '');
    list.querySelectorAll('.dbpick').forEach(b => b.addEventListener('click', () => selectDb(b.dataset.db)));
    list.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); dropDb(b.dataset.del); }));
    list.querySelectorAll('[data-share]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); shareDialog(b.dataset.share); }));
    list.querySelectorAll('[data-snap]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); snapshotDialog(b.dataset.snap); }));
    $('#curDb').textContent = state.db || '–';
    $('#treeDb').textContent = state.db || '';
    const body = $('#tree');
    if (!state.db) { body.innerHTML = '<div class="empty">Keine Datenbank ausgewählt.</div>'; return; }
    if (!state.schema.length) {
      body.innerHTML = `<div class="empty">Noch keine Tabellen in <b>${esc(state.db)}</b>.<br><br>Lege eine Tabelle mit <code>CREATE TABLE</code> an oder lade eine <a href="#/beispiele">Beispiel-Datenbank</a>.</div>`;
      return;
    }
    body.innerHTML = state.schema.map(t => `
      <div class="tree-table">
        <button data-t="${esc(t.name)}" title="Klick: Spalten zeigen · Doppelklick: SELECT einfügen"><span class="tico">${t.view ? I('view', 14) : I('table', 14)}</span>${esc(t.name)}<span class="cnt">${t.rows === null ? '' : '~' + t.rows}</span></button>
        <ul class="${lsGet('open:' + t.name, '0') === '1' ? '' : 'hidden'}">${t.columns.map(c => `<li>${c.pk ? '<span class="key pk">PK</span>' : ''}${c.fk ? `<span class="key fk" title="→ ${esc(c.fk)}">FK</span>` : ''}<span>${esc(c.name)}</span><span class="t">${esc(c.type)}</span></li>`).join('')}</ul>
      </div>`).join('');
    body.querySelectorAll('.tree-table > button').forEach(b => {
      b.addEventListener('click', () => { const ul = b.nextElementSibling; ul.classList.toggle('hidden'); lsSet('open:' + b.dataset.t, ul.classList.contains('hidden') ? '0' : '1'); });
      b.addEventListener('dblclick', () => appendToEditor(`SELECT * FROM \`${b.dataset.t}\`;`));
    });
  }

  function appendToEditor(text) {
    const ed = state.editor; if (!ed) return;
    const doc = ed.getDoc(); const last = doc.lastLine(); const lastText = doc.getLine(last);
    doc.replaceRange((lastText.trim() ? '\n' : '') + text, { line: last, ch: lastText.length }, undefined, '+app');
    ed.focus(); ed.setCursor(doc.lastLine());
  }

  async function selectDb(name, fromTab) {
    state.db = name; if (name) lsSet('db', name);
    const t = activeTab();
    if (t && !fromTab && t.meta.mine && !t.meta.shared && t.meta.db !== name) saveTabDb(t);
    await refreshSchema();
    renderSidebar();
    tutorialCheck();
  }

  // ---------- Abfrage-Tabs (liegen auf dem Server und synchronisieren sich live)
  const tabsState = { list: [], active: null, results: {} };
  const liveDoc = id => state.live && state.live.docs.get(id);
  function activeTab() { return liveDoc(tabsState.active); }
  function tabOrderSave() { lsSet('tabOrder', JSON.stringify(tabsState.list)); }

  async function loadDocs() {
    let rows = await api('GET', '/api/docs');
    if (!rows.some(r => r.mine)) { // erster Start (oder Umzug aus Version 1)
      const text = lsGet('editor', '-- Dein SQL hier, z. B.:\nSHOW TABLES;\n');
      const d = await api('POST', '/api/docs', { name: 'Abfrage 1', text });
      rows = rows.concat([d]);
    }
    for (const r of rows) {
      const d = state.live.open(r);
      d.meta.name = r.name; d.meta.db = r.db; d.meta.shared = r.shared; d.meta.mine = r.mine; d.meta.owner = r.owner;
    }
    for (const [id, d] of [...state.live.docs]) if (!d.meta.viewer && !rows.some(r => r.id === id)) { state.live.close(id); delete tabsState.results[id]; }
    const hidden = lsJson('hiddenDocs', []);
    const order = lsJson('tabOrder', []);
    const pos = id => { const i = order.indexOf(id); return i < 0 ? 1e6 + id : i; };
    tabsState.list = rows.map(r => r.id).filter(id => !hidden.includes(id)).sort((a, b) => pos(a) - pos(b));
    if (!tabsState.list.length) tabsState.list = [rows[0].id];
    state.live.want(tabsState.list);
    const saved = Number(lsGet('activeDoc', 0));
    if (!tabsState.list.includes(tabsState.active)) tabsState.active = tabsState.list.includes(saved) ? saved : tabsState.list[0];
    syncPanes();
  }

  function welcomeHtml() {
    return `<div class="welcome"><h3>Willkommen im SQL-Labor, ${esc(state.me.vorname)}!</h3>
      Schreibe oben SQL und drücke ${kbd(K.mod, K.enter)}. Mehrere Anweisungen trennst du mit <code>;</code>.<br>
      Deine Datenbanken heißen immer <code>${esc(state.me.username)}_…</code> – neu hier? Starte das <a href="#" data-tut>Tutorial</a>,
      öffne das <a href="#" data-learn>Lernmaterial neben dem Editor</a> oder lade eine <a href="#/beispiele">Beispiel-Datenbank</a> (z. B. den Streamingdienst FlixBox).
      Mit ${I('team', 13)} arbeitest du mit anderen zusammen an einer Datenbank.</div>`;
  }
  // Name anzeigen; den Benutzernamen nur, wenn er sich vom Vornamen unterscheidet (z. B. anna2)
  const nameKey = v => String(v || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  const whoName = u => esc(u.vorname) + (u.username && nameKey(u.vorname) !== u.username ? ` <span class="muted small">(${esc(u.username)})</span>` : '');
  const roleBadge = u => u.role === 'teacher' ? ' <span class="badge acc">Lehrkraft</span>' : (u.role === 'admin' ? ' <span class="badge acc">Admin</span>' : '');
  const avatar = (u, cls) => `<span class="av ${cls || ''}" style="background:${Live.colorFor(u.username)}" title="${esc(u.vorname)} (${esc(u.username)})">${esc((u.vorname || '?').slice(0, 1).toUpperCase())}</span>`;

  function renderTabs() {
    const bar = $('#qtabs'); if (!bar) return;
    bar.innerHTML = tabsState.list.map(id => {
      const d = liveDoc(id); if (!d) return '';
      const others = d.users.filter(u => u.username !== state.me.username);
      const closable = tabsState.list.length > 1 || !d.meta.mine;
      const inOther = split.on && split.panes.some((p, i) => i !== split.focus && p.id === id);
      return `<div class="qtab ${id === tabsState.active ? 'active' : ''} ${inOther ? 'inpane' : ''} ${d.meta.shared ? 'shared' : ''}" draggable="true" data-id="${id}"
          title="${d.meta.shared ? `Gemeinsamer Tab (${esc(d.meta.db)}) · ` : ''}Doppelklick: umbenennen · Ziehen: verschieben">
        ${d.meta.shared ? `<span class="qico">${I('team', 13)}</span>` : ''}<span class="qn">${esc(d.meta.name)}</span>
        ${others.length ? `<span class="qav">${others.slice(0, 3).map(u => avatar(u, 'xs')).join('')}</span>` : ''}
        ${closable ? `<button class="qx" data-x="${id}" title="${d.meta.mine ? 'Tab schließen' : 'Tab ausblenden'}" aria-label="Tab schließen">${I('x', 13)}</button>` : ''}</div>`;
    }).join('') + `<button class="qadd" id="qadd" title="Neuer Tab (${IS_MAC ? '⌥T' : 'Alt+T'})" aria-label="Neuer Tab">${I('plus')}</button>`;
    bar.querySelectorAll('.qtab').forEach(el => {
      const id = Number(el.dataset.id);
      el.addEventListener('click', e => { if (!e.target.closest('.qx')) switchTab(id); });
      el.addEventListener('dblclick', () => renameTab(id));
      el.addEventListener('dragstart', e => { e.dataTransfer.setData('text/x-tab', String(id)); e.dataTransfer.effectAllowed = 'move'; el.classList.add('dragging'); });
      el.addEventListener('dragend', () => el.classList.remove('dragging'));
      el.addEventListener('dragover', e => { e.preventDefault(); const r = el.getBoundingClientRect(); const after = e.clientX >= r.left + r.width / 2; el.classList.toggle('drop-before', !after); el.classList.toggle('drop-after', after); });
      el.addEventListener('dragleave', () => el.classList.remove('drop-before', 'drop-after'));
      el.addEventListener('drop', e => {
        e.preventDefault(); const from = Number(e.dataTransfer.getData('text/x-tab')); const after = el.classList.contains('drop-after');
        el.classList.remove('drop-before', 'drop-after');
        if (!from || from === id) return;
        tabsState.list = tabsState.list.filter(x => x !== from);
        let i = tabsState.list.indexOf(id); if (after) i++;
        tabsState.list.splice(i, 0, from); tabOrderSave(); renderTabs();
      });
    });
    bar.querySelectorAll('.qx').forEach(b => b.addEventListener('click', () => closeTab(Number(b.dataset.x))));
    $('#qadd').addEventListener('click', () => newTab());
    renderPresence();
  }

  function renderPresence() {
    const el = $('#presence'); if (!el) return;
    const d = activeTab();
    const others = d ? d.users.filter(u => u.username !== state.me.username) : [];
    const staff = others.filter(u => u.role === 'admin' || u.role === 'teacher');
    el.innerHTML = others.length ? `${others.map(u => avatar(u)).join('')}<span class="muted">${others.length === 1 ? esc(others[0].vorname) + ' ist hier' : others.length + ' sind hier'}${staff.length ? ' · ' + I('eye', 13) + ' Lehrkraft schaut zu' : ''}</span>` : '';
    const shared = d && d.meta.shared;
    $('#authBtn').classList.toggle('hidden', !shared);
    $('#authBtn').classList.toggle('on', !!(d && d.authorMarks));
  }

  async function switchTab(id) {
    const d = liveDoc(id); if (!d || !state.editor) return;
    if (split.on) {
      const o = 1 - split.focus;
      if (split.panes[o].id === id && split.panes[o].ed.getDoc() === d.cm) return focusPane(o);
    }
    const same = id === tabsState.active && state.editor.getDoc() === d.cm;
    tabsState.active = id; lsSet('activeDoc', String(id));
    if (!same) state.editor.swapDoc(d.cm);
    if (split.on) { split.panes[split.focus].id = id; saveSplit(); renderPaneHeads(); }
    $('#resOut').innerHTML = tabsState.results[id] || welcomeHtml();
    bindWelcome();
    renderTabs();
    if (d.meta.db && d.meta.db !== state.db && state.dbs.some(x => x.name === d.meta.db)) await selectDb(d.meta.db, true);
    else if (!d.meta.shared && d.meta.mine && d.meta.db !== state.db) saveTabDb(d);
    state.editor.focus();
  }
  let dbSaveTimer = null;
  function saveTabDb(d) {
    d.meta.db = state.db;
    clearTimeout(dbSaveTimer);
    dbSaveTimer = setTimeout(() => api('POST', `/api/docs/${d.id}/meta`, { db: state.db || null }).catch(() => {}), 400);
  }

  async function newTab(sql, name, opts = {}) {
    let n = 1; const names = tabsState.list.map(id => liveDoc(id) && liveDoc(id).meta.name);
    while (names.includes('Abfrage ' + n)) n++;
    try {
      const shareDb = opts.shared ? state.db : null;
      const r = await api('POST', '/api/docs', { name: name || 'Abfrage ' + n, text: sql || '', db: shareDb || state.db || null, shared: !!opts.shared });
      const d = state.live.open(r);
      d.meta.mine = true;
      if (sql && opts.src) d.mark(CodeMirror.Pos(0, 0), d.cm.posFromIndex(sql.length), opts.src);
      tabsState.list.push(r.id); tabOrderSave(); state.live.want([r.id]);
      await switchTab(r.id);
      return d;
    } catch (e) { toast(e.message, 'err'); return null; }
  }
  async function closeTab(id) {
    const d = liveDoc(id); if (!d) return;
    if (!d.meta.mine) {
      const hidden = lsJson('hiddenDocs', []); hidden.push(id); lsSet('hiddenDocs', JSON.stringify(hidden));
      toast('Team-Tab ausgeblendet. Über „Team“ kannst du ihn wieder einblenden.');
    } else {
      const text = d.cm.getValue();
      const extra = d.meta.shared ? ' Er wird auch für alle im Team gelöscht.' : '';
      if (text.trim().length > 40 || d.meta.shared) {
        const ok = await confirmBox('Tab löschen?', `Der Tab „${esc(d.meta.name)}“ wird mit seinem SQL-Text gelöscht.${extra} Ältere Stände findest du vorher unter „Versionen“.`, 'Löschen', true);
        if (!ok) return;
      }
      try { await api('POST', `/api/docs/${id}/delete`, {}); } catch (e) { toast(e.message, 'err'); return; }
      state.live.close(id);
    }
    const i = tabsState.list.indexOf(id);
    tabsState.list = tabsState.list.filter(x => x !== id); tabOrderSave(); state.live.unwant([id]);
    delete tabsState.results[id];
    if (!tabsState.list.length) { if (split.on) closeSplit(); await newTab(); return; }
    if (paneRelease(id)) { await switchTab(tabsState.active); return; }
    if (tabsState.active === id) await switchTab(tabsState.list[Math.max(0, i - 1)]); else renderTabs();
  }
  function renameTab(id) {
    const d = liveDoc(id); if (!d) return;
    modal(`<h2>Tab umbenennen</h2><label for="tn">Name</label><input type="text" id="tn" maxlength="40" value="${esc(d.meta.name)}">
      <div class="actions"><button class="btn" data-close>Abbrechen</button><button class="btn primary" id="ok">Speichern</button></div>`, (m, close) => {
      const go = async () => {
        const v = $('#tn', m).value.trim();
        if (v) { d.meta.name = v.slice(0, 40); renderTabs(); api('POST', `/api/docs/${id}/meta`, { name: d.meta.name }).catch(e => toast(e.message, 'err')); }
        close();
      };
      $('#ok', m).addEventListener('click', go);
      $('#tn', m).addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
      setTimeout(() => $('#tn', m).select(), 0);
    });
  }

  // ---------- Live-Client (einmal pro Seitenaufruf)
  let dbTimer = null, lastDbToast = 0;
  function initLive() {
    const existing = state.live;
    const L = existing || new Live.LiveClient(api, state.me);
    state.live = L;
    L.on('docs', async () => { if (!$('#qtabs')) return; await loadDocs(); if (!liveDoc(tabsState.active)) await switchTab(tabsState.list[0]); else renderTabs(); });
    L.on('meta', ev => { const d = liveDoc(ev.doc); if (d) { d.meta.name = ev.name; d.meta.db = ev.db; d.meta.shared = ev.shared; renderTabs(); } });
    L.on('presence', ev => { if (ev.doc === tabsState.active || tabsState.list.includes(ev.doc)) renderTabs(); });
    L.on('error', msg => toast(msg, 'err'));
    L.on('invite', ev => { refreshTeamBadge(); toast(`${ev.from} lädt dich zur Datenbank ${ev.db} ein. Öffne „Team“ oben rechts.`, 'ok'); });
    L.on('shares', () => { refreshTeamBadge(); if ($('#dblist')) refreshDbs().then(renderSidebar); });
    L.on('dbchange', ev => {
      clearTimeout(dbTimer);
      dbTimer = setTimeout(async () => {
        if (!$('#dblist')) return;
        await refreshDbs();
        if (!ev.db || ev.db === state.db) await refreshSchema();
        renderSidebar();
      }, 250);
      if (ev.by && ev.by !== state.me.username && ev.db && Date.now() - lastDbToast > 8000 && $('#dblist')) { lastDbToast = Date.now(); toast(`${ev.vorname || ev.by} hat ${ev.db} geändert.`); }
    });
    L.on('remotechange', d => { if (d.id === tabsState.active) renderPresence(); });
    if (!existing) L.connect();
    refreshTeamBadge();
    $('#teamBtn').addEventListener('click', teamDialog);
  }
  window.SQLLabor.onInit.push(() => initLive());
  // Editor vor jedem Seitenwechsel vom Dokument loesen (ein CodeMirror.Doc darf nur an einem Editor haengen)
  window.SQLLabor.beforeRoute.push(() => {
    for (const p of split.panes) { try { p.ed.swapDoc(CodeMirror.Doc('')); } catch (e) { /* egal */ } }
    if (state.editor) { try { state.editor.swapDoc(CodeMirror.Doc('')); } catch (e) { /* egal */ } }
    split.on = false; split.panes = []; split.focus = 0;
    if (learnPane) { try { learnPane.destroy(); } catch (e) { /* egal */ } learnPane = null; }
    const t = $('#tut'); if (t && !location.hash.startsWith('#/sql')) t.remove();
  });

  // ---------- Teamarbeit
  async function refreshTeamBadge() {
    try {
      const s = await api('GET', '/api/shares');
      const b = $('#teamBadge');
      b.textContent = s.incoming.length; b.classList.toggle('hidden', !s.incoming.length);
      return s;
    } catch (e) { return null; }
  }

  async function teamDialog() {
    const s = await api('GET', '/api/shares');
    const hidden = lsJson('hiddenDocs', []);
    const hiddenDocs = hidden.map(id => liveDoc(id)).filter(Boolean);
    modal(`<h2>${I('team', 22)} Teamarbeit</h2>
      <p class="muted">Teile eine deiner Datenbanken mit anderen: Alle im Team können darin SQL ausführen und in gemeinsamen Tabs live zusammen schreiben. Deine Lehrkraft sieht, wer wen eingeladen hat und wer was gemacht hat.</p>
      ${s.incoming.length ? `<h3>Einladungen</h3>${s.incoming.map(i => `<div class="team-row"><span>${avatar(i)} <b>${esc(i.vorname)}</b> lädt dich zu <code>${esc(i.db_name)}</code> ein</span><span class="spacer"></span>
        <button class="btn small primary" data-acc="${i.id}">Annehmen</button><button class="btn small" data-dec="${i.id}">Ablehnen</button></div>`).join('')}` : ''}
      <h3>Meine Teams</h3>
      ${s.teams.length ? s.teams.map(t => `<div class="team-row"><span>${avatar(t)} <code>${esc(t.db_name)}</code> <span class="muted">von ${esc(t.vorname)}</span></span><span class="spacer"></span>
        <button class="btn small" data-open="${esc(t.db_name)}">Öffnen</button><button class="btn small danger" data-leave="${t.id}">Verlassen</button></div>`).join('') : '<p class="muted">Du bist noch in keinem fremden Team.</p>'}
      <h3>Meine geteilten Datenbanken</h3>
      ${s.outgoing.length ? s.outgoing.map(o => `<div class="team-row"><span><code>${esc(o.db_name)}</code> → ${avatar(o)} ${esc(o.vorname)} <span class="badge ${o.status === 'accepted' ? 'ok' : ''}">${o.status === 'accepted' ? 'im Team' : 'eingeladen'}</span></span><span class="spacer"></span>
        <button class="btn small danger" data-rm="${o.id}">Entfernen</button></div>`).join('') : '<p class="muted">Noch nichts geteilt. Im SQL-Labor findest du an jeder Datenbank links das Symbol ' + I('team', 13) + '.</p>'}
      ${hiddenDocs.length ? `<h3>Ausgeblendete Team-Tabs</h3>${hiddenDocs.map(d => `<div class="team-row"><span>${I('team', 13)} ${esc(d.meta.name)} <code>${esc(d.meta.db || '')}</code></span><span class="spacer"></span><button class="btn small" data-unhide="${d.id}">Wieder anzeigen</button></div>`).join('')}` : ''}
      <div class="actions"><button class="btn" data-close>Schließen</button></div>`, (m, close) => {
      const act = async (fn, msg) => { try { await fn(); if (msg) toast(msg, 'ok'); close(); refreshTeamBadge(); if ($('#dblist')) { await refreshDbs(); renderSidebar(); } } catch (e) { toast(e.message, 'err'); } };
      m.querySelectorAll('[data-acc]').forEach(b => b.addEventListener('click', () => act(async () => {
        const r = await api('POST', `/api/shares/${b.dataset.acc}/accept`, {});
        if ($('#dblist')) { await refreshDbs(); await selectDb(r.db); }
      }, 'Willkommen im Team!')));
      m.querySelectorAll('[data-dec]').forEach(b => b.addEventListener('click', () => act(() => api('POST', `/api/shares/${b.dataset.dec}/decline`, {}), 'Einladung abgelehnt.')));
      m.querySelectorAll('[data-leave]').forEach(b => b.addEventListener('click', () => act(() => api('POST', `/api/shares/${b.dataset.leave}/remove`, {}), 'Team verlassen.')));
      m.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => act(() => api('POST', `/api/shares/${b.dataset.rm}/remove`, {}), 'Entfernt.')));
      m.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => { close(); lsSet('db', b.dataset.open); if ($('#dblist')) selectDb(b.dataset.open); else location.hash = '#/sql'; }));
      m.querySelectorAll('[data-unhide]').forEach(b => b.addEventListener('click', () => {
        lsSet('hiddenDocs', JSON.stringify(lsJson('hiddenDocs', []).filter(x => x !== Number(b.dataset.unhide))));
        close(); if ($('#qtabs')) loadDocs().then(() => switchTab(Number(b.dataset.unhide)));
      }));
    });
  }

  // Einladbare Personen gruppieren: Lehrkräfte, dann SuS nach Gruppe
  function mateGroups(list) {
    const g = new Map();
    for (const u of list) {
      const k = u.role === 'student' ? (u.gruppe || 'Ohne Gruppe') : 'Lehrkräfte';
      if (!g.has(k)) g.set(k, []); g.get(k).push(u);
    }
    return [...g.entries()].sort((a, b) => (a[0] === 'Lehrkräfte' ? -1 : b[0] === 'Lehrkräfte' ? 1 : a[0] === 'Ohne Gruppe' ? 1 : b[0] === 'Ohne Gruppe' ? -1 : a[0].localeCompare(b[0], 'de')));
  }

  async function shareDialog(dbName) {
    const d = state.dbs.find(x => x.name === dbName); if (!d) return;
    if (d.owner) { // fremde Datenbank
      modal(`<h2>${I('team', 22)} Team ${esc(dbName)}</h2><p>Diese Datenbank gehört ${avatar(d.owner)} <b>${esc(d.owner.vorname)}</b>.</p>
        ${d.members.length ? `<p>Außerdem im Team: ${d.members.map(u => avatar(u) + ' ' + esc(u.vorname)).join(', ')}</p>` : ''}
        <div class="actions"><button class="btn danger" id="leave">Team verlassen</button><button class="btn" id="tabBtn">${I('plus')} Gemeinsamer Tab</button><button class="btn primary" data-close>Schließen</button></div>`, (m, close) => {
        $('#leave', m).addEventListener('click', async () => {
          const ok = await confirmBox('Team verlassen?', `Du hast danach keinen Zugriff mehr auf <code>${esc(dbName)}</code>.`, 'Verlassen', true);
          if (!ok) return;
          try { await api('POST', `/api/shares/${d.share}/remove`, {}); close(); toast('Team verlassen.', 'ok'); state.db = null; await refreshDbs(); await selectDb(state.db); } catch (e) { toast(e.message, 'err'); }
        });
        $('#tabBtn', m).addEventListener('click', async () => { close(); await selectDb(dbName); await newTab(`-- Gemeinsamer Tab für ${dbName}\n`, 'Team ' + dbName.split('_').slice(1).join('_'), { shared: true }); });
      });
      return;
    }
    const mates = await api('GET', '/api/classmates');
    const has = new Set(d.members.map(m => m.username));
    modal(`<h2>${I('team', 22)} ${esc(dbName)} teilen</h2>
      <p class="muted">Wen du einlädst, kann nach dem Annehmen in dieser Datenbank SQL ausführen, Tabellen ändern und in gemeinsamen Tabs live mitschreiben. Deine anderen Datenbanken bleiben privat.</p>
      ${d.members.length ? `<h3>Im Team</h3>${d.members.map(u => `<div class="team-row"><span>${avatar(u)} ${whoName(u)} <span class="badge ${u.status === 'accepted' ? 'ok' : ''}">${u.status === 'accepted' ? 'im Team' : 'eingeladen'}</span></span><span class="spacer"></span><button class="btn small danger" data-rm="${u.share}">Entfernen</button></div>`).join('')}` : ''}
      <h3>Einladen</h3>
      ${mates.length ? `<input type="search" id="mq" placeholder="Name oder Gruppe suchen …"><div class="mates" id="mates">${mateGroups(mates.filter(u => !has.has(u.username))).map(([title, list]) => `<div class="mate-h">${esc(title)}</div>` + list.map(u => `<label class="mate" data-n="${esc((u.vorname + ' ' + u.username + ' ' + (u.gruppe || '')).toLowerCase())}">
          <input type="checkbox" value="${u.id}"> ${avatar(u)} <span>${whoName(u)}${roleBadge(u)}</span>${state.live.online.has(u.id) ? '<span class="online-dot" title="gerade online"></span>' : ''}</label>`).join('')).join('')}</div>
        <label class="chk"><input type="checkbox" id="mkTab" checked> Gemeinsamen Tab für diese Datenbank anlegen</label>` : '<p class="muted">Es gibt noch keine anderen Konten.</p>'}
      <div class="actions"><button class="btn" data-close>Schließen</button>${mates.length ? '<button class="btn primary" id="inv">Einladen</button>' : ''}</div>`, (m, close) => {
      m.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', async () => { try { await api('POST', `/api/shares/${b.dataset.rm}/remove`, {}); close(); toast('Entfernt.', 'ok'); await refreshDbs(); renderSidebar(); } catch (e) { toast(e.message, 'err'); } }));
      const q = $('#mq', m);
      if (q) q.addEventListener('input', () => {
        m.querySelectorAll('.mate').forEach(l => l.classList.toggle('hidden', !l.dataset.n.includes(q.value.toLowerCase())));
        m.querySelectorAll('.mate-h').forEach(h => { let n = h.nextElementSibling, any = false; while (n && n.classList.contains('mate')) { if (!n.classList.contains('hidden')) any = true; n = n.nextElementSibling; } h.classList.toggle('hidden', !any); });
      });
      const inv = $('#inv', m);
      if (inv) inv.addEventListener('click', async () => {
        const users = [...m.querySelectorAll('.mate input:checked')].map(i => Number(i.value));
        if (!users.length) { toast('Bitte mindestens eine Person auswählen.', 'err'); return; }
        try {
          const r = await api('POST', '/api/shares/invite', { db: dbName, users, createDoc: $('#mkTab', m).checked });
          close(); toast(`${r.invited} Einladung(en) verschickt. Sobald angenommen wird, könnt ihr zusammen arbeiten.`, 'ok');
          await refreshDbs(); renderSidebar(); await loadDocs(); renderTabs();
        } catch (e) { toast(e.message, 'err'); }
      });
    });
  }

  // ---------- Versionen eines Tabs (wer hat was wann geschrieben)
  function authoredHtml(text, runsJson, users) {
    let runs; try { runs = JSON.parse(runsJson || '[]'); } catch (e) { runs = []; }
    let i = 0, h = '';
    for (const [uid, n] of runs) {
      const u = users[uid]; const part = esc(text.slice(i, i + n)); i += n;
      h += u ? `<span class="au" style="--c:${Live.colorFor(u.username)}" title="${esc(u.vorname)}">${part}</span>` : part;
    }
    return h + esc(text.slice(i));
  }
  function legend(users) {
    return Object.values(users).map(u => `<span class="leg"><span class="sw" style="background:${Live.colorFor(u.username)}"></span>${esc(u.vorname)}</span>`).join('');
  }
  async function versionsDialog() {
    const d = activeTab(); if (!d) return;
    let sel = null;
    const close = modal(`<div class="ver-head"><h2>${I('versions', 22)} Versionen: ${esc(d.meta.name)}</h2><span class="spacer"></span>
        <input type="text" id="vl" placeholder="Name (optional)" maxlength="60"><button class="btn small primary" id="vs">Jetzt speichern</button></div>
      <p class="muted" style="margin-top:0">Alle paar Minuten wird automatisch eine Version gespeichert. Farben zeigen, wer welchen Text geschrieben hat.</p>
      <div class="ver-wrap"><div class="ver-list" id="vlist"></div><div class="ver-prev"><div class="ver-legend" id="vleg"></div><pre id="vpre" class="muted">Wähle links eine Version.</pre>
        <div class="row"><button class="btn small" id="vnew" disabled>Als neuen Tab öffnen</button><span class="spacer"></span><button class="btn small primary" id="vres" disabled>Wiederherstellen</button></div></div></div>
      <div class="actions"><button class="btn" data-close>Schließen</button></div>`, m => {
      m.classList.add('wide');
      const load = async () => {
        const r = await api('GET', `/api/docs/${d.id}/versions`);
        $('#vlist', m).innerHTML = r.versions.length ? r.versions.map(v => `<button class="ver-item" data-v="${v.id}"><b>${fmtTime(v.created_at)}</b>
          <span class="muted">${esc(v.reason || '')}${v.created_by && r.users[v.created_by] ? ' · ' + esc(r.users[v.created_by].vorname) : ''}</span>
          <span class="ver-auth">${v.authors.map(a => r.users[a] ? avatar(r.users[a], 'xs') : '').join('')}<span class="muted">${v.len} Zeichen</span></span></button>`).join('')
          : '<div class="empty">Noch keine Versionen. Sie entstehen automatisch beim Schreiben.</div>';
        $('#vlist', m).querySelectorAll('.ver-item').forEach(b => b.addEventListener('click', async () => {
          $('#vlist', m).querySelectorAll('.ver-item').forEach(x => x.classList.toggle('active', x === b));
          const v = await api('GET', `/api/docs/${d.id}/versions/${b.dataset.v}`);
          sel = v;
          $('#vpre', m).classList.remove('muted');
          $('#vpre', m).innerHTML = authoredHtml(v.text, v.authorship, v.users) || '<span class="muted">(leer)</span>';
          $('#vleg', m).innerHTML = legend(v.users);
          $('#vres', m).disabled = false; $('#vnew', m).disabled = false;
        }));
      };
      load();
      $('#vs', m).addEventListener('click', async () => { try { await api('POST', `/api/docs/${d.id}/versions`, { label: $('#vl', m).value }); $('#vl', m).value = ''; toast('Version gespeichert.', 'ok'); load(); } catch (e) { toast(e.message, 'err'); } });
      $('#vres', m).addEventListener('click', async () => {
        if (!sel) return;
        try { await api('POST', `/api/docs/${d.id}/versions/${sel.id}/restore`, {}); toast('Version wiederhergestellt. Der vorherige Stand ist als Version gesichert.', 'ok'); close(); }
        catch (e) { toast(e.message, 'err'); }
      });
      $('#vnew', m).addEventListener('click', async () => { if (!sel) return; close(); await newTab(sel.text, (d.meta.name + ' (alt)').slice(0, 40), { src: 'app' }); });
    });
  }

  async function toggleAuthors() {
    const d = activeTab(); if (!d) return;
    const users = await d.showAuthors(!d.authorMarks);
    renderPresence();
    if (d.authorMarks && users) toast('Wer hat was geschrieben: ' + Object.values(users).map(u => u.vorname).join(', '));
  }

  // ---------- Sicherungspunkte einer Datenbank
  async function snapshotDialog(dbName) {
    modal(`<h2>${I('snap', 22)} Sicherungspunkte: ${esc(dbName)}</h2>
      <p class="muted">Ein Sicherungspunkt speichert den kompletten Stand der Datenbank (Tabellen und Daten). Du kannst jederzeit dorthin zurück – vorher wird automatisch der aktuelle Stand gesichert.</p>
      <div class="row" style="flex-wrap:nowrap"><input type="text" id="sl" placeholder="Name, z. B. „vor dem UPDATE“" maxlength="100"><button class="btn primary" id="sc">${I('save')} Jetzt sichern</button></div>
      <div id="slist" style="margin-top:12px"></div><div class="actions"><button class="btn" data-close>Schließen</button></div>`, (m, close) => {
      const load = async () => {
        const rows = await api('GET', '/api/snapshots?db=' + encodeURIComponent(dbName));
        $('#slist', m).innerHTML = rows.length ? rows.map(s => `<div class="team-row"><span><b>${esc(s.label || 'ohne Namen')}</b><br><span class="muted">${fmtTime(s.created_at)}${s.vorname ? ' · ' + esc(s.vorname) : ''} · ${s.tables} Tabellen · ${fmtBytes(s.bytes)}</span></span><span class="spacer"></span>
          <button class="btn small" data-res="${s.id}">Wiederherstellen</button><button class="btn small danger" data-del="${s.id}" aria-label="Löschen">${ICON.trash}</button></div>`).join('') : '<div class="empty">Noch keine Sicherungspunkte.</div>';
        $('#slist', m).querySelectorAll('[data-res]').forEach(b => b.addEventListener('click', async () => {
          const ok = await confirmBox('Wiederherstellen?', `Die Datenbank <code>${esc(dbName)}</code> wird auf diesen Stand zurückgesetzt. Der aktuelle Stand wird vorher automatisch gesichert.`, 'Wiederherstellen', true);
          if (!ok) return;
          try { const r = await api('POST', `/api/snapshots/${b.dataset.res}/restore`, {}); toast('Wiederhergestellt.', 'ok'); if (r && r.warnings && r.warnings.length) toast('Nicht wiederhergestellt: ' + r.warnings.join('; '), 'err'); close(); await refreshDbs(); if (state.db === dbName) await refreshSchema(); renderSidebar(); } catch (e) { toast(e.message, 'err'); }
        }));
        $('#slist', m).querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => { try { await api('POST', `/api/snapshots/${b.dataset.del}/delete`, {}); load(); } catch (e) { toast(e.message, 'err'); } }));
      };
      load();
      $('#sc', m).addEventListener('click', async () => {
        $('#sc', m).disabled = true;
        try { await api('POST', '/api/snapshots', { db: dbName, label: $('#sl', m).value }); $('#sl', m).value = ''; toast('Gesichert.', 'ok'); load(); }
        catch (e) { toast(e.message, 'err'); } finally { $('#sc', m).disabled = false; }
      });
    });
  }

  // ---------- Verschiebbares Layout
  const LAYOUT_DEFAULT = { sideW: 290, sideHidden: false, sideRight: false, resRight: false, split: 45, learnOpen: false, learnW: 420, dual: false };
  let layout = null;
  function applyLayout() {
    const ws = $('#ws'), panes = $('#panes'); if (!ws) return;
    ws.style.setProperty('--side-w', layout.sideW + 'px');
    ws.style.setProperty('--learn-w', layout.learnW + 'px');
    ws.classList.toggle('side-right', !!layout.sideRight);
    ws.classList.toggle('side-hidden', !!layout.sideHidden);
    ws.classList.toggle('learn-open', !!layout.learnOpen);
    panes.classList.toggle('res-right', !!layout.resRight);
    panes.style.setProperty('--split', layout.split + '%');
    $('#resPosBtn').innerHTML = layout.resRight ? ICON.right : ICON.below;
    $('#resPosBtn').title = layout.resRight ? 'Ergebnisse unten anzeigen' : 'Ergebnisse rechts anzeigen';
    $('#sideToggle').classList.toggle('on', !layout.sideHidden);
    $('#learnBtn').classList.toggle('on', !!layout.learnOpen);
    lsSet('layout', JSON.stringify(layout));
    if (layout.learnOpen) mountLearn(); else if (learnPane) { learnPane.destroy(); learnPane = null; $('#learnBody').innerHTML = ''; }
    if (state.editor) state.editor.refresh();
    for (const p of split.panes) if (p.ed !== state.editor) p.ed.refresh();
  }
  function saveLayout() { if (layout) lsSet('layout', JSON.stringify(layout)); }
  function snapBadge(x, y, text, snapped) {
    let b = $('#snapBadge');
    if (!b) { b = document.createElement('div'); b.id = 'snapBadge'; b.className = 'snap-badge'; document.body.appendChild(b); }
    b.textContent = text; b.classList.toggle('snapped', !!snapped);
    b.style.left = (x + 14) + 'px'; b.style.top = (y + 14) + 'px';
  }
  function hideBadge() { const b = $('#snapBadge'); if (b) b.remove(); }
  function dragGutter(g, onMove, onEnd) {
    g.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      try { g.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
      g.classList.add('drag'); document.body.classList.add('dragging');
      let raf = 0, done = false;
      const mv = ev => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (!done) onMove(ev); }); };
      // Ende robust erkennen: pointerup, Abbruch, verlorene Erfassung (z. B. wenn die Leiste beim Einklappen verschwindet)
      // oder Loslassen ausserhalb – sonst bliebe body.dragging stehen und der Editor reagiert nicht mehr.
      const up = () => {
        if (done) return; done = true;
        cancelAnimationFrame(raf);
        g.removeEventListener('pointermove', mv);
        for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) g.removeEventListener(t, up);
        window.removeEventListener('pointerup', up, true); window.removeEventListener('blur', up);
        try { if (g.hasPointerCapture && g.hasPointerCapture(e.pointerId)) g.releasePointerCapture(e.pointerId); } catch (err) { /* egal */ }
        g.classList.remove('drag'); document.body.classList.remove('dragging'); hideBadge();
        try { onEnd(); } finally {
          document.body.classList.remove('dragging');
          setTimeout(() => { for (const p of split.panes) p.ed.refresh(); if (state.editor) { state.editor.refresh(); state.editor.focus(); } }, 0);
        }
      };
      g.addEventListener('pointermove', mv);
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) g.addEventListener(t, up);
      window.addEventListener('pointerup', up, true); window.addEventListener('blur', up);
    });
  }
  function initLayout() {
    layout = Object.assign({}, LAYOUT_DEFAULT, lsJson('layout', {}));
    const want = sessionStorage.getItem('sqllabor:learnOpen');
    if (want) { sessionStorage.removeItem('sqllabor:learnOpen'); layout.learnOpen = true; lsSet('learnChapter', want); }
    applyLayout();
    const ws = $('#ws'), panes = $('#panes');
    // Seitenleiste: rastet bei 240/290/360/440 px ein, unter 140 px wird sie eingeklappt
    let collapse = false;
    dragGutter($('#gSide'), ev => {
      const r = ws.getBoundingClientRect();
      let w = layout.sideRight ? r.right - ev.clientX : ev.clientX - r.left;
      collapse = w < 140;
      let snapped = false;
      for (const p of [240, 290, 360, 440]) if (Math.abs(w - p) < 14) { w = p; snapped = true; }
      w = Math.max(200, Math.min(520, Math.round(w)));
      ws.classList.toggle('will-collapse', collapse);
      ws.style.setProperty('--side-w', w + 'px');
      if (!collapse) layout.sideW = w;
      snapBadge(ev.clientX, ev.clientY, collapse ? 'loslassen = einklappen' : w + ' px', snapped || collapse);
    }, () => { ws.classList.remove('will-collapse'); if (collapse) { layout.sideHidden = true; collapse = false; toast(`Seitenleiste eingeklappt – ${IS_MAC ? '⌥B' : 'Alt+B'} oder die Schaltfläche oben links holt sie zurück.`); } applyLayout(); });
    $('#gSide').addEventListener('dblclick', () => { layout.sideW = LAYOUT_DEFAULT.sideW; applyLayout(); });
    // Lernpanel: rastet bei 340/420/520/640 px ein, unter 240 px wird es geschlossen
    let closeLearn = false;
    dragGutter($('#gLearn'), ev => {
      const r = ws.getBoundingClientRect();
      let w = layout.sideRight ? ev.clientX - r.left : r.right - ev.clientX;
      closeLearn = w < 240;
      let snapped = false;
      for (const p of [340, 420, 520, 640]) if (Math.abs(w - p) < 16) { w = p; snapped = true; }
      w = Math.max(300, Math.min(Math.round(r.width * 0.6), Math.round(w)));
      ws.classList.toggle('will-close-learn', closeLearn);
      ws.style.setProperty('--learn-w', w + 'px');
      if (!closeLearn) layout.learnW = w;
      snapBadge(ev.clientX, ev.clientY, closeLearn ? 'loslassen = schließen' : w + ' px', snapped || closeLearn);
    }, () => { ws.classList.remove('will-close-learn'); if (closeLearn) { layout.learnOpen = false; closeLearn = false; } applyLayout(); });
    $('#gLearn').addEventListener('dblclick', () => { layout.learnW = LAYOUT_DEFAULT.learnW; applyLayout(); });
    // Editor/Ergebnis: rastet bei 25 / 33 / 50 / 67 / 75 % ein
    dragGutter($('#gSplit'), ev => {
      const r = panes.getBoundingClientRect();
      let p = layout.resRight ? (ev.clientX - r.left) / r.width * 100 : (ev.clientY - r.top) / r.height * 100;
      let snapped = false;
      for (const s of [25, 100 / 3, 50, 200 / 3, 75]) if (Math.abs(p - s) < 2.5) { p = s; snapped = true; }
      p = Math.max(12, Math.min(88, p));
      layout.split = Math.round(p * 10) / 10;
      panes.style.setProperty('--split', layout.split + '%');
      snapBadge(ev.clientX, ev.clientY, Math.round(p) + ' %', snapped);
      if (state.editor) state.editor.refresh();
    }, applyLayout);
    $('#gSplit').addEventListener('dblclick', () => { layout.split = LAYOUT_DEFAULT.split; applyLayout(); });
    $('#sideToggle').addEventListener('click', toggleSide);
    $('#learnBtn').addEventListener('click', toggleLearn);
    $('#learnClose').addEventListener('click', toggleLearn);
    $('#learnFull').addEventListener('click', e => { e.preventDefault(); const c = (learnPane && learnPane.current) || lsGet('learnChapter', ''); location.hash = '#/lernen' + (c ? '/' + c : ''); });
    $('#sideSwapBtn').addEventListener('click', () => { layout.sideRight = !layout.sideRight; layout.sideHidden = false; applyLayout(); });
    $('#resPosBtn').addEventListener('click', () => { layout.resRight = !layout.resRight; layout.split = layout.resRight ? 50 : LAYOUT_DEFAULT.split; applyLayout(); });
    $('#layoutReset').addEventListener('click', () => { layout = Object.assign({}, LAYOUT_DEFAULT); applyLayout(); toast('Layout zurückgesetzt.'); });
  }
  function toggleLearn() { layout.learnOpen = !layout.learnOpen; applyLayout(); }

  // ---------- Lernkapitel direkt neben dem Editor (Komponente aus learn.js)
  let learnPane = null;
  function mountLearn() {
    if (learnPane || !$('#learnBody')) return;
    const L = window.SQLLabor.learnPane;
    if (!L) { $('#learnBody').innerHTML = '<div class="empty">Lernmaterial wird geladen …</div>'; return; }
    learnPane = L.mount($('#learnBody'), {
      openSql: async (sql, dbId, title) => { const d = await newTab(sql, (title || 'Beispiel').slice(0, 40), { src: 'app' }); if (d && dbId) await ensureTemplateDb(dbId); },
      insertSql: async (sql, dbId) => { appendToEditor(sql); if (dbId) await ensureTemplateDb(dbId); },
    });
  }
  function toggleSide() { layout.sideHidden = !layout.sideHidden; applyLayout(); }

  // ---------- Ansicht
  // ---------- Editor (auch fuer die zweite Spalte)
  function makeEditor(textarea, paneIdx) {
    const ed = CodeMirror.fromTextArea(textarea, {
      mode: 'text/x-mariadb', lineNumbers: true, matchBrackets: true, indentWithTabs: false, tabSize: 2, lineWrapping: true,
      extraKeys: {
        'Ctrl-Enter': () => run(false), 'Cmd-Enter': () => run(false),
        'Shift-Ctrl-Enter': () => run(true), 'Shift-Cmd-Enter': () => run(true),
        'Ctrl-Space': 'autocomplete', 'Alt-Space': 'autocomplete',
        'Ctrl-/': 'toggleComment', 'Cmd-/': 'toggleComment',
        'Alt-T': () => newTab(), 'Alt-B': () => toggleSide(),
      },
    });
    ed.on('inputRead', (cm, ch) => { if (/^[A-Za-z_.]$/.test(ch.text[0]) && !cm.state.completionActive) cm.showHint({ completeSingle: false }); });
    ed.on('cursorActivity', cm => {
      if (cm !== state.editor) return;
      const d = activeTab(); if (!d || !d.meta.shared || !state.live || d.cm !== cm.getDoc()) return;
      const doc = cm.getDoc();
      state.live.sendCursor(d, doc.indexFromPos(doc.getCursor('anchor')), doc.indexFromPos(doc.getCursor('head')));
    });
    ed.on('focus', () => { if (split.on && split.focus !== paneIdx) focusPane(paneIdx); });
    return ed;
  }

  // ---------- Zwei Tabs nebeneinander: jede Spalte zeigt einen Tab, die zuletzt angeklickte ist „aktiv“
  // (Tab-Leiste, Ausführen, Ergebnisse und Datenbank beziehen sich auf die aktive Spalte).
  const split = { on: false, focus: 0, panes: [] };
  function saveSplit() { layout.dual = split.on; saveLayout(); if (split.on && split.panes[1]) lsSet('pane2', String(split.panes[1].id)); }
  function renderPaneHeads() {
    const wrap = $('#edPanes'); if (!wrap) return;
    wrap.classList.toggle('dual', split.on);
    split.panes.forEach((p, i) => {
      p.el.classList.toggle('focus', i === split.focus);
      const d = liveDoc(p.id);
      p.el.querySelector('.pn').innerHTML = d ? `${d.meta.shared ? I('team', 13) + ' ' : ''}${esc(d.meta.name)}${d.meta.db ? ` <code>${esc(d.meta.db)}</code>` : ''}` : '';
    });
    const b = $('#dualBtn'); if (b) { b.classList.toggle('on', split.on); b.setAttribute('aria-pressed', String(split.on)); }
    const rf = $('#resFor'); if (rf) { const d = activeTab(); rf.textContent = split.on && d ? d.meta.name : ''; }
  }
  async function openSplit(prefId) {
    if (split.on || !state.editor) return;
    if (tabsState.list.length < 2) { const cur = tabsState.active; await newTab(); prefId = cur; }
    const a = split.panes[0].id = tabsState.active;
    let id2 = tabsState.list.includes(prefId) && prefId !== a ? prefId : null;
    if (!id2) { const i = tabsState.list.indexOf(a); id2 = tabsState.list[i + 1] || tabsState.list.find(x => x !== a); }
    if (!id2 || !liveDoc(id2)) return;
    const el = document.createElement('div');
    el.className = 'ed-pane'; el.dataset.pane = '1';
    el.innerHTML = `<div class="pane-head"><span class="pn"></span><span class="spacer"></span><button class="btn ghost icon small" data-x title="Spalte schließen" aria-label="Zweite Spalte schließen">${I('x', 14)}</button></div><div class="ed-host"><textarea></textarea></div>`;
    $('#edPanes').appendChild(el);
    const ed2 = makeEditor(el.querySelector('textarea'), 1);
    ed2.swapDoc(liveDoc(id2).cm);
    split.panes[1] = { ed: ed2, id: id2, el };
    split.on = true;
    el.querySelector('[data-x]').addEventListener('click', () => closeSplit());
    split.panes[0].el.addEventListener('mousedown', () => { if (split.on && split.focus !== 0) focusPane(0); });
    el.addEventListener('mousedown', () => { if (split.on && split.focus !== 1) focusPane(1); });
    saveSplit(); renderPaneHeads(); renderTabs();
    setTimeout(() => { for (const p of split.panes) p.ed.refresh(); }, 0);
  }
  function closeSplit(keepId) {
    if (!split.on) return;
    const keep = keepId || split.panes[split.focus].id;
    const p2 = split.panes[1];
    try { p2.ed.swapDoc(CodeMirror.Doc('')); } catch (e) { /* egal */ }
    try { p2.ed.toTextArea(); } catch (e) { /* egal */ }
    p2.el.remove();
    split.on = false; split.panes = [split.panes[0]]; split.focus = 0;
    state.editor = split.panes[0].ed;
    const d = liveDoc(keep);
    if (d && state.editor.getDoc() !== d.cm) state.editor.swapDoc(d.cm);
    split.panes[0].id = keep; tabsState.active = keep;
    saveSplit(); renderPaneHeads(); switchTab(keep);
    setTimeout(() => state.editor.refresh(), 0);
  }
  function focusPane(i) {
    if (!split.on || !split.panes[i]) return;
    split.focus = i; state.editor = split.panes[i].ed;
    renderPaneHeads();
    switchTab(split.panes[i].id);
  }
  // Ein Tab verschwindet (geloescht/ausgeblendet): Spalte bekommt einen anderen Tab oder die Teilung endet.
  // Gibt true zurueck, wenn eine Spalte betroffen war (tabsState.active ist dann gesetzt).
  function paneRelease(id) {
    if (!split.on) return false;
    const pi = split.panes.findIndex(p => p.id === id); if (pi < 0) return false;
    const other = split.panes[1 - pi].id;
    const cand = tabsState.list.find(x => x !== id && x !== other && liveDoc(x));
    if (!cand) { closeSplit(other); return true; }
    const p = split.panes[pi];
    try { p.ed.swapDoc(liveDoc(cand).cm); } catch (e) { closeSplit(other); return true; }
    p.id = cand;
    tabsState.active = split.panes[split.focus].id;
    saveSplit(); renderPaneHeads();
    return true;
  }
  function syncPanes() {
    if (!split.on) return;
    for (const p of [...split.panes]) if (!tabsState.list.includes(p.id) || !liveDoc(p.id)) { if (paneRelease(p.id) && split.on) continue; }
    if (split.on) { tabsState.active = split.panes[split.focus].id; renderPaneHeads(); }
  }

  async function viewSql() {
    setNav('sql');
    view.innerHTML = `
      <div class="workspace" id="ws">
        <aside class="side" id="side">
          <div class="side-head">
            <div class="side-title"><b>Datenbanken</b><span class="spacer"></span>
              <button class="btn ghost small" id="newDb" title="Neue Datenbank anlegen">${I('plus')} Neu</button>
              <button class="btn ghost small" id="tplBtn" title="Beispiel-Datenbank laden" aria-label="Beispiel-Datenbank laden">${I('package')}</button>
              <button class="btn ghost small" id="refreshBtn" title="Aktualisieren" aria-label="Aktualisieren">${I('refresh')}</button></div>
            <div class="dblist" id="dblist"></div>
          </div>
          <div class="side-sub"><b>Tabellen</b><span class="muted" id="treeDb"></span></div>
          <div class="side-body" id="tree"></div>
          <div class="side-foot" id="sideFoot">
            <button class="btn small" id="exportBtn" title="Gewählte Datenbank als .sql herunterladen">${I('download')} Export</button>
            <button class="btn small" id="importBtn" title=".sql-Datei ausführen">${I('upload')} Import</button>
            <span class="spacer"></span>
            <button class="btn small danger" id="resetBtn" title="Alle eigenen Datenbanken löschen und neu anfangen">${I('reset')} Alles zurücksetzen</button>
            <input type="file" id="fileIn" accept=".sql,.txt,text/plain" class="hidden">
          </div>
        </aside>
        <div class="gutter gutter-side" id="gSide" title="Ziehen: Breite ändern (rastet ein) · ganz schmal ziehen: einklappen · Doppelklick: Standard"></div>
        <section class="main">
          <div class="toolbar">
            <button class="btn ghost icon tog" id="sideToggle" title="Seitenleiste ein/aus (${IS_MAC ? '⌥B' : 'Alt+B'})" aria-label="Seitenleiste ein/aus">${ICON.side}</button>
            <button class="btn primary" id="runBtn" title="${IS_MAC ? '⌘↩' : 'Strg+Enter'}">${I('play')} Ausführen</button>
            <button class="btn" id="runSelBtn" title="Nur Markierung bzw. Anweisung unter dem Cursor (${IS_MAC ? '⌘⇧↩' : 'Strg+Umschalt+Enter'})">${I('play')}<span class="rs-label"> Markierung</span></button>
            <span class="muted indb">in <span class="dbname" id="curDb"></span></span>
            <span class="presence" id="presence"></span>
            <span class="spacer"></span>
            <span class="muted shorthint">${kbd(K.mod, K.enter)} ausführen · ${kbd(K.hintKey, K.space)} Vorschläge</span>
            <button class="btn ghost icon tog hidden" id="authBtn" title="Wer hat was geschrieben? (farbig)" aria-label="Wer hat was geschrieben">${ICON.pen}</button>
            <button class="btn ghost icon" id="verBtn" title="Versionen dieses Tabs" aria-label="Versionen">${ICON.clock}</button>
            <button class="btn ghost icon tog" id="dualBtn" title="Zwei Tabs nebeneinander" aria-label="Zwei Tabs nebeneinander" aria-pressed="false">${ICON.split}</button>
            <div class="seg" id="layoutBtns">
              <button class="btn ghost icon" id="sideSwapBtn" title="Seitenleiste links/rechts" aria-label="Seitenleiste links/rechts">${ICON.swap}</button>
              <button class="btn ghost icon" id="resPosBtn" aria-label="Ergebnisse unten/rechts"></button>
              <button class="btn ghost icon" id="layoutReset" title="Layout zurücksetzen" aria-label="Layout zurücksetzen">${ICON.reset}</button>
            </div>
            <button class="btn ghost small tog" id="learnBtn" title="Lernkapitel neben dem Editor">${ICON.book}<span class="lb-label">Lernen</span></button>
            <button class="btn ghost icon help" id="helpBtn" title="Hilfe, Tour und Tutorial" aria-label="Hilfe">?</button>
          </div>
          <div class="qtabs" id="qtabs"></div>
          <div class="panes" id="panes">
            <div class="editor-wrap" id="edWrap"><div class="ed-panes" id="edPanes">
              <div class="ed-pane focus" data-pane="0"><div class="pane-head"><span class="pn"></span></div><div class="ed-host"><textarea id="sqlText"></textarea></div></div>
            </div></div>
            <div class="gutter gutter-split" id="gSplit" title="Ziehen: Größe ändern (rastet bei 25/33/50/67/75 % ein) · Doppelklick: Standard"></div>
            <div class="results" id="results">
              <div class="tabs" id="rtabs"><button class="active" data-tab="res">Ergebnis</button><button data-tab="hist">Verlauf</button><span class="res-for muted" id="resFor"></span></div>
              <div id="resOut"></div>
              <div id="histOut" class="hidden"></div>
            </div>
          </div>
        </section>
        <div class="gutter gutter-learn" id="gLearn" title="Ziehen: Breite ändern (rastet ein) · ganz schmal ziehen: schließen · Doppelklick: Standard"></div>
        <aside class="learnpane" id="learnPane">
          <div class="learn-top"><b>${I('book')} Lernen</b><span class="spacer"></span><a class="btn ghost small" href="#/lernen" id="learnFull" title="Lernbereich als ganze Seite">Ganze Seite</a>
            <button class="btn ghost icon small" id="learnClose" title="Schließen" aria-label="Lernpanel schließen">${I('x')}</button></div>
          <div class="learn-body" id="learnBody"></div>
        </aside>
      </div>`;

    const ed = makeEditor($('#sqlText'), 0);
    state.editor = ed;
    split.on = false; split.focus = 0; split.panes = [{ ed, id: null, el: document.querySelector('.ed-pane[data-pane="0"]') }];
    initLayout();

    await Promise.all([refreshDbs(), loadDocs()]);
    const first = activeTab();
    ed.swapDoc(first.cm); split.panes[0].id = first.id;
    if (first.meta.db && state.dbs.some(d => d.name === first.meta.db)) state.db = first.meta.db;
    const openDb = sessionStorage.getItem('sqllabor:openDb'); sessionStorage.removeItem('sqllabor:openDb');
    if (openDb && state.dbs.some(d => d.name === openDb)) { state.db = openDb; if (first.meta.mine && !first.meta.shared) saveTabDb(first); }
    renderTabs();
    $('#resOut').innerHTML = tabsState.results[first.id] || welcomeHtml(); bindWelcome();

    // "Im SQL-Labor oeffnen" aus dem Lernmaterial: eigener Tab
    const pending = sessionStorage.getItem('sqllabor:pending');
    const pendingDb = sessionStorage.getItem('sqllabor:pendingDb');
    sessionStorage.removeItem('sqllabor:pending'); sessionStorage.removeItem('sqllabor:pendingDb');
    if (pending) {
      const name = pending.match(/^--\s*(?!\s|db:)(.{3,38})$/m);
      await newTab(pending, name ? name[1].trim() : 'Beispiel', { src: 'app' });
      if (pendingDb) await ensureTemplateDb(pendingDb);
    }
    await refreshSchema();
    renderSidebar();

    $('#runBtn').addEventListener('click', () => run(false));
    $('#runSelBtn').addEventListener('click', () => run(true));
    $('#refreshBtn').addEventListener('click', async () => { await refreshDbs(); await refreshSchema(); renderSidebar(); });
    $('#tplBtn').addEventListener('click', () => templateDialog());
    $('#newDb').addEventListener('click', () => newDbDialog());
    $('#exportBtn').addEventListener('click', () => { if (state.db) location.href = '/api/export?db=' + encodeURIComponent(state.db); });
    $('#importBtn').addEventListener('click', () => $('#fileIn').click());
    $('#fileIn').addEventListener('change', importFile);
    $('#resetBtn').addEventListener('click', resetAll);
    $('#helpBtn').addEventListener('click', helpDialog);
    $('#verBtn').addEventListener('click', versionsDialog);
    $('#authBtn').addEventListener('click', toggleAuthors);
    $('#dualBtn').addEventListener('click', () => (split.on ? closeSplit() : openSplit()));
    if (layout.dual) openSplit(Number(lsGet('pane2', 0)));
    document.querySelectorAll('#rtabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
    setTimeout(() => ed.refresh(), 0);
    ed.focus();

    if (lsGet('tut', null) !== null && lsGet('tut', '') !== 'done' && lsGet('tutHidden', '0') !== '1') renderTutorial();
    if (lsGet('tourDone', '0') !== '1' && !pending) setTimeout(() => startTour(), 400);
  }
  function bindWelcome() {
    document.querySelectorAll('#resOut [data-tut]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); startTutorial(); }));
    document.querySelectorAll('#resOut [data-learn]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); if (!layout.learnOpen) toggleLearn(); }));
  }
  async function ensureTemplateDb(id) {
    const full = state.me.username + '_' + id;
    if (state.dbs.some(d => d.name === full)) { await selectDb(full); return; }
    const all = await loadTemplates(true);
    const t = all.find(x => x.id === id);
    if (!t) return;
    const ok = await confirmBox('Beispiel-Datenbank laden?', `Für dieses Beispiel brauchst du die Beispiel-Datenbank <b>${esc(t.title)}</b>. Soll sie jetzt als <code>${esc(full)}</code> geladen werden?`, 'Jetzt laden');
    if (!ok) return;
    try { const r = await api('POST', '/api/templates/load', { id }); await refreshDbs(); await selectDb(r.db); toast('Geladen: ' + r.db, 'ok'); }
    catch (e) { toast(e.message, 'err'); }
  }

  function showTab(tab) {
    document.querySelectorAll('#rtabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    $('#resOut').classList.toggle('hidden', tab !== 'res');
    $('#histOut').classList.toggle('hidden', tab !== 'hist');
    if (tab === 'hist') loadHistoryInto($('#histOut'), true);
  }

  async function run(selectionOnly) {
    const ed = state.editor;
    const doc = ed.getDoc();
    let from = 0, to = doc.getValue().length;
    let sql = doc.getValue();
    if (selectionOnly) {
      if (doc.somethingSelected()) {
        const a = doc.indexFromPos(doc.getCursor('from')), b = doc.indexFromPos(doc.getCursor('to'));
        from = a; to = b; sql = doc.getSelection();
      } else {
        // ohne Markierung: Anweisung unter dem Cursor
        const all = doc.getValue(); let pos = doc.indexFromPos(doc.getCursor());
        while (pos > 0 && /\s/.test(all[pos - 1])) pos--;
        if (pos > 0 && all[pos - 1] === ';') pos--; // Cursor direkt hinter dem Semikolon
        from = all.lastIndexOf(';', pos - 1) + 1; let end = all.indexOf(';', pos); if (end < 0) end = all.length - 1;
        to = end + 1; sql = all.slice(from, to);
      }
    }
    if (!sql.trim()) { toast('Kein SQL eingegeben.'); return; }
    const d = activeTab();
    const src = d ? d.provenance(from, to) : {};
    const tabId = tabsState.active;
    const btn = $('#runBtn'); btn.disabled = true; btn.textContent = '… läuft';
    showTab('res');
    let ok = false;
    try {
      const r = await api('POST', '/api/run', { sql, db: state.db, src });
      ok = !r.error;
      const html = renderRun(r) + `<div class="muted" style="font-size:12.5px">${r.statements} Anweisung(en) · ${r.durationMs} ms</div>`;
      tabsState.results[tabId] = html;
      if (tabsState.active === tabId) $('#resOut').innerHTML = html;
      const before = state.dbs.map(x => x.name).join();
      await refreshDbs();
      if (r.currentDb && r.currentDb !== state.db && state.dbs.some(x => x.name === r.currentDb)) { state.db = r.currentDb; lsSet('db', r.currentDb); if (d && d.meta.mine && !d.meta.shared) saveTabDb(d); }
      if (before !== state.dbs.map(x => x.name).join() || /\b(create|alter|drop|rename|insert|delete|truncate|use)\b/i.test(sql)) await refreshSchema();
      renderSidebar();
    } catch (e) {
      $('#resOut').innerHTML = `<div class="card res err"><div class="res-head"><b>${I('fail')} Fehler</b></div><div class="res-body">${esc(e.message)}</div></div>`;
    } finally { btn.disabled = false; btn.innerHTML = I('play') + ' Ausführen'; }
    tutorialCheck(sql, ok);
  }
  async function loadTemplates(all) {
    if (!state.templates) state.templates = await api('GET', '/api/templates?all=1');
    return all ? state.templates : state.templates.filter(t => !t.hidden);
  }

  async function templateDialog() {
    const tpls = await loadTemplates();
    modal(`<h2>Beispiel-Datenbank laden</h2><p class="muted">Die Datenbank wird als <code>${esc(state.me.username)}_…</code> angelegt. Gibt es sie schon, wird sie neu geladen (deine Änderungen darin gehen verloren).</p>
      ${tpls.map(t => `<button class="tpl" data-id="${esc(t.id)}"><span class="tpl-ico">${I(t.icon, 22)}</span><span><b>${esc(t.title)}</b><span>${esc(t.description)}</span><br><code style="font-size:12px">${esc(state.me.username)}_${esc(t.id)}</code></span></button>`).join('')}
      <div class="actions"><button class="btn" data-close>Schließen</button></div>`, (m, close) => {
      m.querySelectorAll('.tpl').forEach(b => b.addEventListener('click', async () => {
        b.disabled = true;
        try {
          const r = await api('POST', '/api/templates/load', { id: b.dataset.id });
          close(); toast('Geladen: ' + r.db, 'ok');
          if (state.editor) { await refreshDbs(); await selectDb(r.db); }
          else { lsSet('db', r.db); location.hash = '#/sql'; }
        } catch (e) { toast(e.message, 'err'); b.disabled = false; }
      }));
    });
  }

  function newDbDialog() {
    const p = state.me.username + '_';
    modal(`<h2>Neue Datenbank</h2><p class="muted">Der Name beginnt immer mit <code>${esc(p)}</code>. Erlaubt sind a–z, 0–9 und _.</p>
      <label for="ndb">Name</label><div class="row" style="flex-wrap:nowrap"><code>${esc(p)}</code><input type="text" id="ndb" placeholder="z. B. kino" maxlength="40"></div>
      <p class="muted" style="font-size:13.5px">Tipp: Das geht auch per SQL: <code>CREATE DATABASE ${esc(p)}name;</code></p>
      <div class="actions"><button class="btn" data-close>Abbrechen</button><button class="btn primary" id="ok">Anlegen</button></div>`, (m, close) => {
      const go = async () => {
        try { const r = await api('POST', '/api/createdb', { name: $('#ndb', m).value }); close(); await refreshDbs(); await selectDb(r.db); toast('Angelegt: ' + r.db, 'ok'); }
        catch (e) { toast(e.message, 'err'); }
      };
      $('#ok', m).addEventListener('click', go);
      $('#ndb', m).addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    });
  }

  async function importFile(ev) {
    const f = ev.target.files[0]; ev.target.value = '';
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { toast('Die Datei ist zu groß (max. 5 MB).', 'err'); return; }
    const text = await f.text();
    const ok = await confirmBox('SQL-Datei importieren', `Die Datei <b>${esc(f.name)}</b> wird in <code>${esc(state.db)}</code> ausgeführt.
      Enthält sie <code>CREATE DATABASE</code> oder <code>USE</code> mit einem anderen Namen, wird automatisch <code>${esc(state.me.username)}_</code> davorgesetzt.`, 'Importieren');
    if (!ok) return;
    showTab('res');
    $('#resOut').innerHTML = '<div class="card pad muted">Import läuft …</div>';
    try {
      const r = await api('POST', '/api/import', { sql: text, db: state.db, filename: f.name });
      const ren = r.renamed && r.renamed.length ? `<br><span class="muted">Umbenannt: ${r.renamed.map(x => `<code>${esc(x.from)}</code> → <code>${esc(x.to)}</code>`).join(', ')}</span>` : '';
      $('#resOut').innerHTML = (r.error ? '' : `<div class="card pad" style="margin-bottom:12px">${I('ok')} Import abgeschlossen: ${r.statements} Anweisungen.${ren}</div>`) + renderRun(r);
      tabsState.results[tabsState.active] = $('#resOut').innerHTML;
      await refreshDbs();
      if (r.currentDb && state.dbs.some(d => d.name === r.currentDb)) state.db = r.currentDb;
      await selectDb(state.db);
    } catch (e) { $('#resOut').innerHTML = `<div class="card res err"><div class="res-body">${esc(e.message)}</div></div>`; }
  }

  async function dropDb(name) {
    name = name || state.db;
    const d = state.dbs.find(x => x.name === name);
    const ok = await confirmBox('Datenbank löschen?', `Die Datenbank <code>${esc(name)}</code>${d ? ` mit ${d.tables} Tabelle(n)` : ''} und allen Daten wird gelöscht. Das lässt sich nicht rückgängig machen.`, 'Löschen', true);
    if (!ok) return;
    try {
      await api('POST', '/api/dropdb', { db: name }); toast('Gelöscht: ' + name, 'ok');
      if (state.db === name) state.db = null;
      await refreshDbs(); await selectDb(state.db);
    } catch (e) { toast(e.message, 'err'); }
  }

  async function resetAll() {
    const ok = await confirmBox('Alles zurücksetzen?', `<b>Alle</b> deine Datenbanken (${state.dbs.map(d => '<code>' + esc(d.name) + '</code>').join(', ')}) werden gelöscht.
      Danach hast du wieder eine leere Datenbank <code>${esc(state.me.username)}_db</code>. Tipp: Vorher exportieren, wenn du etwas behalten willst.`, 'Ja, alles zurücksetzen', true);
    if (!ok) return;
    try { const r = await api('POST', '/api/reset', {}); state.db = r.defaultDb; await refreshDbs(); await selectDb(r.defaultDb); $('#resOut').innerHTML = '<div class="card pad">' + I('reset') + ' Alles wurde zurückgesetzt.</div>'; }
    catch (e) { toast(e.message, 'err'); }
  }

  // Treffer im (bereits escapten) Text hervorheben
  function markHits(html, q) {
    if (!q) return html;
    const eq = esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return html.replace(new RegExp(eq, 'gi'), m => `<mark>${m}</mark>`);
  }
  async function loadHistoryInto(el, clickable, filter) {
    filter = filter || {};
    el.innerHTML = '<div class="muted">Lade …</div>';
    const qs = new URLSearchParams(); for (const k of ['q', 'db', 'status']) if (filter[k]) qs.set(k, filter[k]);
    const rows = await api('GET', '/api/history' + (qs.toString() ? '?' + qs : ''));
    if (!rows.length) { el.innerHTML = `<div class="card pad muted">${qs.toString() ? 'Keine Treffer.' : 'Noch nichts ausgeführt.'}</div>`; return rows; }
    el.innerHTML = '<div class="card">' + rows.map(r => `<div class="hist-item${clickable ? ' click' : ''}" data-id="${r.id}">
      <div class="meta"><span class="badge ${r.ok ? 'ok' : 'err'}">${r.ok ? I('check', 13) : I('x', 13)}</span><span>${fmtTime(r.created_at)}</span>${r.db_name ? `<code>${esc(r.db_name)}</code>` : ''}<span>${esc(r.info || '')}</span>
      ${clickable === 'page' && !r.sql_text.startsWith('-- [') ? `<span class="spacer"></span><button class="btn small" data-open="${r.id}">${I('play')} Im SQL-Labor öffnen</button>` : ''}</div>
      <pre>${markHits(esc(r.sql_text), filter.q)}</pre></div>`).join('') + '</div>';
    const open = r => {
      if (!r || r.sql_text.startsWith('-- [')) return;
      if (clickable === 'page') { sessionStorage.setItem('sqllabor:pending', r.sql_text); if (r.db_name) sessionStorage.setItem('sqllabor:openDb', r.db_name); location.hash = '#/sql'; return; }
      if (state.editor) { newTab(r.sql_text, 'Aus Verlauf', { src: 'app' }); showTab('res'); toast('In einem neuen Tab geöffnet.'); }
    };
    if (clickable === 'page') el.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => open(rows.find(x => String(x.id) === b.dataset.open))));
    else if (clickable) el.querySelectorAll('.hist-item').forEach(it => it.addEventListener('click', () => open(rows.find(x => String(x.id) === it.dataset.id))));
    return rows;
  }

  async function viewHistory() {
    setNav('verlauf');
    view.innerHTML = `<div class="page"><h1>Mein Verlauf</h1><p class="muted">Deine Ausführungen, neueste zuerst.${state.me.role === 'student' ? ' Deine Lehrkraft kann diesen Verlauf ebenfalls sehen.' : ''}</p>
      <div class="hist-filter row">
        <label class="search-box">${I('search')}<input type="search" id="hq" placeholder="Im SQL suchen, z. B. JOIN oder kunden" aria-label="Im Verlauf suchen"></label>
        <select id="hdb" aria-label="Datenbank"><option value="">Alle Datenbanken</option></select>
        <select id="hst" aria-label="Status"><option value="">Erfolgreich und Fehler</option><option value="ok">Nur erfolgreich</option><option value="err">Nur Fehler</option></select>
        <span class="muted small" id="hcount"></span>
      </div><div id="h"></div></div>`;
    api('GET', '/api/history/dbs').then(list => { const sel = $('#hdb'); if (sel) sel.insertAdjacentHTML('beforeend', list.map(d => `<option value="${esc(d.db_name)}">${esc(d.db_name)} (${d.n})</option>`).join('')); }).catch(() => {});
    let timer = null, seq = 0;
    const go = async () => {
      const my = ++seq;
      const f = { q: $('#hq').value.trim(), db: $('#hdb').value, status: $('#hst').value };
      const rows = await loadHistoryInto($('#h'), 'page', f);
      if (my !== seq || !$('#hcount')) return;
      const filtered = f.q || f.db || f.status;
      $('#hcount').textContent = filtered ? (rows.length >= 300 ? 'mehr als 300 Treffer, die neuesten 300' : rows.length + (rows.length === 1 ? ' Treffer' : ' Treffer')) : 'die letzten 100';
    };
    $('#hq').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(go, 250); });
    $('#hdb').addEventListener('change', go); $('#hst').addEventListener('change', go);
    $('#hq').focus();
    await go();
  }

  async function viewTemplates() {
    setNav('beispiele');
    const tpls = await loadTemplates();
    await refreshDbs();
    view.innerHTML = `<div class="page"><h1>Beispiel-Datenbanken</h1>
      <p class="lead">Fertige Datenbanken zum Üben – mit einem Klick in deinem eigenen Bereich. Probiere Abfragen aus, ändere Daten, lade sie bei Bedarf einfach neu.</p>
      <div class="tpl-grid">${tpls.map(t => {
        const full = state.me.username + '_' + t.id;
        const d = state.dbs.find(x => x.name === full);
        return `<div class="card tpl-card"><div class="tpl-top"><span class="tpl-ico big">${I(t.icon, 30)}</span><div><b>${esc(t.title)}</b>
          <div class="chips">${t.tags.map(g => `<span class="badge">${esc(g)}</span>`).join('')}</div></div></div>
          <p class="muted">${esc(t.description)}</p>
          <div class="row"><code style="font-size:12.5px">${esc(full)}</code>${d ? `<span class="badge ok">vorhanden · ${d.tables} Tab.</span>` : ''}</div>
          <div class="row" style="margin-top:12px"><button class="btn ${d ? '' : 'primary'} small" data-id="${esc(t.id)}" data-has="${d ? 1 : 0}">${d ? I('reset') + ' Neu laden' : I('plus') + ' Laden'}</button>
          ${d ? `<button class="btn small primary" data-open="${esc(full)}">Öffnen</button><span class="spacer"></span><button class="btn small danger" data-drop="${esc(full)}" title="Löschen">${ICON.trash}</button>` : ''}</div></div>`;
      }).join('')}</div>
      <div class="card pad" style="margin-top:16px"><b>Eigene .sql-Dateien</b><p class="muted" style="margin:6px 0 0">Eine .sql-Datei importierst du im SQL-Labor unten links mit „Import“. Mit „Export“ lädst du deine Datenbank als .sql herunter – z. B. für eine Abgabe.</p></div></div>`;
    view.querySelectorAll('[data-id]').forEach(b => b.addEventListener('click', async () => {
      if (b.dataset.has === '1') {
        const ok = await confirmBox('Neu laden?', 'Die Datenbank wird gelöscht und im Originalzustand neu angelegt. Deine Änderungen darin gehen verloren.', 'Neu laden', true);
        if (!ok) return;
      }
      b.disabled = true;
      try { const r = await api('POST', '/api/templates/load', { id: b.dataset.id }); toast('Geladen: ' + r.db, 'ok'); viewTemplates(); }
      catch (e) { toast(e.message, 'err'); b.disabled = false; }
    }));
    view.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => { lsSet('db', b.dataset.open); sessionStorage.setItem('sqllabor:openDb', b.dataset.open); location.hash = '#/sql'; }));
    view.querySelectorAll('[data-drop]').forEach(b => b.addEventListener('click', async () => {
      const ok = await confirmBox('Datenbank löschen?', `<code>${esc(b.dataset.drop)}</code> wird mit allen Daten gelöscht. Du kannst sie jederzeit neu laden.`, 'Löschen', true);
      if (!ok) return;
      try { await api('POST', '/api/dropdb', { db: b.dataset.drop }); toast('Gelöscht.', 'ok'); viewTemplates(); } catch (e) { toast(e.message, 'err'); }
    }));
  }

  // ---------- Hilfe, Tour, Tutorial
  function helpDialog() {
    modal(`<h2>Hilfe</h2>
      <div class="help-actions"><button class="btn primary" id="hTour">${I('tour')} Einführungstour starten</button><button class="btn" id="hTut">${I('learn')} Tutorial: Deine erste Datenbank</button></div>
      <h3 style="margin:18px 0 6px">Tastenkürzel ${IS_MAC ? '(Mac)' : '(Windows/Linux)'}</h3>
      <table class="keys">${SHORTCUTS().map(([k, d]) => `<tr><td>${k}</td><td>${d}</td></tr>`).join('')}</table>
      <h3 style="margin:18px 0 6px">Layout</h3>
      <p class="muted" style="margin:0">Die Trennlinien zwischen Seitenleiste, Editor und Ergebnis kannst du mit der Maus ziehen – sie rasten an sinnvollen Stellen ein. Doppelklick auf eine Trennlinie stellt den Standard wieder her.
      Oben rechts wechselst du Seitenleiste links/rechts und Ergebnisse unten/rechts.</p>
      <p class="muted" style="margin:18px 0 0;font-size:13px">SQL-Labor Version ${esc(state.version || '?')}</p>
      <div class="actions"><button class="btn" data-close>Schließen</button></div>`, (m, close) => {
      $('#hTour', m).addEventListener('click', () => { close(); startTour(); });
      $('#hTut', m).addEventListener('click', () => { close(); startTutorial(); });
    });
  }

  function tourSteps() {
    const u = esc(state.me.username);
    return [
      { title: `Willkommen, ${esc(state.me.vorname)}!`, text: 'In einer Minute zeige ich dir, wie das SQL-Labor funktioniert. Mit den Pfeiltasten geht es auch.' },
      { sel: '#dblist', title: 'Deine Datenbanken', text: `Alle deine Datenbanken beginnen mit <code>${u}_</code>. Ein Klick wählt eine aus, der Mülleimer löscht sie. Mit „Neu“ legst du eine an, mit ${I('package', 13)} lädst du fertige Übungs-Datenbanken.` },
      { sel: '#tree', title: 'Tabellen & Spalten', text: 'Hier siehst du die Tabellen der gewählten Datenbank – mit Spalten, Datentypen sowie <span class="key pk">PK</span> und <span class="key fk">FK</span>. Doppelklick auf eine Tabelle schreibt ein <code>SELECT</code> in den Editor.' },
      { sel: '#edWrap', title: 'Der Editor', text: `Hier schreibst du SQL. Mehrere Anweisungen trennst du mit <code>;</code>. Beim Tippen schlägt der Editor Befehle, Tabellen und Spalten vor (${kbd(K.hintKey, K.space)}).` },
      { sel: '#runBtn', title: 'Ausführen', text: `${kbd(K.mod, K.enter)} führt alles aus, ${kbd(K.mod, K.shift, K.enter)} nur die markierte Anweisung bzw. die, in der der Cursor steht.` },
      { sel: '#qtabs', title: 'Mehrere Tabs', text: 'Jeder Tab hat seinen eigenen Text, seine Datenbank und sein letztes Ergebnis. Doppelklick benennt einen Tab um, ziehen sortiert die Tabs.' },
      { sel: '#results', title: 'Ergebnisse & Fehler', text: 'Hier erscheinen Ergebnistabellen und Fehlermeldungen – mit Tipps, was schiefgegangen ist. Unter „Verlauf“ findest du alles, was du schon ausgeführt hast.' },
      { sel: '#layoutBtns', title: 'Dein Layout', text: 'Seitenleiste links oder rechts, Ergebnisse unten oder rechts. Die Trennlinien kannst du ziehen, sie rasten bei 25 / 50 / 75 % ein. Alles wird gespeichert.' },
      { sel: '#sideFoot', title: 'Export, Import, Neustart', text: '„Export“ speichert die Datenbank als .sql-Datei, „Import“ führt eine .sql-Datei aus. „Alles zurücksetzen“ ist der Notfallknopf.' },
      { sel: '#nav a[href="#/lernen"]', title: 'Lernmaterial', text: 'Theorie, Beispiele und Übungen zu Datenbanken. Jedes SQL-Beispiel öffnet sich per Klick in einem neuen Tab hier im Editor.' },
      { sel: '#helpBtn', title: 'Hilfe', text: 'Hier findest du die Tastenkürzel und startest diese Tour erneut. Am besten probierst du jetzt das kurze Tutorial „Deine erste Datenbank“ aus!', last: true },
    ];
  }

  function startTour() {
    const steps = tourSteps();
    lsSet('tourDone', '1');
    const ov = document.createElement('div');
    ov.className = 'tour';
    ov.innerHTML = '<div class="tour-hole"></div><div class="tour-card" role="dialog" aria-live="polite"></div>';
    document.body.appendChild(ov);
    const hole = $('.tour-hole', ov), card = $('.tour-card', ov);
    let i = 0;
    const end = () => { ov.remove(); document.removeEventListener('keydown', onKey); window.removeEventListener('resize', draw); };
    const onKey = e => {
      if (e.key === 'Escape') end();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); go(i + 1); }
      else if (e.key === 'ArrowLeft') go(i - 1);
    };
    function go(n) { if (n < 0) return; if (n >= steps.length) { end(); return; } i = n; draw(); }
    function draw() {
      const s = steps[i];
      let el = s.sel ? document.querySelector(s.sel) : null;
      if (el && (!el.offsetParent || el.getBoundingClientRect().width === 0)) el = null;
      card.innerHTML = `<div class="tour-step">Schritt ${i + 1} von ${steps.length}</div><h3>${s.title}</h3><p>${s.text}</p>
        <div class="tour-dots">${steps.map((_, k) => `<span class="${k === i ? 'on' : ''}"></span>`).join('')}</div>
        <div class="row"><button class="btn ghost small" id="tSkip">${s.last ? 'Schließen' : 'Überspringen'}</button><span class="spacer"></span>
        ${i ? '<button class="btn small" id="tBack">Zurück</button>' : ''}
        ${s.last ? '<button class="btn primary small" id="tTut">' + I('learn') + ' Tutorial starten</button>' : '<button class="btn primary small" id="tNext">Weiter →</button>'}</div>`;
      $('#tSkip', card).addEventListener('click', end);
      if ($('#tBack', card)) $('#tBack', card).addEventListener('click', () => go(i - 1));
      if ($('#tNext', card)) $('#tNext', card).addEventListener('click', () => go(i + 1));
      if ($('#tTut', card)) $('#tTut', card).addEventListener('click', () => { end(); startTutorial(); });
      const vw = window.innerWidth, vh = window.innerHeight, cw = Math.min(360, vw - 24);
      card.style.width = cw + 'px';
      if (!el) {
        hole.style.cssText = `left:${vw / 2}px;top:${vh / 2}px;width:0;height:0`;
        const ch = card.offsetHeight;
        card.style.left = (vw - cw) / 2 + 'px'; card.style.top = Math.max(12, (vh - ch) / 2) + 'px';
        return;
      }
      const r = el.getBoundingClientRect(), pad = 6;
      const box = { l: Math.max(4, r.left - pad), t: Math.max(4, r.top - pad), r: Math.min(vw - 4, r.right + pad), b: Math.min(vh - 4, r.bottom + pad) };
      hole.style.cssText = `left:${box.l}px;top:${box.t}px;width:${box.r - box.l}px;height:${box.b - box.t}px`;
      const ch = card.offsetHeight, gap = 14;
      let x, y;
      if (vw - box.r >= cw + gap + 8) { x = box.r + gap; y = box.t; }
      else if (box.l >= cw + gap + 8) { x = box.l - gap - cw; y = box.t; }
      else if (vh - box.b >= ch + gap + 8) { x = box.l; y = box.b + gap; }
      else if (box.t >= ch + gap + 8) { x = box.l; y = box.t - gap - ch; }
      else { x = (vw - cw) / 2; y = vh - ch - 16; }
      card.style.left = Math.max(12, Math.min(vw - cw - 12, x)) + 'px';
      card.style.top = Math.max(12, Math.min(vh - ch - 12, y)) + 'px';
    }
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', draw);
    draw();
  }

  function tutorialSteps() {
    const u = state.me.username, db = u + '_tutorial';
    const cnt = async () => { try { return await api('GET', `/api/count?db=${encodeURIComponent(db)}&table=haustiere`); } catch (e) { return { exists: false, count: 0 }; } };
    return [
      { title: 'Datenbank anlegen', text: 'Jede Sammlung von Tabellen lebt in einer Datenbank. Lege eine eigene Datenbank für das Tutorial an.',
        sql: `CREATE DATABASE ${db};`, check: async () => state.dbs.some(d => d.name === db) },
      { title: 'Datenbank auswählen', text: `Mit <code>USE</code> wechselst du in die neue Datenbank (oder du klickst sie links an). Oben steht dann „in ${esc(db)}“.`,
        sql: `USE ${db};`, check: async () => state.db === db },
      { title: 'Tabelle anlegen', text: 'Lege die Tabelle <code>haustiere</code> an. <code>id</code> ist der Primärschlüssel und zählt automatisch hoch.',
        sql: 'CREATE TABLE haustiere (\n  id INT AUTO_INCREMENT PRIMARY KEY,\n  name VARCHAR(50) NOT NULL,\n  art VARCHAR(30),\n  alter_jahre INT\n);', check: async () => (await cnt()).exists },
      { title: 'Daten einfügen', text: 'Füge mindestens drei Haustiere ein. Die <code>id</code> musst du nicht angeben.',
        sql: "INSERT INTO haustiere (name, art, alter_jahre) VALUES\n  ('Luna', 'Katze', 3),\n  ('Bello', 'Hund', 7),\n  ('Nemo', 'Fisch', 1);", check: async () => (await cnt()).count >= 3 },
      { title: 'Filtern mit WHERE', text: 'Zeige nur die Tiere, die älter als 2 Jahre sind.',
        sql: 'SELECT name, art FROM haustiere WHERE alter_jahre > 2;', check: async (s, ok) => ok && /\bselect\b[\s\S]*\bwhere\b/i.test(s) },
      { title: 'Sortieren mit ORDER BY', text: 'Zeige alle Tiere, das älteste zuerst.',
        sql: 'SELECT * FROM haustiere ORDER BY alter_jahre DESC;', check: async (s, ok) => ok && /\border\s+by\b/i.test(s) },
      { title: 'Ändern mit UPDATE', text: 'Luna hatte Geburtstag! Ändere ihr Alter. Wichtig: <b>immer mit WHERE</b>, sonst werden alle Zeilen geändert.',
        sql: "UPDATE haustiere SET alter_jahre = 4 WHERE name = 'Luna';", check: async (s, ok) => ok && /\bupdate\b[\s\S]*\bset\b[\s\S]*\bwhere\b/i.test(s) },
      { title: 'Zählen mit GROUP BY', text: 'Wie viele Tiere gibt es pro Art?',
        sql: 'SELECT art, COUNT(*) AS anzahl FROM haustiere GROUP BY art;', check: async (s, ok) => ok && /\bgroup\s+by\b/i.test(s) },
    ];
  }

  async function startTutorial() {
    lsSet('tut', '0'); lsSet('tutHidden', '0');
    if (!state.editor) { location.hash = '#/sql'; return; }
    const t = tabsState.list.map(liveDoc).find(x => x && x.meta.name === 'Tutorial' && x.meta.mine);
    if (!t) await newTab('-- Tutorial: Deine erste Datenbank\n', 'Tutorial');
    else await switchTab(t.id);
    renderTutorial();
    tutorialCheck();
  }
  function renderTutorial() {
    let box = $('#tut');
    if (!box) { box = document.createElement('div'); box.id = 'tut'; box.className = 'tut card'; document.body.appendChild(box); }
    const steps = tutorialSteps();
    const cur = lsGet('tut', '0');
    const min = lsGet('tutMin', '0') === '1';
    if (cur === 'done') {
      box.innerHTML = `<div class="tut-head"><b>${I('learn')} Tutorial</b><span class="spacer"></span><button class="btn ghost icon small" id="tutX" aria-label="Schließen">${I('x')}</button></div>
        <div class="tut-body"><h3>${I('party', 20)} Geschafft!</h3><p>Du hast eine Datenbank angelegt, eine Tabelle gebaut, Daten eingefügt, gefiltert, sortiert, geändert und gruppiert.</p>
        <p>Weiter geht's mit dem <a href="#/lernen">Lernmaterial</a> oder einer <a href="#/beispiele">Beispiel-Datenbank</a>.</p></div>`;
      $('#tutX', box).addEventListener('click', () => { lsSet('tutHidden', '1'); box.remove(); });
      return;
    }
    const i = Math.min(Number(cur) || 0, steps.length - 1), s = steps[i];
    box.classList.toggle('min', min);
    box.innerHTML = `<div class="tut-head"><b>${I('learn')} Tutorial</b><span class="muted">Schritt ${i + 1}/${steps.length}</span><span class="spacer"></span>
        <button class="btn ghost icon small" id="tutMin" title="${min ? 'Aufklappen' : 'Einklappen'}" aria-label="Ein-/Ausklappen">${min ? I('chevronUp') : I('chevronDown')}</button>
        <button class="btn ghost icon small" id="tutX" title="Tutorial beenden" aria-label="Tutorial beenden">×</button></div>
      <div class="tut-prog"><span style="width:${Math.round(100 * i / steps.length)}%"></span></div>
      <div class="tut-body"><h3>${s.title}</h3><p>${s.text}</p><pre>${esc(s.sql)}</pre>
        <div class="row"><button class="btn primary small" id="tutIns">In den Editor einfügen</button><span class="spacer"></span><button class="btn ghost small" id="tutSkip">Überspringen</button></div>
        <p class="muted tut-tip">Dann ${kbd(K.mod, K.enter)} drücken – der Schritt wird automatisch abgehakt.</p></div>`;
    $('#tutMin', box).addEventListener('click', () => { lsSet('tutMin', min ? '0' : '1'); renderTutorial(); });
    $('#tutX', box).addEventListener('click', () => { lsSet('tutHidden', '1'); box.remove(); toast('Tutorial ausgeblendet – über „?“ startest du es neu.'); });
    $('#tutSkip', box).addEventListener('click', () => { lsSet('tut', i + 1 >= steps.length ? 'done' : String(i + 1)); renderTutorial(); });
    $('#tutIns', box).addEventListener('click', () => {
      if (!state.editor) { location.hash = '#/sql'; return; }
      const t = tabsState.list.map(liveDoc).find(x => x && x.meta.name === 'Tutorial' && x.meta.mine);
      if (t && t.id !== tabsState.active) switchTab(t.id);
      appendToEditor(s.sql);
    });
  }

  let tutBusy = false;
  async function tutorialCheck(sql, ok) {
    const cur = lsGet('tut', null);
    if (cur === null || cur === 'done' || tutBusy) return;
    tutBusy = true;
    try {
      const steps = tutorialSteps();
      let i = Number(cur) || 0, moved = false, used = false;
      while (i < steps.length) {
        const sqlStep = steps[i].check.length > 0;
        if (sqlStep && (used || sql === undefined)) break;
        if (!(await steps[i].check(sql || '', !!ok))) break;
        if (sqlStep) used = true;
        i++; moved = true;
      }
      if (moved) {
        lsSet('tut', i >= steps.length ? 'done' : String(i));
        if ($('#tut') || lsGet('tutHidden', '0') !== '1') { renderTutorial(); toast(i >= steps.length ? 'Tutorial geschafft!' : 'Schritt geschafft!', 'ok'); }
      }
    } finally { tutBusy = false; }
  }

  // ------------------------------------------------------------ Registrierung
  window.SQLLabor.loadTemplates = loadTemplates;
  window.SQLLabor.lsGet = lsGet; window.SQLLabor.lsSet = lsSet;
  window.SQLLabor.IS_MAC = IS_MAC; window.SQLLabor.kbd = kbd; window.SQLLabor.K = K;
  routes.sql = () => viewSql();
  routes.beispiele = () => viewTemplates();
  routes.verlauf = () => viewHistory();
  document.addEventListener('keydown', e => {
    if (!state.editor || e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return;
    if (document.activeElement && document.activeElement.closest('.CodeMirror')) return; // macht CodeMirror selbst
    if (document.querySelector('.modal-back, .tour')) return;
    e.preventDefault(); run(e.shiftKey);
  });
})();
