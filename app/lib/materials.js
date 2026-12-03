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
const Icons = require('../public/js/icons.js');
// :ic-name: im Markdown wird zu einem Icon (gleiche Icons wie in der Oberfläche)
const withIcons = html => html.replace(/:ic-([a-zA-Z]+):/g, (all, n) => Icons.ic(n, 15) || all);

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
    const html = withIcons(marked.parse(body));
    const text = html.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
      .replace(/:ic-[a-zA-Z]+:/g, ' ').replace(/\s+/g, ' ').trim();
    items.push({ id, title: meta.title || id, kapitel: meta.kapitel || 'Allgemein', kurz: meta.kurz || '', html, text });
  }
  cache = items;
  return items;
}

// Volltextsuche: alle Woerter muessen vorkommen (Gross/klein egal); liefert bis zu 3 Textausschnitte pro Kapitel
function search(q) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(w => w.length >= 2).slice(0, 6);
  if (!words.length) return [];
  const out = [];
  for (const m of load()) {
    const hay = (m.title + ' ' + m.kurz + ' ' + m.text).toLowerCase();
    if (!words.every(w => hay.includes(w))) continue;
    const low = m.text.toLowerCase();
    const snippets = []; let count = 0;
    for (const w of words) {
      let i = low.indexOf(w);
      while (i >= 0) {
        count++;
        if (snippets.length < 3 && !snippets.some(s => Math.abs(s.at - i) < 120)) {
          const a = Math.max(0, i - 60), b = Math.min(m.text.length, i + w.length + 80);
          snippets.push({ at: i, text: (a > 0 ? '… ' : '') + m.text.slice(a, b).trim() + (b < m.text.length ? ' …' : '') });
        }
        i = low.indexOf(w, i + w.length);
      }
    }
    const inTitle = words.some(w => m.title.toLowerCase().includes(w));
    out.push({ id: m.id, title: m.title, kapitel: m.kapitel, count, score: count + (inTitle ? 50 : 0), snippets: snippets.sort((x, y) => x.at - y.at).map(s => s.text) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 30).map(({ score, ...x }) => x);
}

module.exports = {
  search,
  index: () => load().map(({ id, title, kapitel, kurz }) => ({ id, title, kapitel, kurz })),
  get: id => {
    const items = load();
    const i = items.findIndex(x => x.id === id);
    if (i < 0) return null;
    const { text, ...item } = items[i];
    return { ...item, prev: items[i - 1] ? { id: items[i - 1].id, title: items[i - 1].title } : null, next: items[i + 1] ? { id: items[i + 1].id, title: items[i + 1].title } : null };
  },
};
