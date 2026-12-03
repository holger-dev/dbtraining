/* SQL-Labor – Live-Synchronisation der Editor-Tabs (Server-Sent Events + Operational Transformation).
 * Jeder Tab ist ein Dokument auf dem Server. Aenderungen werden als Operationen geschickt und vom
 * Server in eine eindeutige Reihenfolge gebracht; alle offenen Browser-Tabs und Teammitglieder
 * bekommen sie sofort. */
(function () {
  'use strict';
  const { TextOp } = window.OT;

  function colorFor(name) {
    let h = 0; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return `hsl(${h}, 70%, 45%)`;
  }

  class LiveDoc {
    constructor(client, meta) {
      this.client = client;
      this.id = meta.id;
      this.meta = meta;
      this.rev = meta.rev;
      this.len = meta.text.length;
      this.outstanding = null; // { op, cid }
      this.buffer = null;      // { op, src }
      this.inflight = false;
      this.users = [];
      this.cursors = {};       // conn -> { bm, sel }
      this.authorMarks = null;
      this.pasteCount = 0;
      this.cm = CodeMirror.Doc(meta.text, 'text/x-mariadb');
      this.restoreMarks();
      this.cm.on('beforeChange', (doc, ch) => this.onBeforeChange(ch));
      this.cm.on('change', (doc, ch) => this.onChange(ch));
    }

    // ---------- lokale Aenderungen
    onBeforeChange(ch) {
      if (ch.origin === 'remote') return;
      if (this.meta.readOnly) { ch.cancel(); return; }
      const from = this.cm.indexFromPos(ch.from), to = this.cm.indexFromPos(ch.to);
      const text = ch.text.join('\n');
      const op = new TextOp().retain(from).delete(to - from).insert(text).retain(this.len - to);
      this.len = op.targetLength;
      if (op.isNoop()) return;
      const src = ch.origin === 'paste' || ch.origin === 'drop' ? 'paste' : (ch.origin === '+app' ? 'app' : 'typed');
      this.local(op, src);
    }
    onChange(ch) {
      if (ch.origin === 'paste' || ch.origin === 'drop' || ch.origin === '+app') {
        const end = CodeMirror.changeEnd(ch);
        const src = ch.origin === '+app' ? 'app' : 'paste';
        if (src === 'paste') this.pasteCount++;
        this.mark(ch.from, end, src);
      }
      if (this.authorMarks && ch.origin !== 'remote') this.authorMark(ch.from, CodeMirror.changeEnd(ch), this.client.me.username);
      if (ch.origin !== 'remote') this.client.emit('localchange', this);
    }
    mark(from, to, src) {
      if (from.line === to.line && from.ch === to.ch) return;
      const m = this.cm.markText(from, to, { inclusiveLeft: false, inclusiveRight: false });
      m.src = src;
      this.saveMarksSoon();
    }
    local(op, src) {
      if (!this.outstanding) this.send(op, src);
      else if (!this.buffer) this.buffer = { op, src };
      else this.buffer = { op: TextOp.compose(this.buffer.op, op), src: rank(src) > rank(this.buffer.src) ? src : this.buffer.src };
    }
    send(op, src) {
      const cid = this.client.conn + '-' + (++this.client.seq);
      this.outstanding = { op, cid, src };
      this.post();
    }
    async post(force) {
      if (!this.outstanding || this.inflight) return;
      if (!force && this.outstanding.cid === this.sentCid) return;
      this.inflight = true;
      const o = this.outstanding;
      this.sentCid = o.cid;
      try {
        await this.client.api('POST', `/api/docs/${this.id}/op`, { rev: this.rev, op: o.op.toJSON(), cid: o.cid, src: o.src });
        this.inflight = false;
        // Waehrend die Anfrage lief, kann die Bestaetigung schon da sein und die naechste Operation warten
        if (this.outstanding && this.outstanding.cid !== this.sentCid) this.post();
      } catch (e) {
        this.sentCid = null;
        this.inflight = false;
        if (/resync|409/.test(e.message)) this.catchUp();
        else if (/zu groß/.test(e.message)) { this.client.emit('error', e.message); this.resyncFull(); }
        else setTimeout(() => this.catchUp(), 2000);
      }
    }

    // ---------- Operationen vom Server
    onServer(ev) {
      if (ev.rev <= this.rev) return;
      if (ev.rev !== this.rev + 1) { this.catchUp(); return; }
      this.rev = ev.rev;
      if (this.outstanding && ev.cid === this.outstanding.cid) {
        this.outstanding = null;
        if (this.buffer) { const b = this.buffer; this.buffer = null; this.send(b.op, b.src); }
        return;
      }
      let op = TextOp.fromJSON(ev.op);
      if (this.outstanding) {
        const [o2, op2] = TextOp.transform(this.outstanding.op, op);
        this.outstanding.op = o2; op = op2;
        if (this.buffer) { const [b2, op3] = TextOp.transform(this.buffer.op, op); this.buffer.op = b2; op = op3; }
      }
      const fromOther = ev.uid !== this.client.me.id;
      this.applyRemote(op, fromOther ? 'team' : (ev.src === 'typed' ? null : ev.src), ev.user);
    }
    applyRemote(op, src, user) {
      const cm = this.cm; let index = 0;
      for (const o of op.ops) {
        if (typeof o === 'number' && o > 0) index += o;
        else if (typeof o === 'string') {
          const p = cm.posFromIndex(index);
          cm.replaceRange(o, p, p, 'remote');
          const end = cm.posFromIndex(index + o.length);
          if (src) this.mark(p, end, src);
          if (this.authorMarks && user) this.authorMark(p, end, user);
          index += o.length;
        } else {
          cm.replaceRange('', cm.posFromIndex(index), cm.posFromIndex(index - o), 'remote');
        }
      }
      this.len = op.targetLength;
      this.client.emit('remotechange', this);
    }
    async catchUp() {
      if (this.catching) return this.catching;
      this.catching = (async () => {
        try {
          const r = await this.client.api('GET', `/api/docs/${this.id}/since?rev=${this.rev}`);
          if (r.resync) this.applyResync(r.text, r.rev);
          else for (const ev of r.ops) this.onServer(ev);
          if (this.outstanding) this.post(true);
        } catch (e) { /* naechster Versuch beim naechsten Ereignis */ }
      })();
      try { await this.catching; } finally { this.catching = null; }
    }
    async resyncFull() {
      const r = await this.client.api('GET', `/api/docs/${this.id}`);
      this.applyResync(r.text, r.rev);
    }
    applyResync(text, rev) {
      const lost = !!this.outstanding;
      this.outstanding = null; this.buffer = null;
      if (this.cm.getValue() !== text) this.cm.replaceRange(text, CodeMirror.Pos(0, 0), this.cm.posFromIndex(this.len), 'remote');
      this.len = text.length; this.rev = rev;
      if (lost) this.client.emit('error', 'Der Tab wurde neu geladen – die letzten Zeichen konnten evtl. nicht gespeichert werden.');
    }

    // ---------- Herkunft fuer den Verlauf (getippt / eingefuegt / Vorlage / Team)
    provenance(fromIdx, toIdx) {
      const text = this.cm.getValue();
      const nonWs = s => s.replace(/\s+/g, '').length;
      const total = nonWs(text.slice(fromIdx, toIdx));
      const out = { pasted: 0, app: 0, team: 0 };
      for (const m of this.cm.getAllMarks()) {
        if (!m.src) continue;
        const f = m.find(); if (!f) continue;
        const a = Math.max(fromIdx, this.cm.indexFromPos(f.from)), b = Math.min(toIdx, this.cm.indexFromPos(f.to));
        if (b <= a) continue;
        const k = m.src === 'paste' ? 'pasted' : m.src;
        out[k] += nonWs(text.slice(a, b));
      }
      let used = out.pasted + out.app + out.team;
      if (used > total) { const f = total / used; out.pasted = Math.round(out.pasted * f); out.app = Math.round(out.app * f); out.team = total - out.pasted - out.app; used = total; }
      const pastes = this.pasteCount; this.pasteCount = 0;
      return { typed: total - used, pasted: out.pasted, app: out.app, team: Math.max(0, out.team), pastes, doc: this.id };
    }
    saveMarksSoon() {
      clearTimeout(this.markTimer);
      this.markTimer = setTimeout(() => this.saveMarks(), 800);
    }
    saveMarks() {
      try {
        const marks = this.cm.getAllMarks().filter(m => m.src && m.find()).map(m => { const f = m.find(); return [this.cm.indexFromPos(f.from), this.cm.indexFromPos(f.to), m.src]; });
        localStorage.setItem(`sqllabor:${this.client.me.username}:marks:${this.id}`, JSON.stringify({ len: this.len, text: hash(this.cm.getValue()), marks }));
      } catch (e) { /* egal */ }
    }
    restoreMarks() {
      try {
        const s = JSON.parse(localStorage.getItem(`sqllabor:${this.client.me.username}:marks:${this.id}`) || 'null');
        if (!s || s.text !== hash(this.cm.getValue())) return;
        for (const [a, b, src] of s.marks) { const m = this.cm.markText(this.cm.posFromIndex(a), this.cm.posFromIndex(b), { inclusiveLeft: false, inclusiveRight: false }); m.src = src; }
      } catch (e) { /* egal */ }
    }

    // ---------- Wer hat was geschrieben (farbig)
    async showAuthors(on) {
      if (this.authorMarks) { this.authorMarks.forEach(m => m.clear()); this.authorMarks = null; }
      if (!on) return null;
      const r = await this.client.api('GET', `/api/docs/${this.id}`);
      this.authorMarks = [];
      let i = 0;
      const runs = JSON.parse(r.authorship || '[]');
      if (r.text !== this.cm.getValue()) return r.users; // gerade in Bewegung – naechstes Mal
      for (const [uid, n] of runs) {
        const u = r.users[uid];
        if (u) this.authorMark(this.cm.posFromIndex(i), this.cm.posFromIndex(i + n), u.username);
        i += n;
      }
      return r.users;
    }
    authorMark(from, to, username) {
      if (!this.authorMarks) return;
      const c = colorFor(username);
      this.authorMarks.push(this.cm.markText(from, to, { css: `background: color-mix(in srgb, ${c} 22%, transparent); border-bottom: 2px solid ${c}`, attributes: { title: username } }));
    }

    // ---------- Cursor der anderen
    onCursor(ev) {
      const old = this.cursors[ev.conn];
      if (old) { old.bm.clear(); if (old.sel) old.sel.clear(); }
      const max = this.len;
      const head = this.cm.posFromIndex(Math.min(ev.head, max)), anchor = this.cm.posFromIndex(Math.min(ev.index, max));
      const w = document.createElement('span');
      w.className = 'rcursor'; w.style.borderColor = colorFor(ev.username);
      const lab = document.createElement('span'); lab.className = 'rcursor-label'; lab.textContent = ev.vorname; lab.style.background = colorFor(ev.username);
      w.appendChild(lab);
      const bm = this.cm.setBookmark(head, { widget: w, insertLeft: true });
      let sel = null;
      if (ev.index !== ev.head) {
        const [a, b] = ev.index < ev.head ? [anchor, head] : [head, anchor];
        sel = this.cm.markText(a, b, { css: `background: color-mix(in srgb, ${colorFor(ev.username)} 25%, transparent)` });
      }
      this.cursors[ev.conn] = { bm, sel, t: Date.now(), username: ev.username };
    }
    dropCursorsNotIn(usernames) {
      for (const [k, c] of Object.entries(this.cursors)) if (!usernames.includes(c.username)) { c.bm.clear(); if (c.sel) c.sel.clear(); delete this.cursors[k]; }
    }
  }
  const rank = s => ({ typed: 0, app: 1, paste: 2 }[s] || 0);
  function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return h + ':' + s.length; }

  class LiveClient {
    constructor(api, me) {
      this.api = api; this.me = me; this.conn = null; this.seq = 0;
      this.docs = new Map(); this.handlers = {}; this.subs = new Set(); this.online = new Set();
    }
    on(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); }
    off(ev, fn) { this.handlers[ev] = (this.handlers[ev] || []).filter(f => f !== fn); }
    emit(ev, data) { for (const fn of this.handlers[ev] || []) { try { fn(data); } catch (e) { console.error(e); } } }
    connect() {
      const es = new EventSource('/api/events');
      this.es = es;
      es.addEventListener('hello', e => {
        this.conn = JSON.parse(e.data).conn;
        this.sync();
        for (const d of this.docs.values()) d.catchUp();
        this.emit('connected');
      });
      es.addEventListener('op', e => { const ev = JSON.parse(e.data); const d = this.docs.get(ev.doc); if (d) d.onServer(ev); });
      es.addEventListener('cursor', e => { const ev = JSON.parse(e.data); const d = this.docs.get(ev.doc); if (d) d.onCursor(ev); });
      es.addEventListener('presence', e => {
        const ev = JSON.parse(e.data); const d = this.docs.get(ev.doc);
        if (d) { d.users = ev.users; d.dropCursorsNotIn(ev.users.map(u => u.username)); }
        this.emit('presence', ev);
      });
      es.addEventListener('online', e => { this.online = new Set(JSON.parse(e.data).users); this.emit('online', this.online); });
      for (const name of ['docs', 'meta', 'invite', 'shares', 'dbchange', 'snapshots', 'versions']) {
        es.addEventListener(name, e => this.emit(name, JSON.parse(e.data)));
      }
      es.onerror = () => this.emit('disconnected');
    }
    open(meta) {
      let d = this.docs.get(meta.id);
      if (d) { Object.assign(d.meta, meta, { text: undefined }); return d; }
      d = new LiveDoc(this, meta);
      this.docs.set(meta.id, d);
      return d;
    }
    close(id) { const d = this.docs.get(id); if (d) d.saveMarks(); this.docs.delete(id); this.subs.delete(id); this.sync(); }
    want(ids) { for (const id of ids) this.subs.add(id); this.sync(); }
    unwant(ids) { for (const id of ids) this.subs.delete(id); this.sync(); }
    sync() {
      clearTimeout(this.syncTimer);
      this.syncTimer = setTimeout(() => {
        if (!this.conn) return;
        this.api('POST', '/api/live/sub', { conn: this.conn, docs: [...this.subs] }).catch(() => {});
      }, 50);
    }
    sendCursor(doc, anchor, head) {
      const now = Date.now();
      clearTimeout(this.curTimer);
      const go = () => { this.lastCur = Date.now(); if (this.conn) this.api('POST', '/api/live/cursor', { conn: this.conn, doc: doc.id, index: anchor, head, rev: doc.rev }).catch(() => {}); };
      if (!this.lastCur || now - this.lastCur > 120) go(); else this.curTimer = setTimeout(go, 120);
    }
  }

  window.Live = { LiveClient, colorFor };
}());
