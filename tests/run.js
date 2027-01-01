// Opens the real app in a browser with made-up data and checks the things that must never break.
// Run: npm test
const { chromium } = require('playwright'), assert = require('assert'), serve = require('./server');
const pad = n => String(n).padStart(2, '0'), ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const month = n => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); return ymd(d); };
const now = ymd(new Date());
const P = (id, x) => ({ id, code: 'PR-' + id.replace(/\D/g, '').padStart(4, '0'), client: 'Client ' + id, title: 'Shoot ' + id, type: 'Event', status: 'Booked', price: 0, paid: 0, created: day(-100), ...x });
const seed = () => ({
  projects: [
    P('p1', { client: 'Big Co', phone: '0500000001', status: 'Delivered', date: day(-20), price: 1000 }),
    P('p2', { client: 'Big Co', phone: '0500000001', status: 'Shot', date: day(-10), price: 2000, paid: 500, payments: JSON.stringify([{ d: now, a: 500 }]) }),
    P('p3', { client: 'Sara', status: 'Editing', date: day(-30), price: 800, paid: 800 }),
    P('p4', { client: 'Next Month', date: month(1).slice(0, 8) + '15', price: 9000 }),
    P('p5', { client: 'Old Friend', phone: '0500000005', status: 'Delivered', date: day(-90), price: 300, paid: 300 }),
  ],
  items: [
    { id: 'i1', projectId: 'p1', title: 'Photos', type: 'Photos', status: 'Pending', due: day(-5), qty: 1 },
    { id: 'i2', projectId: 'p3', title: 'Reel', type: 'Reel', status: 'Pending', due: day(-3), qty: 1 },
    { id: 'i3', projectId: 'p3', title: 'Photos', type: 'Photos', status: 'Editing', due: '', qty: 1 },
  ],
  crew: [{ id: 'c1', projectId: 'p4', name: 'Helper', role: 'Editor', fee: 2000, paidOn: '' }, { id: 'c2', projectId: 'p2', name: 'Ali', role: 'Editor', fee: 100, paidOn: now }],
  retainers: [{ id: 'r1', client: 'Monthly', fee: 1000, start: month(-3), status: 'Active', paidMonths: month(-3).slice(0, 7) }],
  expenses: [], docs: [{ id: 'd1', projectId: 'p5', kind: 'invoice', no: 'INV-0005', date: day(-80), client: 'Old Friend', total: 0, created: '', data: JSON.stringify({ kind: 'invoice', price: 300, paid: 300, balance: 0, items: [], biz: {} }) }],
  settings: [{ id: 'businessName', value: 'Test Studio' }], reviews: [], covers: [],
});

(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  // Both sizes run side by side, each with its own pretend Sheet.
  await Promise.all([['computer', { width: 1280, height: 850 }, 8123], ['phone', { width: 375, height: 812 }, 8124]].map(async ([device, viewport, port]) => {
    const { state, close } = await serve(port, seed()), out = [`\n${device}`];
    const check = async (name, fn) => { try { await fn(); out.push('ok   ' + name); } catch (e) { failed++; out.push('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 14).join('\n     ')); } };
    const ctx = await browser.newContext({ viewport }), pg = await ctx.newPage(), errors = [];
    pg.setDefaultTimeout(6000);
    pg.on('pageerror', e => errors.push(e.message));
    const go = async v => { await pg.evaluate(h => { location.hash = h; }, v); await pg.waitForTimeout(150); };
    const settle = () => pg.waitForFunction(() => !queue.length && !flushing);
    const kpi = i => pg.locator('#view .kpi b').nth(i).innerText();
    await pg.goto(`http://localhost:${port}/`);
    await pg.fill('#cKey', '1234'); await pg.click('#cGo');
    await pg.waitForFunction(() => db.projects.length === 5 && lastSync);
    await pg.waitForTimeout(300);

    await check('starts again with saved data (the bug of 19 Nov)', async () => {
      await pg.reload(); await pg.waitForSelector('#view h1'); await pg.waitForTimeout(400);
      assert(await pg.evaluate(() => window.appReady && !document.querySelector('#fixGo')));
    });
    await check('every page opens and fits the screen', async () => {
      for (const v of ['today', 'projects/list', 'projects/board', 'clients', 'money', 'money/charts', 'money/docs', 'money/expenses', 'money/team', 'portfolio', 'retainers', 'settings']) {
        await go(v); assert(await pg.locator('#view h1').isVisible(), v);
        assert(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), v + ' is wider than the screen');
      }
    });
    await check('late deliveries ignore delivered projects', async () => { await go('today'); assert.match(await pg.locator('#t-sum').innerText(), /· 1 late/); });
    await check('this month leaves out next month and unpaid team', async () => {
      await go('money'); await pg.click('[data-period=month]');
      const st = await pg.evaluate(() => { const m = moneyStats(...periodRange()); return [m.live.some(p => p.id === 'p4'), m.team, moneyStats('0000', '9999').team]; });
      assert.deepEqual(st, [false, 100, 100]);
    });
    await check('table total matches the tiles for every period', async () => {
      for (const p of ['month', '3m', 'year', 'all']) {
        const r = await pg.evaluate(k => { ui.period = k; const m = moneyStats(...periodRange()), b = periodBuckets().map(x => moneyStats(x.from, x.to)); return [m.received, b.reduce((a, x) => a + x.received, 0), m.revenue, b.reduce((a, x) => a + x.revenue, 0)]; }, p);
        if (p === 'all') continue; // future bookings have no column yet
        assert.equal(r[0], r[1], p); assert.equal(r[2], r[3], p);
      }
      await pg.evaluate(() => { ui.period = 'year'; render(); });
    });
    await check('one client with two unpaid projects is one line, with a statement', async () => {
      assert.equal(await pg.locator('#m-collect details.owes').count(), 1);
      assert.match(await pg.locator('#m-collect details.owes summary b').innerText(), /2,500 · Big Co/);
      const d = await pg.evaluate(() => { const x = statementDoc(owedBy('971500000001')[0] && '971500000001'); return [JSON.parse(x.data).total, docHtml(JSON.parse(x.data), x)]; });
      assert.equal(d[0], 2500); assert.match(d[1], /Shoot p1[\s\S]*Shoot p2/);
    });
    await check('missed retainer months stay on the list', async () => { assert.match(await pg.locator('#m-collect').innerText(), /3,000 · Monthly/); });
    await check('a paid invoice shows its full amount', async () => { await go('money/docs'); assert.match(await pg.locator('#dlist').innerText(), /INV-0005 · AED 300/); });
    await check('closing with unsaved changes asks first', async () => {
      await go('projects/list'); await pg.evaluate(() => openProject('p3', null, 'notes'));
      await pg.keyboard.press('Escape'); assert(await pg.locator('#drawer').isHidden(), 'no changes: closes');
      await pg.evaluate(() => openProject('p3', null, 'notes')); await pg.fill('#f-notes', 'keep me');
      await pg.keyboard.press('Escape'); assert(await pg.locator('#unsaved').isVisible());
      await pg.click('#unSave'); assert(await pg.locator('#drawer').isHidden());
      assert.equal(await pg.evaluate(() => project('p3').notes), 'keep me');
      await pg.evaluate(() => openProject('p3', null, 'notes')); await pg.fill('#f-notes', 'drop me');
      await pg.click('#drawer [data-close]'); await pg.click('#unDrop');
      assert.equal(await pg.evaluate(() => project('p3').notes), 'keep me');
    });
    await check('Delivered ticks off what is left, Undo brings it back', async () => {
      await pg.evaluate(() => setStatus('p3', 'Delivered'));
      assert.deepEqual(await pg.evaluate(() => itemsOf('p3').map(i => i.status)), ['Delivered', 'Delivered']);
      await pg.click('#toast button');
      assert.deepEqual(await pg.evaluate(() => [project('p3').status, ...itemsOf('p3').map(i => i.status)]), ['Editing', 'Pending', 'Editing']);
      await settle();
    });
    await check('a refused change does not block the next ones', async () => {
      state.refuse = 'projects';
      await pg.evaluate(() => { patchProject('p3', { notes: 'refused' }); saveRow('expenses', normX({ id: 'e1', amount: 5, note: 'after' })); });
      await pg.waitForFunction(() => parked.length === 1 && !queue.length && !flushing);
      assert(state.db.expenses.some(x => x.id === 'e1'));
      await pg.evaluate(() => pull(true)); await settle();
      assert.equal(await pg.evaluate(() => project('p3').notes), 'refused', 'still shown on this device');
      state.refuse = null; await pg.evaluate(() => pull());
      assert.equal(state.db.projects.find(p => p.id === 'p3').notes, 'refused');
      assert.equal(await pg.evaluate(() => parked.length), 0);
    });
    await check('a monthly expense fills in by itself, once', async () => {
      await go('money/expenses'); await pg.evaluate(() => openExpense(null, {}));
      await pg.fill('#x-amount', '100'); await pg.fill('#x-date', month(-2)); await pg.fill('#x-note', 'Adobe'); await pg.check('#x-repeat');
      await pg.click('#xForm button[type=submit]'); await settle();
      const n = () => state.db.expenses.filter(x => x.note === 'Adobe').length;
      assert.equal(n(), 3); await pg.evaluate(() => pull(true)); await settle(); assert.equal(n(), 3);
    });
    await check('payments count on the day they came in', async () => {
      await pg.evaluate(() => patchProject('p2', { paid: 2000 })); await settle();
      assert.deepEqual(JSON.parse(state.db.projects.find(p => p.id === 'p2').payments).map(x => x.a), [500, 1500]);
    });
    await check('past client: Not now hides them', async () => {
      await go('today'); await pg.click('button[data-ping=p5]'); await pg.waitForTimeout(500);
      assert.equal(await pg.locator('[data-ping=p5]').count(), 0); await settle();
    });
    await check('portfolio: Posted moves it out of To post', async () => {
      await go('portfolio'); await pg.click('[data-pf=p5][data-to=posted]'); assert.equal(await pg.locator('[data-pf=p5]').count(), 0); await settle();
      assert.equal(state.db.projects.find(p => p.id === 'p5').posted, true);
    });
    await check('new booking and quotation can be added', async () => {
      await pg.evaluate(() => openQuickAdd()); await pg.fill('#q-client', 'New One'); await pg.fill('#q-price', '700'); await pg.click('#qGo'); await settle();
      assert.equal(state.db.projects.filter(p => p.client === 'New One').length, 1);
      await pg.evaluate(() => openQuickAdd()); await pg.click('[data-kind=Quoted]'); await pg.fill('#q-client', 'Quote Me'); await pg.fill('#q-price', '900'); await pg.click('#qGo');
      await pg.waitForSelector('#qtForm'); await pg.keyboard.press('Escape'); assert(await pg.locator('#drawer').isVisible(), 'only the top window closes'); await pg.evaluate(() => closeLayers()); await settle();
    });
    await check('a background sync never wipes settings being typed', async () => {
      await go('settings'); await pg.fill('#s-tagline', 'Typing…'); await pg.evaluate(() => { document.activeElement.blur(); return pull(true); });
      assert.equal(await pg.inputValue('#s-tagline'), 'Typing…');
    });
    await check('today: your move and who you wait for, without amounts', async () => {
      await go('today');
      assert.match(await pg.locator('#t-move').innerText(), /Shoot p3[\s\S]*Reel: 3 days late/);
      const w = await pg.locator('#t-wait').innerText(); assert.match(w, /Monthly/); assert.doesNotMatch(w, /AED/);
    });
    await check('client link: changes, then approval, come back to Today', async () => {
      await pg.evaluate(() => openProject('p3', null, 'items')); await pg.fill('#f-ask', 'First version'); await pg.click('#clMake'); assert.match(await pg.locator('#toast').innerText(), /Add the link/); await pg.fill('#f-show', 'https://example.com/files'); await pg.click('#clMake'); await pg.waitForSelector('#clCopy'); await settle();
      const url = await pg.evaluate(() => reviewUrl(project('p3'))); await pg.evaluate(() => closeLayers());
      await go('today'); assert.match(await pg.locator('#t-wait').innerText(), /to approve “Shoot p3”/);
      const open = async () => { const c = await browser.newContext({ viewport, serviceWorkers: 'block' }), p2 = await c.newPage(); p2.on('pageerror', e => errors.push(e.message)); await p2.goto(url); await p2.waitForSelector('h1'); return p2; };
      let c = await open(); assert.match(await c.locator('main').innerText(), /First version[\s\S]*2 rounds of changes/); assert.doesNotMatch(await c.locator('main').innerText(), /800|AED/);
      assert(await c.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await c.click('#no'); await c.fill('#note', 'Bigger <b>logo</b>'); await c.click('#send'); await c.waitForSelector('text=Your changes were sent'); await c.context().close();
      await pg.evaluate(() => pull(true)); await go('today'); assert.match(await pg.locator('#t-move').innerText(), /wants changes[\s\S]*Bigger <b>logo<\/b>/);
      await pg.evaluate(() => openProject('p3', null, 'items')); await pg.click('#clMake'); await pg.waitForSelector('#clCopy'); await settle();
      c = await open(); await c.click('#yes'); assert(await c.locator('#yes').isVisible(), 'one tap is not enough'); await c.click('#yes'); await c.waitForSelector('text=Approved. Thank you!'); await c.context().close();
      await pg.evaluate(() => { closeLayers(); return pull(true); }); await go('today'); assert.match(await pg.locator('#t-move').innerText(), /approved/);
      await pg.evaluate(() => openProject('p3', null, 'items')); await pg.click('#clStop'); await pg.click('#clStop'); await settle(); await pg.evaluate(() => closeLayers());
      c = await open(); assert.match(await c.locator('main').innerText(), /no longer active/); await c.context().close();
    });
    await check('your own photo is kept in the Sheet and on the device', async () => {
      const png = Buffer.from(await pg.evaluate(() => { const c = document.createElement('canvas'); c.width = 1600; c.height = 1200; const x = c.getContext('2d'); for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${i * 37 % 360} 70% 50%)`; x.fillRect(i * 91 % 1600, i * 53 % 1200, 60, 60); } return c.toDataURL('image/png').split(',')[1]; }), 'base64');
      await pg.evaluate(() => openProject('p3', null, 'overview')); await pg.setInputFiles('#phIn', { name: 'a.png', mimeType: 'image/png', buffer: png });
      await pg.waitForSelector('#ovPhoto img'); await pg.keyboard.press('Escape'); assert(await pg.locator('#drawer').isHidden(), 'a photo is saved at once'); await settle();
      assert(state.db.covers[0].data.length < 48000); assert(state.db.projects.find(p => p.id === 'p3').cover);
      await pg.evaluate(() => { const s = photoStore('readwrite', t => t.clear()); return s; }); await pg.reload();
      await pg.waitForFunction(() => window.appReady && photos.get('p3') && photos.get('p3').data); await go('projects/list'); assert.equal(await pg.locator('.row[data-open=p3] img').count(), 1);
    });
    await check('light and dark, kept after a reload', async () => {
      await go('settings'); await pg.click('[data-theme-set=light]'); await pg.reload(); assert.equal(await pg.evaluate(() => document.documentElement.dataset.theme), 'light');
      await go('settings'); await pg.click('[data-theme-set=dark]');
    });
    await check('back to the old look and forward again, losing nothing', async () => {
      await pg.click('#sOld'); await pg.waitForURL('**/old/index.html'); await pg.waitForSelector('#view h1'); await settle();
      await pg.goto(`http://localhost:${port}/`); await pg.waitForURL('**/old/index.html'); await pg.waitForSelector('#view h1');
      await pg.evaluate(() => { patchProject('p3', { notes: 'from the old look' }); }); await settle();
      await pg.click('.lookbar button'); await pg.waitForFunction(() => !location.pathname.includes('old') && window.appReady && typeof photos === 'object');
      await pg.evaluate(() => patchProject('p3', { location: 'Dubai' })); await settle();
      const p = state.db.projects.find(x => x.id === 'p3'); assert.equal(p.notes, 'from the old look'); assert(p.cover); assert.equal(p.rounds, '2'); assert.equal(p.ask, 'First version');
    });
    await check('the weekly backup runs once', async () => assert.equal(state.backups, 1));
    await check('four stages: old names from the Sheet are joined', async () => {
      assert.deepEqual(await pg.evaluate(() => [normP({ id: 'a', status: 'Inquiry' }).status, normP({ id: 'b', status: 'Shot' }).status]), ['Quoted', 'Editing']);
      await go('projects/board'); assert.deepEqual(await pg.locator('.kcol .kh .tag').allInnerTexts(), ['Quotation', 'Booked', 'Editing', 'Delivered']);
      await go('today'); assert(await pg.evaluate(() => document.querySelector('.first .cover').offsetHeight <= (innerWidth < 600 ? 80 : 240)));
    });
    await check('a broken start shows a way out', async () => {
      const c2 = await browser.newContext({ viewport, serviceWorkers: 'block' }), p2 = await c2.newPage(); await p2.route('**/app.js', r => r.fulfill({ contentType: 'text/javascript', body: 'throw new Error("x")' }));
      await p2.goto(`http://localhost:${port}/`); assert(await p2.locator('#fixGo').isVisible()); assert(await p2.locator('#fixOld').isVisible()); await c2.close();
    });
    await check('no errors in the browser', async () => assert.deepEqual(errors, []));
    await ctx.close(); close(); console.log(out.join('\n'));
  }));
  await browser.close();
  console.log(failed ? `\n${failed} failed` : '\nAll good'); process.exit(failed ? 1 : 0);
})();
