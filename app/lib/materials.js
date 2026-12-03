'use strict';
// Lernmaterialien: Markdown-Dateien in materials/, sortiert nach Dateiname (01-..., 02-...).
// Kopfzeilen im Format:
//   ---
//   title: Titel
//   kapitel: Gruppe in der Navigation
//   kurz: Ein Satz fuer die Uebersicht
//   ---
const fs = require('fs');
const path = require('path');
const { marked } = require('marked');

const DIR = path.join(__dirname, '..', 'materials');
let cache = null;

function load() {
  if (cache) return cache;
  const items = [];
  for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.md')).sort()) {
    const raw = fs.readFileSync(path.join(DIR, f), 'utf8');
    const m = /^---\n([\s\S]*?)\n---\n/.exec(raw);
    const meta = {};
    if (m) for (const line of m[1].split('\n')) { const i = line.indexOf(':'); if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^"(.*)"$/, '$1'); }
    const body = m ? raw.slice(m[0].length) : raw;
    const id = f.replace(/\.md$/, '');
    items.push({ id, title: meta.title || id, kapitel: meta.kapitel || 'Allgemein', kurz: meta.kurz || '', html: marked.parse(body) });
  }
  cache = items;
  return items;
}

module.exports = {
  index: () => load().map(({ id, title, kapitel, kurz }) => ({ id, title, kapitel, kurz })),
  get: id => {
    const items = load();
    const i = items.findIndex(x => x.id === id);
    if (i < 0) return null;
    return { ...items[i], prev: items[i - 1] ? { id: items[i - 1].id, title: items[i - 1].title } : null, next: items[i + 1] ? { id: items[i + 1].id, title: items[i + 1].title } : null };
  },
};
