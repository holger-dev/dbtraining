'use strict';
function req(name, fallback) {
  const v = process.env[name];
  if (v === undefined || v === '') {
    if (fallback !== undefined) return fallback;
    throw new Error(`Umgebungsvariable ${name} fehlt`);
  }
  return v;
}

module.exports = {
  port: parseInt(req('PORT', '3000'), 10),
  dbHost: req('DB_HOST', 'db'),
  dbPort: parseInt(req('DB_PORT', '3306'), 10),
  dbRootPassword: req('DB_ROOT_PASSWORD'),
  metaDb: req('META_DB', 'lernserver'),
  adminUser: req('ADMIN_USER', 'admin'),
  adminPassword: process.env.ADMIN_PASSWORD || '',
  cookieSecure: req('COOKIE_SECURE', 'true') === 'true',
  trustProxy: req('TRUST_PROXY', '1'),
  siteName: req('SITE_NAME', 'SQL-Labor LF5'),
  // Grenzen fuer SuS
  maxStatementTime: parseInt(req('MAX_STATEMENT_TIME', '10'), 10), // Sekunden pro Anweisung
  maxUserConnections: parseInt(req('MAX_USER_CONNECTIONS', '5'), 10),
  maxQueriesPerHour: parseInt(req('MAX_QUERIES_PER_HOUR', '20000'), 10),
  maxResultRows: parseInt(req('MAX_RESULT_ROWS', '1000'), 10),
  maxSqlBytes: parseInt(req('MAX_SQL_BYTES', String(5 * 1024 * 1024)), 10),
  sessionHours: parseInt(req('SESSION_HOURS', '12'), 10),
  // Speicherplatz pro Konto (Summe aller eigenen Datenbanken) und Anzahl Datenbanken
  maxDbMb: parseInt(req('MAX_DB_MB', '300'), 10),
  maxDbs: parseInt(req('MAX_DBS', '50'), 10),
};
