import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { editions } from '../src/api.mjs';
import { pack, compute } from '../src/analysis.mjs';
import { paced, refresh, restore, windowOf } from '../src/refresh.mjs';

const read = (name) => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
const d = pack(),
  plan = read('plan'),
  aliases = read('aliases'),
  token = ['grk', 'dummy'.repeat(6)].join('_');
const old = d.dates.at(-1),
  week = new Date(Date.parse(old) + 604800000).toISOString().slice(0, 10);
const config = { d, plan, aliases, token, today: week };
const runs = (dates = [...d.dates, week], status = 'completed') =>
  Response.json({
    runs: dates.map((w) => ({
      week_start: w,
      status: w === week ? status : 'completed',
      scope: 'regional',
      language: 'ko',
    })),
  });
const mock = (q, week) =>
  Response.json({
    question: { slug: q.k + '--' + q.p, text: q.q, status: 'active' },
    meta: { language: 'ko' },
    week_start: week,
    methodology_version: '9.9',
    models: d.models.map((name, i) => ({ name, model_id: String(i) })),
    responses: d.models.map((_, i) => ({
      model_id: String(i),
      week_start: week,
      status: 'ok',
      entities: [{ role: 'answer', rank: 1, name: '테스트 가게' }],
      citations: [],
    })),
  });
test('출판한 4주만으로 동일한 칸과 이름, 도메인을 재구성할 수 있다', () => {
  const questions = d.questions.map((q) => ({
    slug: q.k + '--' + q.p,
    place: q.p,
    kind: q.k,
    q: q.q,
    weeks: d.dates.map((_, i) => restore(d, q, i)),
  }));
  assert.deepEqual(compute({ plan, questions, aliases }), d);
});
test('진행 중인 주를 읽지 않으며, 달라진 판이 없으면 /runs 한 번으로 끝난다', async () => {
  let count = 0;
  const r = await refresh({
    ...config,
    request: async (url, args) => {
      count++;
      assert.equal(url.pathname, '/api/v2/runs');
      assert.equal(url.searchParams.get('scope'), 'regional');
      assert.equal(url.searchParams.get('language'), 'ko');
      assert.equal(args.redirect, 'error');
      return runs(undefined, 'running');
    },
  });
  assert.equal(count, 1);
  assert.equal(r.latest, old);
  assert.equal(r.used, 0);
  assert.equal(r.data, undefined);
});
test('완료된 한 주, 125개 새 칸만 요청. 실패 중간부터 이어서 받아 마지막에 교체', async () => {
  const temp = new Map();
  let ok = 0,
    failed = false;
  const read = (slug, w) => temp.get(slug + w),
    write = (slug, w, q, data) => temp.set(slug + w, data);
  const request = async (url) => {
    if (url.pathname.endsWith('/runs')) return runs();
    const key = url.pathname.split('/').at(-2);
    assert.equal(url.searchParams.get('week'), week);
    assert.equal(temp.has(key + week), false);
    if (ok === 3 && !failed) {
      failed = true;
      return new Response('', { status: 429 });
    }
    ok++;
    return mock(
      d.questions.find((q) => q.k + '--' + q.p === key),
      week
    );
  };
  const before = JSON.stringify(d);
  await assert.rejects(refresh({ ...config, request, read, write }), /429/);
  assert.equal(JSON.stringify(d) === before, true);
  const { data, used } = await refresh({ ...config, request, read, write });
  assert.equal(ok, d.questions.length);
  assert.equal(used, ok - 3);
  assert.deepEqual(data.dates, [...d.dates.slice(1), week]);
  assert.equal(data.versions.at(-1), '9.9');
  for (const [i, q] of data.questions.entries()) {
    assert.deepEqual(restore(data, q, 0), restore(d, d.questions[i], 1));
    assert.equal(restore(data, q, 3).a[0].e[0][0], '테스트 가게');
  }
});
test('지역 측정이 아니거나 오래된 결과, 불연속 주는 거절한다', async () => {
  await assert.rejects(
    editions(token, async () =>
      Response.json({
        runs: [{ week_start: week, status: 'completed', scope: 'national', language: 'ko' }],
      })
    ),
    /runs/
  );
  await assert.rejects(refresh({ ...config, request: async () => runs(d.dates.slice(0, 3)) }), /stale/);
  const far = new Date(Date.parse(week) + 604800000).toISOString().slice(0, 10);
  await assert.rejects(
    refresh({ ...config, today: far, request: async () => runs([...d.dates, far]) }),
    /pending/
  );
  assert.throws(() => windowOf('2026-12-21'));
});
test('일요일 기본 간격, 월 잔여량과 429를 지킨다', async () => {
  let n = 0,
    delay = 0;
  const limited = paced(
    async () => {
      n++;
      return new Response('', { headers: { 'x-quota-month-remaining': String(4 - n) } });
    },
    async (ms) => {
      delay += ms;
    },
    () => Date.parse('2026-12-20T00:00:00Z')
  );
  await limited();
  await limited();
  assert.equal(delay, 6200);
  await assert.rejects(limited(), /quota/);
  assert.equal(n, 2);
});
