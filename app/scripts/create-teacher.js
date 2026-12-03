'use strict';
// Lehrkraft-Konto auf der Kommandozeile anlegen (sonst: Admin-Oberflaeche, Seite "Lehrkräfte").
//   docker compose exec app node scripts/create-teacher.js Vorname [Kürzel]
const { adminPool, initMeta } = require('../lib/db');
const sus = require('../lib/sus');
(async () => {
  const [vorname, kuerzel] = process.argv.slice(2);
  if (!vorname) { console.error('Aufruf: node scripts/create-teacher.js Vorname [Kürzel]'); process.exit(1); }
  await initMeta();
  const t = await sus.createTeacher(vorname, kuerzel, null);
  console.log(`Lehrkraft angelegt: Benutzer "${t.username}", Passwort: ${t.password}`);
  await adminPool.end();
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
