import { test } from 'node:test';
import assert from 'node:assert/strict';
import { endpoint, measure, reduceEdition, sunday, validateWeek } from '../src/api.mjs';
const sample = { slug: 'study-test', q: '한국어 서비스 추천해 줘', week: '2026-12-13' };
const base = () => ({
  question: { slug: sample.slug, text: sample.q, status: 'active' },
  meta: { language: 'ko' },
  week_start: sample.week,
  methodology_version: '7.1',
  models: [
    { model_id: 'one', name: '서비스 가' },
    { model_id: 'two', name: '서비스 나' },
  ],
  responses: [
    {
      model_id: 'one',
      status: 'ok',
      week_start: sample.week,
      response_text: 'remove this entire sentence',
      entities: [
        { name: '상호 A', role: 'answer', rank: 2 },
        { name: '상호 B', role: 'answer', rank: 2 },
        { name: '주변 이름', role: 'mention', rank: 3 },
      ],
      citations: [{ domain: 'Example.COM', url: 'https://example.com/path' }, { domain: 'example.com' }],
    },
  ],
});
const fake = () => ['grk', 'x'.repeat(32)].join('_');
const fixture = (data = base(), headers = {}) => new Response(JSON.stringify(data), { headers });
test('Sunday dates and fixed endpoint prevent an arbitrary network destination', () => {
  assert.ok(sunday('2026-11-29'));
  assert.equal(sunday('2026-11-30'), false);
  assert.equal(sunday('2026-02-29'), false);
  assert.throws(() => endpoint('//example.org', sample.week));
  assert.throws(() => endpoint('a?ignore', '2026-12-08'));
  assert.equal(
    endpoint(sample.slug, sample.week).href,
    'https://www.genrank.com/api/v2/questions/study-test/results?language=ko&week=2026-12-13'
  );
});
test('Responses retain tied positions but omit prose, citation paths and unrelated roles', () => {
  const result = reduceEdition(base(), sample);
  assert.deepEqual(result.a[0], {
    m: '서비스 가',
    s: 'ok',
    e: [
      ['상호 A', 2],
      ['상호 B', 2],
    ],
    d: ['example.com'],
  });
  assert.deepEqual(result.a[1], { m: '서비스 나', s: 'missing', e: [], d: [] });
  assert.doesNotMatch(JSON.stringify(result), /remove this|example\.com\/path|주변 이름/);
});
test('Missing service, empty answer and answer with no names stay distinct', () => {
  const api = base();
  api.responses[0].entities = [];
  api.responses.push({ model_id: 'two', status: 'empty', week_start: sample.week });
  const result = reduceEdition(api, sample);
  assert.deepEqual(
    result.a.map((r) => [r.s, r.e.length]),
    [
      ['ok', 0],
      ['empty', 0],
    ]
  );
  result.a[1].e.push(['상호 A', 1]);
  assert.throws(() => validateWeek(result));
});
test('Wrong week, locale, duplicate model, changed text and invalid names fail closed', () => {
  for (const corrupt of [
    (x) => (x.week_start = '2026-12-06'),
    (x) => (x.responses[0].week_start = '2026-12-06'),
    (x) => (x.meta.language = 'en'),
    (x) => x.models.push(x.models[0]),
    (x) => x.responses.push(x.responses[0]),
    (x) => (x.question.text = '다른 질문'),
    (x) => (x.responses[0].entities[0].name = '<a>'),
    (x) => (x.responses[0].entities[0].rank = 0),
    (x) => (x.responses[0].status = 'unknown'),
  ]) {
    const x = base();
    corrupt(x);
    assert.throws(() => reduceEdition(x, sample));
  }
});
test('Key only in header, no redirect, one request', async () => {
  let calls = 0;
  const r = await measure(sample, fake(), async (u, options) => {
    calls++;
    assert.equal(u.origin, 'https://www.genrank.com');
    assert.ok(!u.href.includes(fake()));
    assert.equal(options.headers.Authorization, 'Bearer ' + fake());
    assert.equal(options.redirect, 'error');
    assert.equal(options.method, 'GET');
    assert.ok(options.signal);
    return fixture();
  });
  assert.equal(calls, 1);
  assert.equal(r.a.length, 2);
});
for (const code of [401, 403, 429, 503])
  test('Stops after one HTTP ' + code + ' reply', async () => {
    let calls = 0;
    await assert.rejects(
      measure(sample, fake(), async () => {
        calls++;
        return new Response('', { status: code });
      }),
      new RegExp('http_' + code)
    );
    assert.equal(calls, 1);
  });
test('No request with an invalid key or target', async () => {
  let calls = 0;
  await assert.rejects(
    measure(sample, '', () => calls++),
    /format/
  );
  await assert.rejects(
    measure({ ...sample, slug: '../' }, fake(), () => calls++),
    /target/
  );
  assert.equal(calls, 0);
});
test('Stale, oversized and credential-echoing replies cannot be read into an edition', async () => {
  await assert.rejects(
    measure(sample, fake(), () => fixture(base(), { 'X-GenRank-Stale': 'true' })),
    /stale/
  );
  await assert.rejects(
    measure(sample, fake(), () => fixture(base(), { 'Content-Length': '3000001' })),
    /size/
  );
  await assert.rejects(
    measure(sample, fake(), () => new Response('x'.repeat(3000001))),
    /size/
  );
  await assert.rejects(
    measure(sample, fake(), () => fixture({ ...base(), message: fake() })),
    /unsafe/
  );
});
