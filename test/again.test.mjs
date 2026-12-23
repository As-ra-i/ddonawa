import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { pack } from '../src/analysis.mjs';

const Again = runInNewContext(readFileSync(new URL('../web/again.js', import.meta.url), 'utf8') + ';Again');
const plain = (x) => JSON.parse(JSON.stringify(x));
const d = pack();
const questions = Again.unpack(d);
const cafe = questions.find((q) => q.slug === 'places-cafes--seoul-gangnam');
const row = (...cells) => ({ m: 'x', cells });

test('나온 횟수를 원자료에서 따로 세어도 같다', () => {
  for (const q of questions) {
    const models = q.weeks[0].models.filter((m) => q.weeks.every((w) => w.models.includes(m)));
    assert.equal(models.length, 6);
    for (const g of plain(Again.groups(q))) {
      let hits = 0,
        asked = 0;
      for (const w of q.weeks)
        for (const a of w.a) {
          if (!models.includes(a.m) || a.s !== 'ok' || !a.e.length) continue;
          asked++;
          if (a.e.some(([n]) => g.names.includes(n))) hits++;
        }
      const c = Again.count(Again.board(q, g.names));
      assert.equal(c.hits, hits);
      assert.equal(c.asked, asked);
      assert.ok(hits > 0 && c.again <= c.chances && c.chances <= hits);
    }
  }
});
test('바로 다음 주에 나온 것만 또 나온 것으로 센다', () => {
  assert.deepEqual(plain(Again.count([row('hit', 'miss', 'hit', 'hit')])), {
    asked: 4,
    hits: 3,
    chances: 2,
    again: 1,
    everyWeek: 0,
    models: 1,
  });
  assert.equal(Again.count([row('hit', 'hit', 'hit', 'hit')]).again, 3);
});
test('셀 수 없는 주는 전체 횟수와 이어짐에서 뺀다', () => {
  const c = Again.count([row('hit', 'none', 'hit', 'miss')]);
  assert.deepEqual([c.asked, c.chances, c.again], [3, 1, 0]);
});
test('한 답에 표기가 둘이어도 한 번만 센다', () => {
  const q = {
    weeks: [1, 2, 3, 4].map(() => ({
      models: ['x'],
      a: [
        {
          m: 'x',
          s: 'ok',
          e: [
            ['크몽', 1],
            ['크몽 엔터프라이즈', 2],
          ],
          d: ['a.com', 'a.com'],
        },
      ],
    })),
  };
  assert.equal(Again.count(Again.board(q, ['크몽', '크몽 엔터프라이즈'])).hits, 4);
  assert.deepEqual(plain(Again.sources(q, ['크몽'])), { answers: 4, list: [['a.com', 4]] });
});
test('영문 병기는 같은 이름, 지점은 다른 이름으로 본다', () => {
  assert.equal(Again.key('어퍼앤언더(UPPER AND UNDER)'), Again.key('어퍼앤언더'));
  assert.equal(Again.key('Daelim Changgo (대림창고)'), Again.key('대림창고'));
  assert.equal(Again.key('센느 (Scène)'), Again.key('센느'));
  assert.equal(Again.key('탭핏(TAB:FIT) 청담'), Again.key('탭핏 청담'));
  assert.notEqual(Again.key('올리브영(강남점)'), Again.key('올리브영'));
  assert.notEqual(Again.key('Cafe A (성수점)'), Again.key('Cafe B (성수점)'));
  assert.notEqual(Again.key('준오헤어 마포공덕점'), Again.key('준오헤어'));
  const q = {
    weeks: [1, 2, 3, 4].map(() => ({
      models: ['x'],
      a: [
        {
          m: 'x',
          s: 'ok',
          e: [
            ['크몽', 1],
            ['크몽 엔터프라이즈', 2],
          ],
          d: [],
        },
      ],
    })),
  };
  const r = Again.find(q, '크몽');
  assert.equal(r.exact.label, '크몽');
  assert.ok(r.similar.some((g) => g.label === '크몽 엔터프라이즈'));
});
test('빈 입력과 없는 이름은 아무 이름에도 붙지 않는다', () => {
  for (const s of ['', '  ', '!!', '없는가게이름123']) {
    const r = Again.find(cafe, s);
    assert.equal(r.exact, null);
    assert.equal(r.similar.length, 0);
  }
});
test('확인된 별칭은 후보로만 보여 준다', () => {
  const aliases = d.aliases[cafe.slug];
  const labels = plain(Again.groups(cafe)).map((g) => g.key);
  const set = aliases.find((s) => new Set(s.map(Again.key).filter((k) => labels.includes(k))).size > 1);
  assert.ok(set, '표본에 표기가 둘 이상인 별칭이 있어야 한다');
  const [a, b] = [...new Set(set.map(Again.key).filter((k) => labels.includes(k)))];
  const r = Again.find(cafe, a, aliases);
  assert.equal(r.exact.key, a);
  assert.ok(r.similar.some((g) => g.key === b));
});
