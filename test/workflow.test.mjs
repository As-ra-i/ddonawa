import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { pack } from '../src/analysis.mjs';

const read = (n) => readFileSync(new URL('../web/' + n + '.js', import.meta.url), 'utf8');
const mem = new Map();
const { A, W, B } = runInNewContext(
  ['again', 'week', 'book'].map(read).join('\n') + ';({A:Again,W:Week,B:Book})',
  {
    TextEncoder,
    localStorage: { getItem: (k) => mem.get(k), setItem: (k, v) => mem.set(k, v) },
  }
);
const d = pack(),
  Q = A.unpack(d),
  flat = (x) => JSON.parse(JSON.stringify(x)),
  q = Q[0];
const g = A.top(q, 1)[0],
  rows = A.board(q, g.names),
  row = (m, ...cells) => ({ m, cells });
const skip = d.dates.at(-1) !== '2026-12-20';
test('같은 언급 수에 숨은 이동도 찾는다. 한쪽이 비면 비교에서 제외', () => {
  const ref = W.diff(
    [
      row('A', 'miss', 'hit'),
      row('B', 'hit', 'miss'),
      row('C', 'hit', 'none'),
      row('D', 'none', 'hit'),
      row('E', 'miss', 'miss'),
    ],
    0,
    1
  );
  assert.deepEqual(flat(ref), {
    added: ['A'],
    lost: ['B'],
    kept: [],
    absent: ['E'],
    unknown: ['C', 'D'],
    before: 1,
    after: 1,
    compared: 3,
  });
  assert.ok(W.summary(ref).includes('바뀌'));
  assert.match(W.summary(W.diff([row('A', 'none', 'hit')], 0, 1)), /없어요/);
});
test('공개 묶음의 마지막 두 주를 독립적으로 집계한다. 중복 표기는 한 번만', () => {
  let complete = 0,
    same = 0,
    changed = 0;
  for (const item of d.questions) {
    if (item.c.slice(-2).some((w) => w.includes(0))) continue;
    complete++;
    const [a, b] = item.c.slice(-2).map((w) => {
      const ids = new Map();
      w.forEach(([names], j) =>
        names.forEach((i) => ids.set(A.key(item.n[i]), (ids.get(A.key(item.n[i])) || 0) | (1 << j)))
      );
      return ids;
    });
    const hits = (x) => [...x.toString(2)].filter((i) => i === '1').length;
    for (const [k, x] of a)
      if (b.has(k) && hits(x) === hits(b.get(k))) {
        same++;
        if (x !== b.get(k)) changed++;
      }
  }
  assert.deepEqual(flat(W.hiddenChanges(Q)), { complete, same, changed });
  if (!skip) assert.deepEqual([complete, same, changed], [105, 1165, 252]);
});
test('강남 카페 사례. 지난 두 주 4개씩이지만 서비스 교체', { skip }, () => {
  const x = W.diff(rows);
  assert.deepEqual(flat(x.added), ['GPT-6 Luna']);
  assert.deepEqual(flat(x.lost), ['Claude Haiku 5.5']);
  assert.deepEqual([x.before, x.after], [4, 4]);
  assert.equal(W.queue(rows)[0].m, x.added[0]);
  assert.equal(W.queue(rows).length, 4);
  for (const { m, fresh } of W.clues(q, rows, g.names)) {
    assert.ok(x.lost.includes(m));
    for (const label of fresh) {
      const status = A.board(q, [label]).find((x) => x.m === m).cells;
      assert.deepEqual(flat(status.slice(2)), ['miss', 'hit']);
    }
  }
});
test('비슷한 글자는 사람이 확인해야만 합쳐진다. 지점 숫자와 다른 이름은 별도', { skip }, () => {
  const v = W.variants(q, g.label);
  assert.equal(v.close[0].label, '이퍼앤언더');
  assert.equal(v.exact.hits, 15);
  assert.equal(A.count(A.board(q, [...v.exact.names, ...v.close[0].names])).hits, 16);
  assert.equal(W.near('가게1호', '가게2호'), false);
  assert.equal(W.near('종로', '종루'), false);
  assert.equal(W.near('강남커피', '판교커피'), false);
});
test('정보를 바꾼 주를 빼고, 다음 판에도 직전 주를 보존한다', () => {
  const date = '2026-12-09',
    dates = ['2026-11-22', '2026-11-29', '2026-12-06', '2026-12-13'];
  const original = W.update({ date }, { dates, versions: ['1', '2', '3', '4'] }, [
    row('A', 'miss', 'hit', 'miss', 'hit'),
  ]);
  const rolled = W.update(
    original,
    { dates: ['2026-12-13', '2026-12-20', '2026-12-27', '2027-01-03'], versions: ['4', '5', '6', '7'] },
    [row('A', 'hit', 'miss', 'miss', 'miss')]
  );
  assert.deepEqual(flat(W.bounds(date)), { before: '2026-11-29', after: '2026-12-13' });
  assert.deepEqual(flat(W.compare(rolled).kept), ['A']);
  assert.equal(W.compare(W.update({ date: '2030-01-01' }, d, rows)), null);
  assert.equal(W.valid('2026-02-29'), false);
  assert.deepEqual(flat(W.bounds('2027-01-03')), { before: '2026-12-27', after: '2027-01-10' });
});
test('저장값과 잘못된 저장값. 다른 기기로 자동 전송하지 않고 주마다 상태를 따로 둔다', () => {
  const pin = B.choice(q, [g]);
  const n = W.update({ ...pin, kind: '영업시간', date: d.dates[2], checks: [] }, d, rows);
  B.marked(n, d.dates[2], d.models[0], '맞아요');
  B.marked(n, d.dates[3], d.models[0], '달라요');
  B.save(
    (b) => {
      b.pins.push(pin);
      b.notes.push(n);
    },
    Q,
    d
  );
  const saved = B.read(Q, d).book;
  assert.equal(B.checks(saved.notes[0], d.dates[2]).get(d.models[0]), '맞아요');
  assert.equal(B.checks(saved.notes[0], d.dates[3]).get(d.models[0]), '달라요');
  assert.throws(() => B.marked(n, d.dates[2], d.models[0], '자동 승인'));
  assert.throws(() => B.parse('{"pins":[{}],"notes":[]}', Q));
  mem.set(B.storageKey, 'broken');
  assert.ok(B.read(Q, d).error);
  assert.equal(mem.get(B.storageKey), 'broken');
});
test('한국 날짜와 연말 일요일. 캘린더는 알림 없는 하루 일정이며 한글이 잘리지 않는다', () => {
  assert.equal(W.today(Date.parse('2026-12-31T15:00:01Z')), '2027-01-01');
  assert.equal(W.nextVisit('2026-12-20', '2026-12-24'), '2026-12-28');
  const d = W.event({
    date: '2026-12-28',
    slug: 'q',
    name: '한글가게이름'.repeat(10) + '\nATTENDEE:',
    url: 'https://example.org/?q=가게',
  });
  const lines = d.split('\r\n');
  assert.ok(lines.every((x) => Buffer.byteLength(x) <= 75));
  assert.ok(!lines.some((x) => x.startsWith('ATTENDEE:')));
  assert.ok(d.includes('DTEND;VALUE=DATE:20261229'));
  assert.ok(!d.includes('VALARM'));
  assert.ok(d.replaceAll('\r\n ', '').includes('한글가게이름'.repeat(10)));
});
test('모든 질문에 대해 분류 합과 비교 서비스 수, 확인 대상을 대조', () => {
  for (const q of Q)
    for (const g of A.groups(q)) {
      const rows = A.board(q, g.names),
        r = W.diff(rows);
      assert.equal(r.added.length + r.kept.length, r.after);
      assert.equal(r.lost.length + r.kept.length, r.before);
      assert.equal(
        new Set([...r.added, ...r.kept, ...r.lost, ...r.absent, ...r.unknown]).size,
        rows.length
      );
      assert.equal(W.queue(rows).length, rows.filter((r) => r.cells[3] === 'hit').length);
    }
});
