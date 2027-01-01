/**
 * Rony Saad Studio — Google Sheets backend.
 *
 * Setup (once):
 *   1. Open your Google Sheet → Extensions → Apps Script, paste this file, Save.
 *   2. Run `setup` once (Run ▸ setup) and approve access. It creates the tabs and
 *      prints your passcode in the execution log (View ▸ Logs).
 *   3. Deploy ▸ New deployment ▸ Web app — Execute as: Me, Who has access: Anyone.
 *      Copy the Web app URL and paste it, with the passcode, into the Studio app.
 *
 * Google Calendar: run `connectCalendar` once (Run ▸ connectCalendar) and approve access. It creates a
 * calendar called "Freelance" and keeps every dated booking in it as the app saves projects.
 *
 * To change the passcode: Project Settings ▸ Script properties ▸ APP_KEY.
 * After editing this file: Deploy ▸ Manage deployments ▸ Edit ▸ Version: New version.
 */

const TABLES = {
  projects: ['id', 'code', 'client', 'phone', 'email', 'instagram', 'title', 'type', 'date', 'time',
             'location', 'price', 'paid', 'expenses', 'status', 'marketing', 'posted', 'source',
             'drive', 'notes', 'created', 'updated', 'calEvent', 'discount', 'hours', 'payments', 'noPost',
             'cover', 'share', 'sentAt', 'rounds', 'show', 'ask'],
  items: ['id', 'projectId', 'title', 'status', 'due', 'notes', 'type', 'qty'],
  crew: ['id', 'projectId', 'name', 'role', 'fee', 'paidOn', 'notes'],
  retainers: ['id', 'client', 'brand', 'phone', 'instagram', 'platforms', 'fee', 'adBudget', 'start', 'renewal',
              'nextReport', 'posts', 'reels', 'stories', 'status', 'paidMonths', 'services', 'notes', 'created', 'updated'],
  expenses: ['id', 'date', 'category', 'amount', 'projectId', 'note', 'created'],
  docs: ['id', 'projectId', 'kind', 'no', 'date', 'client', 'total', 'data', 'created'],
  settings: ['id', 'value'],
  reviews: ['id', 'projectId', 'at', 'decision', 'note'],
  covers: ['id', 'data'],
};
const SHEET_NAMES = { projects: 'Projects', items: 'Deliverables', crew: 'Team', retainers: 'Retainers', expenses: 'Expenses', docs: 'Documents', settings: 'Settings', reviews: 'Client answers', covers: 'Photos' };
// Columns stored as plain text so Sheets never turns them into numbers or dates.
const TEXT_COLS = ['id', 'projectId', 'code', 'no', 'data', 'phone', 'date', 'time', 'due', 'created', 'updated', 'value',
                   'paidOn', 'start', 'renewal', 'nextReport', 'paidMonths', 'discount', 'payments', 'noPost', 'cover', 'share', 'sentAt', 'rounds', 'show', 'ask', 'at', 'decision', 'note'];
const MAX_FAILS = 5, LOCK_SECONDS = 15 * 60, BACKUPS_KEPT = 8;
const CAL_NAME = 'Freelance', CAL_TZ = 'Asia/Dubai', SHOOT_HOURS = 3;

function setup() {
  Object.keys(TABLES).forEach(t => sheet_(t));
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('APP_KEY')) {
    props.setProperty('APP_KEY', String(Math.floor(100000 + Math.random() * 900000)));
  }
  Logger.log('Your Studio passcode: ' + props.getProperty('APP_KEY'));
}

function doGet() {
  return out_({ ok: true, app: 'Rony Saad Studio', message: 'Backend is running.' });
}

function doPost(e) {
  let req = {};
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'Bad request' }); }
  // The only thing open without the passcode: one client's page, found by its long secret link.
  if (req.action === 'review') { try { return out_(review_(req)); } catch (err) { return out_({ ok: false, error: 'Something went wrong. Please try again.' }); } }
  const refused = login_(req);
  if (refused) return out_({ ok: false, error: refused });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    switch (req.action) {
      case 'all':
        // schema 'auto' tells the app that new fields are saved without another script update.
        // token lets this device in even while wrong passcodes have the login locked. backup is the last backup's date.
        return out_({ ok: true, schema: 'auto', token: token_(), backup: lastBackup_(), projects: read_('projects'), items: read_('items'), crew: read_('crew'),
                      retainers: read_('retainers'), expenses: read_('expenses'), docs: read_('docs'), settings: read_('settings'),
                      reviews: read_('reviews'), links: true });
      case 'upsert':
        upsert_(req.table, req.rows || []);
        if (req.table === 'projects') calendarSafe_(() => syncCalendar_((req.rows || []).map(r => String(r.id))));
        return out_({ ok: true });
      case 'delete':
        if (req.table === 'projects') calendarSafe_(() => unschedule_(req.ids || []));
        remove_(req.table, req.ids || []);
        return out_({ ok: true });
      case 'replaceAll':
        Object.keys(TABLES).filter(t => req.data && req.data[t]).forEach(t => {
          const sh = sheet_(t);
          if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent();
          upsert_(t, (req.data && req.data[t]) || []);
        });
        return out_({ ok: true });
      case 'covers': { // photos are big, so the app asks only for the ones it doesn't have yet
        const want = (req.ids || []).map(String);
        return out_({ ok: true, covers: read_('covers').filter(r => want.indexOf(String(r.id)) !== -1) });
      }
      case 'backup':
        return out_({ ok: true, backup: backup_() });
      default:
        return out_({ ok: false, error: 'Unknown action' });
    }
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

// Empty when the request may go on, otherwise why not. After 5 wrong passcodes new logins wait 15 minutes, so the
// passcode can't be guessed; devices already connected carry a token and keep working.
function login_(req) {
  const props = PropertiesService.getScriptProperties(), key = props.getProperty('APP_KEY');
  if (!key) return 'Wrong passcode';
  if (req.token && String(req.token) === token_()) return '';
  const lock = LockService.getScriptLock();
  lock.waitLock(20000); // one at a time, so many guesses at once can't slip past the count
  try {
    const cache = CacheService.getScriptCache(), fails = Number(cache.get('fails') || 0);
    if (fails >= MAX_FAILS) return 'Too many wrong tries. Try again in 15 minutes.';
    if (String(req.key) !== key) { cache.put('fails', String(fails + 1), LOCK_SECONDS); return 'Wrong passcode'; }
    if (fails) cache.remove('fails');
    return '';
  } finally { lock.releaseLock(); }
}

// Made from a secret and the passcode, so changing the passcode signs every device out.
function token_() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('SECRET');
  if (!secret) { secret = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('SECRET', secret); }
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, secret + ':' + props.getProperty('APP_KEY')));
}

// ───────────────────────────── the client's page ─────────────────────────────
// The client opens client.html#<secret>. They see their project's name, your link and message, and answer once each
// time you send it: approved, or what to change. Prices, notes and other projects are never sent here.
function review_(req) {
  const t = String(req.t || '');
  const p = /^[a-z0-9]{24,64}$/.test(t) ? read_('projects').filter(r => String(r.share) === t)[0] : null;
  if (!p || p.status === 'Cancelled') return { ok: false, error: 'This link is no longer active.' };
  if (req.decision) {
    const decision = String(req.decision), note = String(req.note || '').trim().slice(0, 2000);
    if (['approved', 'changes'].indexOf(decision) === -1 || (decision === 'changes' && !note)) return { ok: false, error: 'Please write what you would like to change.' };
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const now = page_(p);
      if (now.state !== 'open') return { ok: true, page: now }; // already answered, or finished
      if (decision === 'changes' && now.left === 0) return { ok: false, error: 'All the included changes are used.' };
      // The leading space keeps the Sheet from ever reading a client's text as a formula.
      upsert_('reviews', [{ id: Utilities.getUuid(), projectId: String(p.id), at: new Date().toISOString(), decision: decision, note: /^[=+@-]/.test(note) ? ' ' + note : note }]);
    } finally { lock.releaseLock(); }
  }
  return { ok: true, page: page_(p, true) };
}
function page_(p, full) {
  const all = read_('reviews').filter(r => String(r.projectId) === String(p.id)).sort((a, b) => (String(a.at) < String(b.at) ? -1 : 1));
  const sent = String(p.sentAt || ''), answer = sent ? all.filter(r => String(r.at) >= sent).pop() : null;
  const used = all.filter(r => r.decision === 'changes').length;
  const out = { state: !sent ? 'closed' : answer ? String(answer.decision) : 'open', left: String(p.rounds) === '' ? null : Math.max(0, Number(p.rounds) - used) };
  if (!full) return out;
  const set = {}; read_('settings').forEach(s => { set[s.id] = String(s.value); });
  const cover = p.cover ? read_('covers').filter(c => String(c.id) === String(p.id))[0] : null;
  out.title = String(p.title || ''); out.type = String(p.type || '');
  const link = String(p.show || p.drive || '');
  out.link = /^https?:\/\//.test(link) ? link : '';
  out.message = String(p.ask || '');
  out.name = set.businessName || 'Rony Saad'; out.phone = set.phone || '';
  out.cover = cover ? String(cover.data) : '';
  out.asked = all.filter(r => r.decision === 'changes').map(r => ({ at: String(r.at).slice(0, 10), note: String(r.note).trim() }));
  return out;
}

// ───────────────────────────── weekly backup ─────────────────────────────
// Copies every tab (except the photos) to a separate spreadsheet in your Drive. After 8 backups the oldest file is written over.
function lastBackup_() { return PropertiesService.getScriptProperties().getProperty('BACKUP_AT') || ''; }
function backup_() {
  const props = PropertiesService.getScriptProperties();
  const files = JSON.parse(props.getProperty('BACKUPS') || '[]'); // file ids, oldest first
  const today = Utilities.formatDate(new Date(), CAL_TZ, 'yyyy-MM-dd'), name = 'Studio backup ' + today;
  let ss = null;
  if (files.length >= BACKUPS_KEPT) { try { ss = SpreadsheetApp.openById(files.shift()); ss.rename(name); } catch (err) { ss = null; } }
  if (!ss) ss = SpreadsheetApp.create(name);
  files.push(ss.getId());
  props.setProperty('BACKUPS', JSON.stringify(files)); // noted first, so a backup that stops halfway is reused, not left behind
  Object.keys(TABLES).filter(t => t !== 'covers').forEach(t => {
    const values = sheet_(t).getDataRange().getValues().map((r, i, all) => r.map((v, c) => cell_(v, all[0][c])));
    const sh = ss.getSheetByName(SHEET_NAMES[t]) || ss.insertSheet(SHEET_NAMES[t]);
    sh.clear();
    room_(sh, values.length, values[0].length);
    sh.getRange(1, 1, values.length, values[0].length).setNumberFormat('@').setValues(values);
  });
  props.setProperty('BACKUP_AT', today);
  return today;
}

// A new tab has 26 columns and 1000 rows; add more when they are needed.
function room_(sh, rows, cols) {
  if (sh.getMaxRows() < rows) sh.insertRowsAfter(sh.getMaxRows(), rows - sh.getMaxRows());
  if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function sheet_(table) {
  if (!TABLES[table]) throw new Error('Unknown table ' + table);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAMES[table]);
  if (!sh) sh = ss.insertSheet(SHEET_NAMES[table]);
  const width = Math.max(sh.getLastColumn(), 1);
  const header = sh.getRange(1, 1, 1, width).getValues()[0].map(String);
  const missing = TABLES[table].filter(c => header.indexOf(c) === -1);
  if (missing.length) {
    const start = header.filter(String).length + 1;
    room_(sh, 1, start + missing.length - 1);
    sh.getRange(1, start, 1, missing.length).setValues([missing]);
    sh.getRange(1, 1, 1, start + missing.length - 1).setFontWeight('bold');
    sh.setFrozenRows(1);
    headers_(sh).forEach((c, i) => {
      if (TEXT_COLS.indexOf(c) !== -1) sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
    });
  }
  return sh;
}

function headers_(sh) {
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
}

function cell_(v, col) {
  if (v instanceof Date) {
    const tz = Session.getScriptTimeZone();
    return Utilities.formatDate(v, tz, col === 'time' ? 'HH:mm' : 'yyyy-MM-dd');
  }
  return v;
}

function read_(table) {
  const sh = sheet_(table);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const cols = headers_(sh);
  return sh.getRange(2, 1, last - 1, cols.length).getValues()
    .filter(r => String(r[cols.indexOf('id')]).trim() !== '')
    .map(r => { const o = {}; cols.forEach((c, i) => { if (c) o[c] = cell_(r[i], c); }); return o; });
}

// A field the app sends that the sheet has no column for yet gets its own column, stored as text,
// so new app features never need this script to be updated again.
function ensureCols_(sh, rows) {
  const cols = headers_(sh);
  const seen = {};
  rows.forEach(r => Object.keys(r).forEach(k => { seen[k] = true; }));
  const extra = Object.keys(seen).filter(k => cols.indexOf(k) === -1 && /^[A-Za-z][A-Za-z0-9]{0,40}$/.test(k));
  if (!extra.length) return cols;
  const start = cols.filter(String).length + 1;
  room_(sh, 1, start + extra.length - 1);
  sh.getRange(1, start, 1, extra.length).setValues([extra]).setFontWeight('bold');
  sh.getRange(2, start, Math.max(1, sh.getMaxRows() - 1), extra.length).setNumberFormat('@');
  return headers_(sh);
}

function upsert_(table, rows) {
  if (!rows.length) return;
  const sh = sheet_(table);
  const cols = ensureCols_(sh, rows);
  const idCol = cols.indexOf('id');
  const last = sh.getLastRow();
  const ids = last > 1 ? sh.getRange(2, idCol + 1, last - 1, 1).getValues().map(r => String(r[0])) : [];
  const appends = [];
  rows.forEach(row => {
    const at = ids.indexOf(String(row.id));
    if (at === -1) {
      appends.push(cols.map(c => (c in row ? row[c] : '')));
      return;
    }
    const range = sh.getRange(at + 2, 1, 1, cols.length);
    const current = range.getValues()[0];
    range.setValues([cols.map((c, i) => (c in row ? row[c] : current[i]))]);
  });
  if (!appends.length) return;
  const room = sh.getMaxRows() - sh.getLastRow();
  if (room < appends.length) sh.insertRowsAfter(sh.getMaxRows(), appends.length - room + 100);
  sh.getRange(sh.getLastRow() + 1, 1, appends.length, cols.length).setValues(appends);
}

function remove_(table, ids) {
  const sh = sheet_(table);
  const cols = headers_(sh);
  const idCol = cols.indexOf('id');
  const last = sh.getLastRow();
  if (last < 2) return;
  const values = sh.getRange(2, idCol + 1, last - 1, 1).getValues();
  const want = ids.map(String);
  for (let i = values.length - 1; i >= 0; i--) {
    if (want.indexOf(String(values[i][0])) !== -1) sh.deleteRow(i + 2);
  }
}

// ───────────────────────────── Google Calendar ─────────────────────────────

// Run once from the editor: approves Calendar access and puts every dated booking in the Freelance calendar.
function connectCalendar() {
  const sh = sheet_('projects'), last = sh.getLastRow();
  calendar_();
  if (last < 2) return;
  const ids = sh.getRange(2, headers_(sh).indexOf('id') + 1, last - 1, 1).getValues().map(r => String(r[0])).filter(String);
  syncCalendar_(ids);
  Logger.log('The "' + CAL_NAME + '" calendar is ready. Checked ' + ids.length + ' projects.');
}

// A calendar problem must never stop the app from saving.
function calendarSafe_(fn) {
  try { fn(); } catch (err) { console.warn('Calendar sync skipped: ' + (err && err.message || err)); }
}

function calendar_() {
  const found = CalendarApp.getOwnedCalendarsByName(CAL_NAME);
  if (found.length) return found[0];
  return CalendarApp.createCalendar(CAL_NAME, { timeZone: CAL_TZ, color: CalendarApp.Color.ORANGE, summary: 'Freelance shoots from the Rony Saad Studio app' });
}

// Create, move or remove the calendar event for each project id, and remember its event id in the sheet.
function syncCalendar_(ids) {
  const sh = sheet_('projects'), cols = headers_(sh), last = sh.getLastRow();
  if (last < 2 || !ids.length) return;
  const evCol = cols.indexOf('calEvent');
  const rows = sh.getRange(2, 1, last - 1, cols.length).getValues();
  let cal = null;
  rows.forEach((r, i) => {
    const p = {};
    cols.forEach((c, j) => { p[c] = cell_(r[j], c); });
    if (ids.indexOf(String(p.id)) === -1) return;
    cal = cal || calendar_();
    const known = String(p.calEvent || '');
    let ev = known ? cal.getEventById(known) : null;
    if (!p.date || p.status === 'Cancelled') {
      if (ev) ev.deleteEvent();
      if (known) sh.getRange(i + 2, evCol + 1).setValue('');
      return;
    }
    const title = (p.status === 'Inquiry' ? '(Inquiry) ' : p.status === 'Quoted' ? '(Quote) ' : '') + (p.title || p.client) +
      (p.client && String(p.title).indexOf(p.client) === -1 ? ' · ' + p.client : '');
    const timed = /^\d{1,2}:\d{2}/.test(String(p.time || ''));
    const hours = Number(p.hours) > 0 ? Number(p.hours) : SHOOT_HOURS; // the shoot's length, or 3 hours if not set
    const start = timed ? Utilities.parseDate(p.date + ' ' + String(p.time).slice(0, 5), CAL_TZ, 'yyyy-MM-dd HH:mm') : null;
    const day = Utilities.parseDate(String(p.date), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    if (!ev) ev = timed ? cal.createEvent(title, start, new Date(start.getTime() + hours * 36e5)) : cal.createAllDayEvent(title, day);
    else if (timed) ev.setTime(start, new Date(start.getTime() + hours * 36e5));
    else ev.setAllDayDate(day);
    ev.setTitle(title);
    ev.setLocation(String(p.location || ''));
    ev.setDescription(description_(p));
    if (ev.getId() !== known) sh.getRange(i + 2, evCol + 1).setValue(ev.getId());
  });
}

function description_(p) {
  const n = v => Number(v) || 0;
  // A discount is "10%" or an amount; the event shows what the client actually pays.
  const d = String(p.discount || '').trim(), off = Math.min(n(p.price), Math.round(/%$/.test(d) ? n(p.price) * n(d.slice(0, -1)) / 100 : n(d)));
  const price = n(p.price) - off;
  const phone = String(p.phone || '').replace(/\D/g, '').replace(/^00/, '').replace(/^05(\d{8})$/, '9715$1');
  return [
    'Client: ' + (p.client || ''),
    p.phone ? 'Phone: ' + p.phone + (phone ? '  ·  WhatsApp: https://wa.me/' + phone : '') : '',
    [p.type, p.status, n(p.hours) ? n(p.hours) + (n(p.hours) === 1 ? ' hour' : ' hours') : ''].filter(String).join(' · '),
    String(p.marketing).toUpperCase() === 'TRUE' ? 'Free shoot for my page' :
      (price ? 'Price ' + price + (off ? ' (after ' + d + ' discount)' : '') + (n(p.paid) ? ' · received ' + n(p.paid) : '') + (price > n(p.paid) ? ' · due ' + (price - n(p.paid)) : '') : ''),
    p.notes ? '\n' + p.notes : '',
    '\n' + (p.code || '') + ' · managed by the Studio app. Change it there and this event follows.',
  ].filter(String).join('\n');
}

function unschedule_(ids) {
  const sh = sheet_('projects'), cols = headers_(sh), last = sh.getLastRow();
  if (last < 2) return;
  const rows = sh.getRange(2, 1, last - 1, cols.length).getValues();
  const idCol = cols.indexOf('id'), evCol = cols.indexOf('calEvent');
  let cal = null;
  rows.forEach(r => {
    if (ids.indexOf(String(r[idCol])) === -1 || !r[evCol]) return;
    cal = cal || calendar_();
    const ev = cal.getEventById(String(r[evCol]));
    if (ev) ev.deleteEvent();
  });
}
