// 선택적 UI 검사. 임시 브라우저만 열고 로컬 경로 밖 요청과 시스템 클립보드 사용을 차단한다.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { preview } from '../src/server.mjs';
import { build } from '../src/bundle.mjs';
import { PUBLIC } from '../src/pages.mjs';
import { pack } from '../src/analysis.mjs';
const require = createRequire(import.meta.url);
const { chromium, webkit } = require('playwright');
const { source } = require('axe-core');
const d = pack();
const out = fileURLToPath(new URL('../.site-cache/check/', import.meta.url));
mkdirSync(out, { recursive: true });
const server = preview(build(), { useDist: true });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/';
const engine = process.argv.includes('--webkit') ? webkit : chromium;
const browser = await engine.launch(process.argv.includes('--chrome') ? { channel: 'chrome' } : {});
const errors = [],
  access = [],
  outbound = [];
let checks = 0;
const urlHere = (s) => s.replace(PUBLIC, base);
const dims = (width, height = 844) => ({ width, height });
const capture = async (tab, name) => {
  await tab.screenshot({ path: join(out, name + '.png') });
};
async function audit(tab, state) {
  const report = await tab.evaluate(
    async ({ source }) => {
      if (!window.axe) window.eval(source);
      const results = await axe.run(document, {
        runOnly: {
          type: 'tag',
          values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
        },
      });
      return {
        issues: results.violations.map((v) => [
          v.id,
          v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary?.slice(-135)]),
        ]),
        overflow: document.documentElement.scrollWidth > innerWidth,
        small: [...document.querySelectorAll('button,input,select')]
          .filter((b) => b.offsetHeight > 0 && b.offsetHeight < 44)
          .map((b) => [b.id, b.className, b.offsetHeight])
          .slice(0, 4),
      };
    },
    { source }
  );
  checks++;
  if (report.issues.length || report.overflow || report.small.length) access.push({ state, ...report });
}
async function tab(opts = {}) {
  const p = await browser.newPage({
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    viewport: dims(390),
    ...opts,
  });
  p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 90)));
  await p.route('**/*', async (r) => {
    const url = r.request().url();
    if (url.startsWith(base) || url.startsWith('blob:') || url.startsWith('data:')) return r.continue();
    outbound.push(new URL(url).hostname);
    return r.abort();
  });
  await p.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: (t) => {
          window.copiedText = t;
          return Promise.resolve();
        },
      },
      configurable: true,
    });
    Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true });
  });
  return p;
}
async function download(p, selector, name) {
  const [file] = await Promise.all([p.waitForEvent('download'), p.locator(selector).click()]);
  await file.saveAs(join(out, name));
}
async function settled(p) {
  await p.waitForFunction(() => !document.querySelector('#refresh').disabled);
}
async function run() {
  const page = await tab();
  await page.goto(base);
  await settled(page);
  const real = d.dates.at(-1) === '2026-12-20';
  if (real) {
    assert.match(await page.locator('#deltaTitle').innerText(), /4개.*1개/);
    assert.match(await page.locator('#headline').innerText(), /24개 중 15개/);
    assert.equal(await page.locator('#deltaRows [data-kind=in] dd').innerText(), 'ChatGPT');
    assert.equal(await page.locator('#deltaRows [data-kind=out] dd').innerText(), 'Claude');
  }
  const widths = [320, 360, 390, 430, 768, 860, 1024, 1366, 1440];
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    for (const w of widths) {
      await page.setViewportSize(dims(w, w > 900 ? 910 : 844));
      const box = await page.locator('#deltaAction a').boundingBox();
      assert.ok(box.y + box.height <= 844, 'first action ' + w);
      await audit(page, colorScheme + '-' + w);
      if (w === 390 || w === 1366) await capture(page, 'start-' + w + '-' + colorScheme);
    }
  }
  await page.setViewportSize(dims(390));
  await page.emulateMedia({ colorScheme: 'light' });
  if (real) {
    await page.locator('#variantChips button').first().click();
    assert.match(await page.locator('#headline').innerText(), /24개 중 16개/);
    await page.locator('#copy').click();
    const quote = await page.evaluate(() => window.copiedText);
    const to = quote.split('\n').at(-1).split(' ').at(-1);
    assert.ok(to.includes('add='));
    const other = await tab();
    await other.goto(urlHere(to));
    assert.match(await other.locator('#headline').innerText(), /24개 중 16개/);
    await other.close();
    await page.locator('#variantChips button').first().click();
  }
  await page.locator('a[href="#facts"]').click();
  assert.ok(await page.locator('#facts').evaluate((n) => n.open));
  await page.locator('#pin').click();
  await page.reload();
  await settled(page);
  assert.equal(await page.locator('#watchlist button').count(), 1);
  assert.equal(await page.locator('#pin').getAttribute('aria-pressed'), 'true');
  await page.locator('#deltaAction a').click();
  await page.locator('#changeDate').fill(real ? '2026-12-09' : d.dates[2]);
  await page.locator('#record').click();
  const record = page.locator('#history article').first();
  if (real) {
    assert.equal(await record.locator('select').count(), 4);
    assert.match(await record.innerText(), /11\/29 주/);
    assert.match(await record.innerText(), /12\/13 주/);
  }
  assert.ok((await record.locator('select').count()) >= 2);
  await record.locator('.audit > button').first().click();
  assert.ok((await page.evaluate(() => window.copiedText)).includes('영업시간'));
  for (const i of [0, 1]) await record.locator('select').nth(i).selectOption('맞아요');
  await page.reload();
  await settled(page);
  assert.equal(await record.locator('select').nth(1).inputValue(), '맞아요');
  await record.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector('#history article').scrollIntoView({ block: 'start' }));
  await capture(page, 'owner');
  await audit(page, 'owner');
  const send = record.locator('.audit > button').last();
  await send.click();
  const message = await page.evaluate(() => window.copiedText);
  const shift = message.split('\n').find((x) => x.startsWith(PUBLIC));
  assert.ok(shift && shift.includes('check=') && !shift.includes('2026-12-09'));
  if (real) assert.equal(/ChatGPT|Gemini/.test(message), false);
  const worker = await tab({ hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await worker.goto(urlHere(shift));
  await settled(worker);
  const work = worker.locator('#handoff');
  assert.equal(await work.locator('select').count(), (await record.locator('select').count()) - 2);
  assert.equal(await worker.locator('#history article').count(), 0);
  assert.equal(await worker.evaluate(() => localStorage.length), 0);
  await audit(worker, 'worker');
  await capture(worker, 'handoff');
  await work.locator('select').first().selectOption('달라요');
  await work.locator('.audit > button').last().click();
  const response = await worker.evaluate(() => window.copiedText);
  assert.ok(response.includes('달라요'));
  assert.equal(await record.locator('select').nth(2).inputValue(), '미확인');
  await worker.goto(urlHere(shift.replace(d.dates[3], d.dates[2])));
  assert.match(await work.innerText(), /자료와 주가 달라요/);
  for (const bad of [
    shift.replace('item=0', 'item='),
    shift.replace(/check=[0-5]+/, 'check=33'),
    shift.replace(/name=[^&]+/, 'name='),
  ]) {
    await worker.goto(urlHere(bad));
    await worker.waitForFunction(() => document.querySelector('#handoff').hidden);
    assert.equal(await worker.locator('#handoff:visible').count(), 0);
  }
  await worker.close();
  await download(page, '#calendar', 'check.ics');
  const calendar = readFileSync(join(out, 'check.ics'), 'utf8').replaceAll('\r\n ', '');
  assert.ok(calendar.includes('BEGIN:VEVENT') && calendar.includes(PUBLIC) && !calendar.includes('달라요'));
  await download(page, '#save', 'result.png');
  const img = readFileSync(join(out, 'result.png'));
  assert.equal(img.readUInt32BE(16), 1080);
  assert.equal(img.readUInt32BE(20), 1350);
  await page.locator('#copy').click();
  const result = await page.evaluate(() => window.copiedText);
  assert.ok(!result.includes('영업시간') && !result.includes('2026-12-09'));
  const address = result.split('\n').at(-1).split(' ').at(-1);
  assert.ok(address.startsWith(PUBLIC + 'b/'));
  await page.goto(urlHere(address));
  await audit(page, 'static-brand');
  await page.locator('main .btn').click();
  await settled(page);
  assert.equal(await page.locator('#pin').getAttribute('aria-pressed'), 'true');
  await page.locator('#qLink').click();
  await audit(page, 'static-question');
  await page.locator('.crumbs a').nth(1).click();
  await audit(page, 'category');
  await page.goto(base);
  await settled(page);
  await page.locator('#name').fill('<img src=x onerror="1">');
  assert.equal(await page.locator('#headline img').count(), 0);
  assert.equal(await page.locator('#actions').isVisible(), false);
  await audit(page, 'empty');
  await page.locator('#place').selectOption('seoul-mapo');
  assert.ok(await page.locator('[data-kind=services-beauty-nails]').isDisabled());
  await page.locator('#kinds button').last().click();
  const spot = await page.locator('#kinds button').last().boundingBox();
  assert.ok(spot.x >= 0 && spot.x + spot.width <= 390);
  const total = await page.evaluate(() => {
    let n = 0;
    for (const q of Q) {
      go(q.place, q.kind);
      const c = current();
      if (
        !c.used.length ||
        S.q !== q ||
        document.querySelectorAll('#board td .mark').length !== 24 ||
        !document.querySelector('#sourceLink').href.endsWith(q.slug) ||
        document.documentElement.scrollWidth > innerWidth
      )
        throw Error('render ' + q.slug);
      const actual = document.querySelectorAll('#board td .mark.hit,#board td .mark.again').length;
      if (
        actual !== c.n.hits ||
        c.n.asked !== 24 - document.querySelectorAll('#board td .mark.none').length
      )
        throw Error(q.slug);
      n++;
    }
    return n;
  });
  assert.equal(total, d.questions.length);
  const failures = await tab();
  await failures.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('off', 'SecurityError');
      },
    })
  );
  await failures.route('**/edition.json', (r) => r.fulfill({ status: 503, body: 'unavailable' }));
  await failures.goto(base);
  await settled(failures);
  assert.match(await failures.locator('#freshness').innerText(), /보여 드려요/);
  await failures.locator('#pin').click();
  assert.match(await failures.locator('#pinNote').innerText(), /저장하지 못/);
  await audit(failures, 'failed');
  await failures.unroute('**/edition.json');
  await failures.route('**/edition.json', async (r) => {
    await new Promise((resolve) => setTimeout(resolve, 2200));
    return r.continue();
  });
  await failures.locator('#refresh').click();
  await failures.waitForFunction(() => document.querySelector('#freshness').innerText.includes('늦어지고'));
  assert.ok(await failures.locator('#refresh').isDisabled());
  await audit(failures, 'slow');
  await settled(failures);
  assert.match(await failures.locator('#freshness').innerText(), /최근 배포본/);
  await failures.unroute('**/edition.json');
  const nextWeek = new Date(Date.parse(d.dates.at(-1)) + 604800000).toISOString().slice(0, 10);
  await failures.route('**/edition.json', (r) =>
    r.fulfill({
      json: { status: 'ready', week: nextWeek, collected: nextWeek, questions: d.questions.length },
    })
  );
  await failures.locator('#refresh').click();
  await settled(failures);
  assert.match(await failures.locator('#refresh').innerText(), /새 기록/);
  await failures.close();
  const plain = await tab({ javaScriptEnabled: false });
  await plain.goto(base);
  assert.ok((await plain.locator('#storeName').innerText()).length);
  assert.ok((await plain.locator('#sourceLink').getAttribute('href')).includes('/ko-kr/q/'));
  assert.equal(await plain.locator('#board td .mark').count(), 24);
  await plain.close();
  await page.close();
  const offline = await browser.newPage({ viewport: dims(390) });
  offline.on('pageerror', (e) => errors.push(e.message.slice(0, 90)));
  await offline.route('**/*', (r) => {
    if (r.request().url().startsWith('file:')) return r.continue();
    outbound.push('offline-network');
    return r.abort();
  });
  await offline.goto(new URL('../index.html', import.meta.url).href);
  assert.match(await offline.locator('#freshness').innerText(), /파일로/);
  assert.equal(await offline.locator('#board td .mark').count(), 24);
  const hrefs = await offline
    .locator('#facts a,#indexLinks a')
    .evaluateAll((list) => list.map((a) => a.href));
  assert.ok(
    hrefs.length >= d.questions.length &&
      hrefs.every((h) => h.startsWith(PUBLIC) || h.startsWith('https://www.genrank.com/'))
  );
  await offline.close();
  console.log(
    JSON.stringify({ widths, checks, questions: total, errors, outbound, access: access.slice(0, 5) })
  );
  assert.equal(errors.length + outbound.length + access.length, 0);
}
try {
  await run();
} finally {
  await browser.close();
  server.close();
}
