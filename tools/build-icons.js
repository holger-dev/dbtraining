#!/usr/bin/env node
// Erzeugt app/public/js/icons.js aus lucide-static (ISC-Lizenz).
// Aufruf: node tools/build-icons.js <pfad-zu-lucide-static/icons>
'use strict';
const fs = require('fs');
const path = require('path');
const dir = process.argv[2];
if (!dir) { console.error('Aufruf: node tools/build-icons.js <lucide-static/icons>'); process.exit(1); }
const NAMES = {
  team: 'users', invite: 'user-plus', snap: 'database-backup', versions: 'history', trash: 'trash-2',
  book: 'book-open', learn: 'graduation-cap', tutorial: 'list-checks', tour: 'compass', play: 'play',
  plus: 'plus', reset: 'rotate-ccw', refresh: 'refresh-cw', pen: 'pencil', eye: 'eye', key: 'key-round',
  clipboard: 'clipboard-list', save: 'save', palette: 'palette', print: 'printer', mail: 'mail',
  check: 'check', x: 'x', warn: 'triangle-alert', bulb: 'lightbulb', party: 'party-popper', hand: 'hand',
  package: 'package', table: 'table-2', view: 'scan-eye', db: 'database', keyboard: 'keyboard',
  film: 'clapperboard', cart: 'shopping-cart', game: 'gamepad-2', pill: 'pill', health: 'stethoscope',
  info: 'info', back: 'arrow-left', download: 'download', upload: 'upload', external: 'external-link',
  ok: 'circle-check', fail: 'circle-x', todo: 'circle', columns: 'columns-2', rows: 'rows-2',
  side: 'panel-left', swap: 'arrow-left-right', below: 'panel-bottom', right: 'panel-right', clock: 'clock',
  file: 'file-text', help: 'circle-help', logout: 'log-out', layout: 'layout-panel-left', paste: 'clipboard-paste',
  type: 'type', bot: 'sparkles', chevronDown: 'chevron-down', chevronUp: 'chevron-up', close: 'x',
  split: 'square-split-horizontal', unsplit: 'square', dots: 'ellipsis', share: 'share-2', crown: 'crown',
  teacher: 'user-round-check', user: 'user-round', search: 'search', filter: 'filter', wand: 'wand-sparkles',
};
const out = {};
for (const [key, file] of Object.entries(NAMES)) {
  const src = fs.readFileSync(path.join(dir, file + '.svg'), 'utf8');
  const inner = src.replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>[\s\S]*$/, '')
    .replace(/\s*\n\s*/g, '').replace(/\s+\/>/g, '/>');
  out[key] = inner;
}
const js = `/* SQL-Labor – Icons (aus Lucide, https://lucide.dev, ISC-Lizenz). Erzeugt mit tools/build-icons.js – nicht von Hand ändern. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Icons = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const P = ${JSON.stringify(out, null, 0).replace(/","/g, '",\n    "')};
  // ic('team') oder ic('team', 18, 'extra-klasse') liefert ein <svg>-Element als HTML-Text.
  function ic(name, size, cls) {
    const p = P[name]; if (!p) return '';
    const s = size || 16;
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + p + '</svg>';
  }
  // Ersetzt <i data-ic="name"></i> im DOM (fuer statisches HTML)
  function hydrate(root) {
    (root || document).querySelectorAll('i[data-ic]').forEach(el => { el.outerHTML = ic(el.dataset.ic, Number(el.dataset.s) || 16, el.className); });
  }
  return { ic, hydrate, names: Object.keys(P) };
});
`;
fs.writeFileSync(path.join(__dirname, '..', 'app', 'public', 'js', 'icons.js'), js);
console.log('icons.js:', Object.keys(out).length, 'Icons');
