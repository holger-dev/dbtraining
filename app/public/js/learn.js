/* SQL-Labor – Lernmaterial
 *  - Seite #/lernen (Übersicht + Kapitel)
 *  - SQLLabor.learnPane.mount(container, { openSql, insertSql }) – Lernpanel neben dem Editor */
(function () {
  'use strict';
  const I = window.Icons.ic;
  const L = window.SQLLabor;
  const { $, esc, api, toast, state, setNav, routes } = L;
  const view = L.view;

  // ------------------------------------------------------------ Daten & Speicher
  const cache = new Map();          // id -> Kapitel (mit html)
  let templateInfo = null;          // id -> { icon, title }

  async function loadIndex() {
    if (!state.materials) state.materials = await api('GET', '/api/materials');
    return state.materials;
  }
  async function loadMaterial(id) {
    if (!cache.has(id)) cache.set(id, await api('GET', '/api/materials/' + encodeURIComponent(id)));
    return cache.get(id);
  }
  async function loadTemplateInfo() {
    if (templateInfo) return templateInfo;
    templateInfo = {};
    try {
      for (const t of await api('GET', '/api/templates?all=1')) templateInfo[t.id] = { icon: t.icon, title: t.title };
    } catch (e) { /* nur Komfort */ }
    return templateInfo;
  }

  const key = name => `sqllabor:${(state.me && state.me.username) || 'gast'}:${name}`;
  function lsGet(name, fallback) {
    try { const v = localStorage.getItem(key(name)); return v === null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
  }
  function lsSet(name, value) { try { localStorage.setItem(key(name), JSON.stringify(value)); } catch (e) { /* egal */ } }

  const getDone = () => new Set(Array.isArray(lsGet('learnDone', [])) ? lsGet('learnDone', []) : []);
  function setDone(id, on) {
    const d = getDone();
    if (on) d.add(id); else d.delete(id);
    lsSet('learnDone', [...d]);
    document.dispatchEvent(new CustomEvent('sqllabor:learnDone', { detail: { id, on } }));
  }
  // learnChapter wird als einfacher Text gespeichert (workspace.js schreibt ihn ebenfalls)
  function lastChapter() {
    try { const v = localStorage.getItem(key('learnChapter')); return v ? v.replace(/^"(.*)"$/, '$1') : null; } catch (e) { return null; }
  }
  function setLastChapter(id) { try { localStorage.setItem(key('learnChapter'), id); } catch (e) { /* egal */ } }

  // ------------------------------------------------------------ Suche
  let pendingHL = null; // Suchbegriff, der nach dem Oeffnen eines Kapitels markiert wird
  async function searchMaterials(q) { return api('GET', '/api/materials-search?q=' + encodeURIComponent(q)); }
  const reEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function markText(html, q) {
    const words = q.split(/\s+/).filter(w => w.length >= 2).map(w => reEsc(esc(w)));
    return words.length ? html.replace(new RegExp('(' + words.join('|') + ')', 'gi'), '<mark>$1</mark>') : html;
  }
  function resultsHtml(res, q, compact) {
    if (!res.length) return `<div class="empty">Nichts gefunden für „${esc(q)}“.</div>`;
    return `<div class="ls-results${compact ? ' compact' : ''}"><div class="muted small">${res.length} ${res.length === 1 ? 'Kapitel' : 'Kapitel'} gefunden</div>` + res.map(m => `
      <button type="button" class="ls-hit" data-id="${esc(m.id)}"><span class="ls-title"><b>${markText(esc(m.title), q)}</b><span class="badge">${esc(m.kapitel)}</span><span class="muted small">${m.count}×</span></span>
      ${m.snippets.map(t => `<span class="ls-snip">${markText(esc(t), q)}</span>`).join('')}</button>`).join('') + '</div>';
  }
  // Markiert Treffer im gerenderten Kapitel und scrollt zum ersten
  function highlightIn(root, q) {
    const words = q.split(/\s+/).filter(w => w.length >= 2).map(reEsc);
    if (!root || !words.length) return;
    const rx = new RegExp('(' + words.join('|') + ')', 'gi'), rt = new RegExp(words.join('|'), 'i');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentElement.closest('button, script, style, mark') ? NodeFilter.FILTER_REJECT : (rt.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP)) });
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const n of nodes) {
      const frag = document.createDocumentFragment(); let last = 0; const t = n.nodeValue; rx.lastIndex = 0; let mm;
      while ((mm = rx.exec(t))) { frag.appendChild(document.createTextNode(t.slice(last, mm.index))); const mk = document.createElement('mark'); mk.className = 'ls-mark'; mk.textContent = mm[0]; frag.appendChild(mk); last = mm.index + mm[0].length; }
      frag.appendChild(document.createTextNode(t.slice(last))); n.parentNode.replaceChild(frag, n);
    }
    const first = root.querySelector('mark.ls-mark');
    if (first) setTimeout(() => first.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
  }

  function groupsOf(list) {
    const groups = [];
    for (const m of list) { let g = groups.find(x => x.k === m.kapitel); if (!g) groups.push(g = { k: m.kapitel, items: [] }); g.items.push(m); }
    return groups;
  }
  function progressHtml(list, done, compact) {
    const n = list.filter(m => done.has(m.id)).length;
    const pct = list.length ? Math.round(100 * n / list.length) : 0;
    return `<div class="lp-progress" title="${n} von ${list.length} Kapiteln gelesen"><span style="width:${pct}%"></span></div>
      <span class="lp-count">${compact ? `${I('check', 13)} <b>${n}</b>/${list.length}` : `<b>${n}</b>/${list.length}`}</span>`;
  }

  // ------------------------------------------------------------ SQL-Codeblöcke
  const dbOf = sql => { const m = /^\s*--\s*db:\s*([a-z0-9_]+)/i.exec(sql); return m ? m[1].toLowerCase() : null; };
  const isErrorDemo = sql => /Absichtlicher Fehler/i.test(sql);

  // Sinnvoller Tab-Name: nächste Überschrift über dem Codeblock, sonst Kapiteltitel
  function titleFor(pre, chapter) {
    let el = pre.closest('details') || pre;
    while (el) {
      let p = el.previousElementSibling;
      while (p && !/^H[1-3]$/.test(p.tagName)) p = p.previousElementSibling;
      if (p) {
        const t = p.textContent.trim();
        if (p.tagName === 'H1') return clip(t);
        return clip(t.length < 14 && chapter ? `${chapter.title.split(/[:(]/)[0].trim()}: ${t}` : t);
      }
      el = el.parentElement && !el.parentElement.matches('article, .lp-article') ? el.parentElement : null;
    }
    return clip(chapter ? chapter.title : 'Beispiel');
  }
  const clip = s => (s.length > 40 ? s.slice(0, 39).trim() + '…' : s);

  /* Versieht alle SQL-Codeblöcke in root mit Kopfzeile (DB, Fehler-Hinweis) und Knöpfen.
   * buttons: [{ label, title, cls, onClick(sql, dbId, title) }] */
  function decorateCode(root, chapter, buttons) {
    const info = templateInfo || {};
    root.querySelectorAll('pre > code.language-sql').forEach(code => {
      const pre = code.parentElement;
      if (pre.dataset.decorated) return;
      pre.dataset.decorated = '1';
      const sql = code.textContent;
      const db = dbOf(sql);
      const wrap = document.createElement('div');
      wrap.className = 'sqlbox' + (isErrorDemo(sql) ? ' err-demo' : '');
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(pre);
      const t = info[db];
      const bar = document.createElement('div');
      bar.className = 'sqlbox-bar';
      bar.innerHTML = `<span class="sqlbox-db" title="${db ? 'Läuft in deiner Datenbank …_' + esc(db) : 'Läuft in der Datenbank, die gerade ausgewählt ist'}">${db
        ? `${I(t && t.icon || 'db', 13)} ${esc(t ? t.title.split(/\s[–(-]\s?/)[0] : db)}`
        : I('db', 13) + ' aktuelle Datenbank'}</span>${isErrorDemo(sql) ? '<span class="sqlbox-err" title="Dieses Beispiel zeigt mit Absicht eine Fehlermeldung">' + I('warn', 13) + ' zeigt einen Fehler</span>' : ''}<span class="spacer"></span>`;
      for (const b of buttons) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sqlbox-btn ' + (b.cls || '');
        btn.innerHTML = b.label;
        if (b.title) btn.title = b.title;
        btn.addEventListener('click', () => b.onClick(sql, db, titleFor(wrap, chapter)));
        bar.appendChild(btn);
      }
      wrap.appendChild(bar);
    });
  }

  function openInLabor(sql, db) {
    try {
      sessionStorage.setItem('sqllabor:pending', sql);
      if (db) sessionStorage.setItem('sqllabor:pendingDb', db); else sessionStorage.removeItem('sqllabor:pendingDb');
    } catch (e) { /* egal */ }
    location.hash = '#/sql';
  }
  function openBesideEditor(id) {
    try { sessionStorage.setItem('sqllabor:learnOpen', id); } catch (e) { /* egal */ }
    setLastChapter(id);
    location.hash = '#/sql';
  }

  // ------------------------------------------------------------ Seite #/lernen
  async function viewLearn(id) {
    setNav('lernen');
    const [list] = await Promise.all([loadIndex(), loadTemplateInfo()]);
    const done = getDone();
    const groups = groupsOf(list);
    const nav = `<label class="search-box ln-search">${I('search')}<input type="search" id="lnQ" placeholder="Im Lernmaterial suchen" aria-label="Im Lernmaterial suchen"></label>
      <div class="ln-progress">${progressHtml(list, done)}<span class="muted">gelesen</span></div>` +
      groups.map(g => `<h4>${esc(g.k)}</h4>` + g.items.map(m =>
        `<a href="#/lernen/${esc(m.id)}" class="${m.id === id ? 'active' : ''} ${done.has(m.id) ? 'done' : ''}"><span class="ln-check" aria-hidden="true"></span><span>${esc(m.title)}</span></a>`).join('')).join('');
    let content;
    if (!id) {
      const last = lastChapter();
      const lastM = last && list.find(m => m.id === last);
      const firstOpen = list.find(m => !done.has(m.id));
      const cont = lastM || firstOpen;
      content = `<article class="card article"><h1>Lernmaterial</h1><p class="lead">Alles, was du im Lernfeld 5 zu Datenbanken brauchst – von den Grundbegriffen über das ER-Modell bis zu SQL. Jedes SQL-Beispiel kannst du mit einem Klick im SQL-Labor ausprobieren – oder du öffnest das Kapitel direkt <b>neben dem Editor</b>.</p>
        ${cont ? `<div class="ln-continue card"><div><small class="muted">${lastM ? 'Zuletzt gelesen' : 'Als Nächstes'}</small><b>${esc(cont.title)}</b></div><span class="spacer"></span>
          <a class="btn" href="#/lernen/${esc(cont.id)}">Weiterlesen</a><button class="btn primary" id="lnBeside" data-id="${esc(cont.id)}">Neben dem Editor öffnen</button></div>` : ''}
        ${groups.map(g => `<h2>${esc(g.k)}</h2><div class="grid-cards">${g.items.map(m => `<a class="card ${done.has(m.id) ? 'done' : ''}" href="#/lernen/${esc(m.id)}"><b>${esc(m.title)}</b><small>${esc(m.kurz)}</small>${done.has(m.id) ? '<span class="ln-done-badge">✓ gelesen</span>' : ''}</a>`).join('')}</div>`).join('')}</article>`;
    } else {
      const m = await loadMaterial(id);
      setLastChapter(id);
      const isDone = done.has(id);
      content = `<article class="card article" id="lnArticle">
        <div class="ln-head"><span class="badge acc">${esc(m.kapitel)}</span><span class="spacer"></span>
          <button class="btn small ${isDone ? 'ln-is-done' : ''}" id="lnDone" aria-pressed="${isDone}">${isDone ? I('check') + ' Gelesen' : I('todo') + ' Als gelesen markieren'}</button>
          <button class="btn small" id="lnBeside" data-id="${esc(id)}" title="Kapitel in der SQL-Ansicht als Panel neben dem Editor öffnen">${I('columns')} Neben dem Editor öffnen</button></div>
        ${m.html}
        <div class="pager">${m.prev ? `<a class="btn" href="#/lernen/${esc(m.prev.id)}">← ${esc(m.prev.title)}</a>` : '<span></span>'}
        ${m.next ? `<a class="btn primary" id="lnNext" href="#/lernen/${esc(m.next.id)}">${isDone ? '' : I('check') + ' '}${esc(m.next.title)} →</a>` : (isDone ? '' : '<button class="btn primary" id="lnFinish">' + I('check') + ' Als gelesen markieren</button>')}</div></article>`;
    }
    view.innerHTML = `<div class="learn"><nav class="learn-nav card pad" aria-label="Kapitel">${nav}</nav>${content}</div>`;

    const beside = $('#lnBeside');
    if (beside) beside.addEventListener('click', () => openBesideEditor(beside.dataset.id));
    // Suche: Ergebnisse ersetzen den Inhaltsbereich, Leeren stellt ihn wieder her
    const art = view.querySelector('.learn > article'); const artHtml = art.innerHTML; let sTimer = null, sSeq = 0;
    const qIn = $('#lnQ');
    qIn.addEventListener('input', () => {
      clearTimeout(sTimer);
      sTimer = setTimeout(async () => {
        const q = qIn.value.trim(); const my = ++sSeq;
        if (q.length < 2) { if (art.dataset.search) { art.innerHTML = artHtml; delete art.dataset.search; viewLearn(id); } return; }
        const res = await searchMaterials(q); if (my !== sSeq) return;
        art.dataset.search = '1';
        art.innerHTML = `<h1>Suche</h1>` + resultsHtml(res, q);
        art.querySelectorAll('.ls-hit').forEach(b => b.addEventListener('click', () => { pendingHL = q; if (b.dataset.id === id) viewLearn(id); else location.hash = '#/lernen/' + b.dataset.id; }));
      }, 220);
    });
    qIn.addEventListener('keydown', e => { if (e.key === 'Escape') { qIn.value = ''; qIn.dispatchEvent(new Event('input')); } });
    if (id) {
      const chapter = cache.get(id);
      decorateCode(view.querySelector('.article'), chapter, [{ label: I('play') + ' Im SQL-Labor öffnen', cls: 'primary', title: 'In einem neuen Tab im SQL-Labor öffnen', onClick: (sql, db) => openInLabor(sql, db) }]);
      const toggle = () => { setDone(id, !getDone().has(id)); viewLearnKeepScroll(id); };
      $('#lnDone').addEventListener('click', toggle);
      const next = $('#lnNext');
      if (next) next.addEventListener('click', () => setDone(id, true));
      const fin = $('#lnFinish');
      if (fin) fin.addEventListener('click', toggle);
    }
    window.scrollTo(0, 0);
    if (id && pendingHL) { const q = pendingHL; pendingHL = null; highlightIn($('#lnArticle'), q); }
  }
  async function viewLearnKeepScroll(id) {
    const y = window.scrollY;
    await viewLearn(id);
    window.scrollTo(0, y);
  }

  routes.lernen = parts => viewLearn(parts[1]);

  // ------------------------------------------------------------ Lernpanel neben dem Editor
  function mount(container, opts) {
    opts = opts || {};
    let current = null;
    let token = 0;
    let destroyed = false;
    container.classList.add('lp-host');
    container.innerHTML = `<div class="lp">
      <div class="lp-head">
        <div class="lp-nav">
          <button type="button" class="btn small icon lp-prev" title="Vorheriges Kapitel" aria-label="Vorheriges Kapitel">←</button>
          <select class="lp-select" aria-label="Kapitel wählen"></select>
          <button type="button" class="btn small icon lp-next" title="Nächstes Kapitel" aria-label="Nächstes Kapitel">→</button>
          <button type="button" class="btn small icon lp-sbtn" title="Im Lernmaterial suchen" aria-label="Im Lernmaterial suchen" aria-pressed="false">${I('search')}</button>
        </div>
        <label class="search-box lp-search hidden">${I('search')}<input type="search" placeholder="Im Lernmaterial suchen" aria-label="Im Lernmaterial suchen"></label>
        <div class="lp-meta">
          <span class="lp-pos" title="Kapitel"></span>
          <span class="lp-prog"></span>
          <label class="lp-done" title="Kapitel als gelesen abhaken"><input type="checkbox"> gelesen</label>
        </div>
      </div>
      <div class="lp-body"><div class="lp-loading muted">Lade …</div></div>
    </div>`;
    const sel = $('.lp-select', container), body = $('.lp-body', container), chk = $('.lp-done input', container);
    const prevB = $('.lp-prev', container), nextB = $('.lp-next', container), prog = $('.lp-prog', container), pos = $('.lp-pos', container);
    const sBtn = $('.lp-sbtn', container), sBox = $('.lp-search', container), sIn = $('.lp-search input', container);
    let sTimer = null, sSeq = 0, searching = false;
    async function runSearch() {
      const q = sIn.value.trim(); const my = ++sSeq;
      if (q.length < 2) { if (searching) { searching = false; show(current); } return; }
      const res = await searchMaterials(q); if (my !== sSeq || destroyed) return;
      searching = true;
      body.innerHTML = resultsHtml(res, q, true);
      body.querySelectorAll('.ls-hit').forEach(b => b.addEventListener('click', async () => { searching = false; await show(b.dataset.id); highlightIn(body.querySelector('.lp-article'), q); }));
      body.scrollTop = 0;
    }
    sBtn.addEventListener('click', () => {
      const open = sBox.classList.toggle('hidden') === false;
      sBtn.setAttribute('aria-pressed', String(open)); sBtn.classList.toggle('on', open);
      if (open) sIn.focus(); else if (sIn.value) { sIn.value = ''; runSearch(); }
    });
    sIn.addEventListener('input', () => { clearTimeout(sTimer); sTimer = setTimeout(runSearch, 220); });
    sIn.addEventListener('keydown', e => { if (e.key === 'Escape') { sIn.value = ''; runSearch(); } if (e.key === 'Enter') { const h = body.querySelector('.ls-hit'); if (h) h.click(); } });

    function renderHead() {
      const list = state.materials || [];
      const done = getDone();
      sel.innerHTML = groupsOf(list).map(g => `<optgroup label="${esc(g.k)}">${g.items.map(m =>
        `<option value="${esc(m.id)}"${m.id === current ? ' selected' : ''}>${done.has(m.id) ? '✓ ' : ''}${esc(m.title)}</option>`).join('')}</optgroup>`).join('');
      const i = list.findIndex(m => m.id === current);
      prevB.disabled = i <= 0;
      nextB.disabled = i < 0 || i >= list.length - 1;
      pos.textContent = `Kapitel ${i + 1}/${list.length}`;
      prog.innerHTML = progressHtml(list, done, true);
      chk.checked = done.has(current);
    }

    async function show(id) {
      if (destroyed) return;
      const list = await loadIndex();
      if (!list.length) { body.innerHTML = '<div class="empty">Kein Lernmaterial vorhanden.</div>'; return; }
      if (!list.some(m => m.id === id)) id = list[0].id;
      const my = ++token;
      current = id;
      setLastChapter(id);
      renderHead();
      let m;
      try {
        await loadTemplateInfo();
        m = await loadMaterial(id);
      } catch (e) {
        if (my === token && !destroyed) body.innerHTML = `<div class="empty">Fehler: ${esc(e.message)}</div>`;
        return;
      }
      if (my !== token || destroyed) return;
      const done = getDone().has(id);
      body.innerHTML = `<article class="lp-article"><div class="lp-kap">${esc(m.kapitel)}</div>${m.html}</article>
        <div class="lp-pager">${m.prev ? `<button type="button" class="btn small lp-go" data-id="${esc(m.prev.id)}">← ${esc(m.prev.title)}</button>` : '<span></span>'}
        ${m.next ? `<button type="button" class="btn small primary lp-go lp-go-next" data-id="${esc(m.next.id)}" title="${done ? '' : 'Kapitel als gelesen abhaken und weiter'}">${done ? '' : I('check') + ' '}${esc(m.next.title)} →</button>` : ''}</div>`;
      decorateCode(body, m, [
        { label: I('play') + ' Neuer Tab', cls: 'primary', title: 'Beispiel in einem neuen Tab öffnen', onClick: (sql, db, title) => call('openSql', sql, db, title) },
        { label: I('plus') + ' Einfügen', title: 'Beispiel in den aktuellen Tab einfügen', onClick: (sql, db) => call('insertSql', sql, db) },
      ]);
      body.scrollTop = 0;
    }

    function call(fn, ...args) {
      if (typeof opts[fn] !== 'function') { toast('Das geht hier leider nicht.', 'err'); return; }
      try { opts[fn](...args); } catch (e) { toast(e.message, 'err'); }
    }

    function step(dir) {
      const list = state.materials || [];
      const i = list.findIndex(m => m.id === current);
      const n = list[i + dir];
      if (n) show(n.id);
    }

    const onSel = () => show(sel.value);
    const onPrev = () => step(-1);
    const onNext = () => step(1);
    const onChk = () => { setDone(current, chk.checked); };
    const onBody = e => {
      const go = e.target.closest('.lp-go');
      if (go) {
        if (go.classList.contains('lp-go-next')) setDone(current, true);
        show(go.dataset.id);
        return;
      }
      const a = e.target.closest('a[href]');
      if (!a) return;
      const href = a.getAttribute('href');
      const mm = /^#\/lernen\/([A-Za-z0-9_-]+)/.exec(href);
      if (mm) { e.preventDefault(); show(mm[1]); return; }
      if (/^#\/lernen\/?$/.test(href)) { e.preventDefault(); return; }
      if (/^https?:/i.test(href)) { a.target = '_blank'; a.rel = 'noopener'; }
    };
    const onDoneEvt = () => { if (!destroyed && current) renderHead(); };
    sel.addEventListener('change', onSel);
    prevB.addEventListener('click', onPrev);
    nextB.addEventListener('click', onNext);
    chk.addEventListener('change', onChk);
    body.addEventListener('click', onBody);
    document.addEventListener('sqllabor:learnDone', onDoneEvt);

    // Startkapitel: opts.chapter, sonst das zuletzt gelesene ("Neben dem Editor öffnen" setzt es ebenfalls)
    show(opts.chapter || lastChapter() || '00-start').catch(e => { body.innerHTML = `<div class="empty">Fehler: ${esc(e.message)}</div>`; });

    return {
      show: id => show(id),
      get current() { return current; },
      destroy() {
        destroyed = true;
        document.removeEventListener('sqllabor:learnDone', onDoneEvt);
        container.classList.remove('lp-host');
        container.innerHTML = '';
      },
    };
  }

  L.learnPane = { mount };
})();
