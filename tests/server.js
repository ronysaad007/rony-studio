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
        const page = p => { const vs = state.db.reviews.filter(v => v.projectId === p.id), a = vs.filter(v => v.at >= p.sentAt).pop(); return { state: a ? a.decision : 'open', left: p.rounds === '' ? null : Math.max(0, p.rounds - vs.filter(v => v.decision === 'changes').length), title: p.title, type: p.type, link: p.show || p.drive, message: p.ask, name: 'Test Studio', phone: '0500000009', cover: '', asked: vs.filter(v => v.note).map(v => ({ at: v.at.slice(0, 10), note: v.note })) }; };
        if (b.action === 'review') {
          const p = state.db.projects.find(x => x.share && x.share === b.t);
          if (p && b.decision) state.db.reviews.push({ id: 'v' + state.db.reviews.length, projectId: p.id, at: new Date().toISOString(), decision: b.decision, note: b.note || '' });
          out = p ? { ok: true, page: page(p) } : { ok: false, error: 'This link is no longer active.' };
        } else if (b.key !== '1234') out = { ok: false, error: 'Wrong passcode' };
        else if (state.refuse && b.table === state.refuse) out = { ok: false, error: 'Sheet error' };
        else if (b.action === 'all') out = { ok: true, schema: 'auto', token: 'tok', backup: state.lastBackup, links: true, ...state.db, covers: undefined };
        else if (b.action === 'covers') out.covers = state.db.covers.filter(c => b.ids.includes(c.id));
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
    if (/^\/(old\/)?app\.js$|^\/client\.html$/.test(url.pathname)) data = String(data).replace(/^const SHEET_URL = .*$/m, `const SHEET_URL = 'http://localhost:${port}/api';`);
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); res.end(data);
  });
  return new Promise(ok => server.listen(port, () => ok({ state, close: () => server.close() })));
};
