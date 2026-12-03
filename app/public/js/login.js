(async function () {
  try {
    const me = await fetch('/api/me').then(r => r.json());
    if (me.user) { location.replace('/app'); return; }
  } catch (e) { /* weiter zum Login */ }
  const f = document.getElementById('login');
  const err = document.getElementById('err');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    err.textContent = '';
    const btn = f.querySelector('button'); btn.disabled = true;
    try {
      const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: f.username.value.trim(), password: f.password.value }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Anmeldung fehlgeschlagen');
      location.replace(j.role === 'admin' || j.role === 'teacher' ? '/app#/admin' : '/app#/sql');
    } catch (e) { err.textContent = e.message; btn.disabled = false; }
  });
})();
