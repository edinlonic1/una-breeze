// Dev check: node tools/smoke.js  (needs Playwright). Serves the site, screenshots 390px + 1440px, checks key interactions.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'screenshots');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
});

const failures = [];
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) failures.push(msg); };

async function scrollThrough(page) {
  const height = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < height; y += 400) { await page.evaluate((v) => scrollTo(0, v), y); await page.waitForTimeout(60); }
  await page.waitForTimeout(1800);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(600);
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();

  for (const [name, viewport] of [['mobile-390', { width: 390, height: 844 }], ['desktop-1440', { width: 1440, height: 900 }]]) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !m.text().includes('google') && errors.push(m.text()));
    await page.goto(url, { waitUntil: 'networkidle' });
    await scrollThrough(page);

    const overflow = await page.evaluate(() => [...document.querySelectorAll('body *')]
      .filter((el) => { const r = el.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !el.closest('.rail, .tabs, .hero__media, .lightbox, .drawer, .reserve, .card, .menu__visual'); })
      .slice(0, 5).map((el) => `${el.tagName}.${el.className}`));
    check(overflow.length === 0, `${name}: no horizontal overflow ${overflow.join(' ')}`);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: page not wider than viewport`);

    const broken = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.currentSrc && i.naturalWidth === 0).map((i) => i.currentSrc));
    check(broken.length === 0, `${name}: all loaded images decode ${broken.join(' ')}`);
    const ratio = await page.evaluate(() => [...document.images].filter((i) => i.naturalWidth && i.getAttribute('width'))
      .filter((i) => Math.abs(i.naturalWidth / i.naturalHeight - i.getAttribute('width') / i.getAttribute('height')) > 0.03 && !i.closest('.lightbox')).map((i) => i.currentSrc));
    check(ratio.length === 0, `${name}: width/height attributes match image ratio ${ratio.join(' ')}`);

    await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
    await page.screenshot({ path: path.join(OUT, `${name}-hero.png`) });

    // Tabs: keyboard
    await page.focus('#tab-breakfast');
    await page.keyboard.press('ArrowRight');
    check(await page.evaluate(() => document.activeElement.id === 'tab-grill' && !document.getElementById('panel-grill').hidden), `${name}: ArrowRight moves to next menu tab`);

    // Lightbox
    await page.click('[data-index="2"]');
    check(await page.evaluate(() => document.getElementById('lightbox').open), `${name}: lightbox opens`);
    await page.keyboard.press('ArrowRight');
    check((await page.textContent('.lightbox__count')).startsWith('4 /'), `${name}: lightbox arrow navigation`);
    await page.keyboard.press('Escape');
    check(await page.evaluate(() => !document.getElementById('lightbox').open && document.activeElement.dataset.index === '2'), `${name}: Escape closes lightbox and restores focus`);

    // Language
    await page.click('.footer [data-lang="de"]');
    check(await page.evaluate(() => document.documentElement.lang === 'de' && localStorage.getItem('lang') === 'de'), `${name}: language switch to DE persists`);
    await page.reload({ waitUntil: 'domcontentloaded' });
    check((await page.textContent('#tab-breakfast')) === 'Frühstück', `${name}: DE restored after reload`);
    await page.evaluate(() => { localStorage.clear(); });

    // Map loads only on request
    check(!(await page.$('.map iframe')), `${name}: Google Maps not loaded before click`);
    await page.click('.map__load');
    check(await page.evaluate(() => document.activeElement.tagName === 'IFRAME' && document.activeElement.src.includes('hl=de')), `${name}: map loads on click in current language`);

    // Reservation → WhatsApp
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { window.open = (u) => { window.__opened = u; }; });
    await page.fill('#f-name', 'Test Gost');
    await page.fill('#f-phone', '+387 61 111 222');
    const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    await page.fill('#f-date', tomorrow);
    await page.dispatchEvent('#f-date', 'change');
    await page.selectOption('#f-time', '19:30');
    await page.selectOption('#f-guests', '4');
    await page.fill('#f-note', 'Sto na čamcu & torta');
    await page.click('#reserve-form [type="submit"]');
    const opened = decodeURIComponent(await page.evaluate(() => window.__opened || ''));
    check(opened.startsWith('https://wa.me/') && opened.includes('Test Gost') && opened.includes('19:30') && opened.includes('Broj osoba: 4') && opened.includes('Sto na čamcu & torta'), `${name}: WhatsApp message is pre-filled`);
    await page.evaluate(() => { window.__opened = ''; });
    await page.fill('#f-name', '');
    await page.click('#reserve-form [type="submit"]');
    check(!(await page.evaluate(() => window.__opened)), `${name}: empty required field blocks submit`);

    if (viewport.width < 1080) {
      await page.click('.burger');
      check(await page.evaluate(() => document.getElementById('drawer').open), `${name}: mobile drawer opens`);
      await page.screenshot({ path: path.join(OUT, `${name}-drawer.png`) });
      await page.click('.drawer__links a[href="#menu"]');
      check(await page.evaluate(() => !document.getElementById('drawer').open), `${name}: drawer closes on link`);
    }

    check(errors.length === 0, `${name}: no JS errors ${errors.join(' | ')}`);
    await page.close();
  }

  // Opening status with late weekend hours: Sunday's 12:00–02:00 must keep Monday 01:30 open.
  const lateHours = "\nSITE.hours = [{ days: ['Mo','Tu','We','Th','Fr'], opens: '08:00', closes: '23:00' }, { days: ['Sa','Su'], opens: '12:00', closes: '02:00' }];";
  for (const [utc, expected] of [['2026-12-21T00:30:00Z', '02:00'], ['2026-12-21T02:00:00Z', '08:00'], ['2026-12-21T21:30:00Z', '23:00']]) {
    const page = await browser.newPage();
    await page.route('**/content.js', async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: (await res.text()) + lateHours });
    });
    await page.clock.setFixedTime(new Date(utc));
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    const text = await page.textContent('[data-slot="status"]');
    check(text.includes(expected), `opening status at ${utc}: "${text}" mentions ${expected}`);
    await page.close();
  }

  await browser.close();
  server.close();
  console.log(failures.length ? `\n${failures.length} check(s) failed` : '\nAll checks passed');
  process.exit(failures.length ? 1 : 0);
})();
