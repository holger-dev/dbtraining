'use strict';
// Zerlegt ein SQL-Skript in einzelne Anweisungen.
// Beachtet Zeichenketten ('..', "..", `..`), Kommentare (-- , #, /* */) und den
// Client-Befehl DELIMITER (wie in HeidiSQL / mysql-Client), z. B. fuer Trigger und Prozeduren.
// Liefert [{ sql, line }] mit der Startzeile jeder Anweisung (1-basiert).

function isBlank(stmt) {
  // Entfernt normale Kommentare; ausfuehrbare Kommentare /*! ... */ bleiben erhalten.
  let s = '', i = 0;
  while (i < stmt.length) {
    const c = stmt[i], n = stmt[i + 1];
    if (c === '-' && n === '-' && /\s|$/.test(stmt[i + 2] || ' ')) { while (i < stmt.length && stmt[i] !== '\n') i++; continue; }
    if (c === '#') { while (i < stmt.length && stmt[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*' && stmt[i + 2] !== '!') { const e = stmt.indexOf('*/', i + 2); i = e < 0 ? stmt.length : e + 2; continue; }
    s += c; i++;
  }
  return s.trim() === '';
}

function split(text) {
  const out = [];
  let delim = ';';
  let buf = '', bufLine = 1, line = 1, i = 0;
  const len = text.length;
  let atLineStart = true;

  const push = () => {
    const sql = buf.trim();
    if (sql && !isBlank(sql)) out.push({ sql, line: bufLine });
    buf = '';
  };

  while (i < len) {
    // DELIMITER-Befehl am Zeilenanfang (nur ausserhalb einer begonnenen Anweisung sinnvoll)
    if (atLineStart) {
      const m = /^[ \t]*delimiter[ \t]+(\S+)[ \t]*(\r?\n|$)/i.exec(text.slice(i, i + 200));
      if (m && buf.trim() === '') {
        delim = m[1];
        i += m[0].length; line++; buf = ''; bufLine = line; atLineStart = true;
        continue;
      }
    }
    const c = text[i];
    if (buf === '' && /\s/.test(c)) { if (c === '\n') { line++; atLineStart = true; } else atLineStart = false; i++; bufLine = line; continue; }
    if (buf === '') bufLine = line;
    atLineStart = false;

    // Zeichenketten
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      while (j < len) {
        if (text[j] === '\\' && c !== '`') { j += 2; continue; }
        if (text[j] === c) { if (text[j + 1] === c) { j += 2; continue; } break; }
        j++;
      }
      const chunk = text.slice(i, j + 1);
      line += (chunk.match(/\n/g) || []).length;
      buf += chunk; i = j + 1; continue;
    }
    // Kommentare
    if (c === '-' && text[i + 1] === '-' && /[\s]/.test(text[i + 2] || '\n')) {
      let j = text.indexOf('\n', i); if (j < 0) j = len;
      buf += text.slice(i, j); i = j; continue;
    }
    if (c === '#') {
      let j = text.indexOf('\n', i); if (j < 0) j = len;
      buf += text.slice(i, j); i = j; continue;
    }
    if (c === '/' && text[i + 1] === '*') {
      let j = text.indexOf('*/', i + 2); j = j < 0 ? len : j + 2;
      const chunk = text.slice(i, j);
      line += (chunk.match(/\n/g) || []).length;
      buf += chunk; i = j; continue;
    }
    // Trenner
    if (text.startsWith(delim, i)) {
      push(); i += delim.length; continue;
    }
    if (c === '\n') { line++; atLineStart = true; }
    buf += c; i++;
  }
  push();
  return out;
}

module.exports = { split };
