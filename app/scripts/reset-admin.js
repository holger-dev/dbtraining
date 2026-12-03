'use strict';
// Notfall: Admin-Passwort neu setzen.  docker compose exec app node scripts/reset-admin.js
const bcrypt = require('bcryptjs');
const { adminPool, M } = require('../lib/db');
const { randomPassword } = require('../lib/sus');
const config = require('../lib/config');
(async () => {
  const pw = randomPassword(true);
  const [r] = await adminPool.query(`UPDATE ${M}.users SET pw_hash = ? WHERE role = 'admin' AND username = ?`, [await bcrypt.hash(pw, 10), config.adminUser]);
  if (!r.affectedRows) { console.error('Kein Admin-Konto gefunden.'); process.exit(1); }
  await adminPool.query(`DELETE FROM ${M}.sessions WHERE user_id IN (SELECT id FROM ${M}.users WHERE role = 'admin')`);
  console.log(`Neues Passwort für "${config.adminUser}": ${pw}`);
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
