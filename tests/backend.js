// Runs apps-script/Code.gs against small stand-ins for Google's services: login, lock and backup.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert'), crypto = require('crypto');
const props = { APP_KEY: '123456' }, cache = {}, files = {};
const sheet = () => { let rows = [['']], cols = 26; return {
  getMaxColumns: () => cols, insertColumnsAfter(a, n) { cols += n; },
  getLastColumn: () => rows[0].length, getLastRow: () => rows.filter(r => r.some(v => v !== '')).length, getMaxRows: () => 1000, setFrozenRows() {}, clear() { rows = [['']]; },
  getDataRange() { return this.getRange(1, 1, rows.length, rows[0].length); },
  getRange: (r, c, h = 1, w = 1) => { assert(c + w - 1 <= cols, 'outside the sheet'); const range = { getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => (rows[r - 1 + i] || [])[c - 1 + j] ?? '')),
    setValues(v) { v.forEach((row, i) => row.forEach((x, j) => { rows[r - 1 + i] = rows[r - 1 + i] || []; rows[r - 1 + i][c - 1 + j] = x; })); return range; }, setFontWeight: () => range, setNumberFormat: () => range }; return range; } }; };
const book = id => { const tabs = {}; return { id, tabs, getId: () => id, rename(n) { this.name = n; }, getSheetByName: n => tabs[n], insertSheet: n => (tabs[n] = sheet()) }; };
const main = book('main');
const ctx = vm.createContext({ console, Date, JSON,
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { MimeType: {}, createTextOutput: t => ({ setMimeType: () => JSON.parse(t) }) },
  Utilities: { getUuid: () => crypto.randomUUID(), DigestAlgorithm: {}, computeDigest: (a, s) => crypto.createHash('sha256').update(s).digest(), base64Encode: b => Buffer.from(b).toString('base64'), formatDate: () => '2026-12-26' },
  Session: { getScriptTimeZone: () => 'Asia/Dubai' },
  SpreadsheetApp: { getActiveSpreadsheet: () => main, create: n => { const b = book('f' + Object.keys(files).length); b.name = n; return (files[b.id] = b); }, openById: id => files[id] } });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8'), ctx);
const post = body => ctx.doPost({ postData: { contents: JSON.stringify(body) } });

let r = post({ action: 'all', key: '123456' }); assert(r.ok && r.token);
const token = r.token;
assert(post({ action: 'upsert', key: '123456', table: 'expenses', rows: [{ id: 'e1', amount: 5, brandNew: 'x' }] }).ok);
assert.equal(post({ action: 'all', key: '123456' }).expenses[0].brandNew, 'x');
for (let i = 0; i < 5; i++) assert.equal(post({ action: 'all', key: '0' }).error, 'Wrong passcode');
assert.match(post({ action: 'all', key: '123456' }).error, /Too many/, 'new logins wait');
assert(post({ action: 'all', key: '123456', token }).ok, 'a connected device keeps working');
for (let i = 0; i < 10; i++) assert(post({ action: 'backup', token }).ok);
assert.equal(Object.keys(files).length, 8, 'the oldest file is used again');
assert.equal(files.f1.tabs.Expenses.getRange(2, 1).getValues()[0][0], 'e1');
props.APP_KEY = '999999'; delete cache.fails;
assert.equal(post({ action: 'all', key: '123456', token }).error, 'Wrong passcode', 'a new passcode signs devices out');
console.log('ok   Apps Script: login, lock, new columns, backup');
