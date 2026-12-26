// Serves the app with a pretend Google Sheet at /api, so tests never touch the real one.
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
module.exports = (port, db) => {
  const state = { db, refuse: null, backups: 0, lastBackup: '', log: [] };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api') {
      let body = ''; req.on('data', c => { body += c; }); req.on('end', () => {
        const b = JSON.parse(body); state.log.push(b);
        let out = { ok: true };
        if (b.key !== '1234') out = { ok: false, error: 'Wrong passcode' };
        else if (state.refuse && b.table === state.refuse) out = { ok: false, error: 'Sheet error' };
        else if (b.action === 'all') out = { ok: true, schema: 'auto', token: 'tok', backup: state.lastBackup, ...state.db };
        else if (b.action === 'backup') { state.backups++; state.lastBackup = '2099-01-01'; out.backup = state.lastBackup; }
        else if (b.action === 'upsert') b.rows.forEach(r => { const t = state.db[b.table], i = t.findIndex(x => x.id === r.id); if (i === -1) t.push(r); else t[i] = { ...t[i], ...r }; });
        else if (b.action === 'delete') state.db[b.table] = state.db[b.table].filter(x => !b.ids.includes(x.id));
        res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(out));
      });
      return;
    }
    const file = path.join(root, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
    let data = fs.readFileSync(file);
    if (url.pathname === '/app.js') data = String(data).replace(/^const SHEET_URL = .*$/m, `const SHEET_URL = 'http://localhost:${port}/api';`);
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); res.end(data);
  });
  return new Promise(ok => server.listen(port, () => ok({ state, close: () => server.close() })));
};
