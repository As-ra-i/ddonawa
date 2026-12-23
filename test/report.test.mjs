import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { saved, verify, compute, pack, totals } from '../src/analysis.mjs';
import { againTotals, build, facts, insert, serialize } from '../src/bundle.mjs';

const url = (p) => new URL('../' + p, import.meta.url);
const Again = runInNewContext(readFileSync(url('web/again.js'), 'utf8') + ';Again');
const d = pack();
// 원자료는 공개 저장소에 없으므로 있을 때만 대조한다
// 증분 갱신을 마친 뒤에도 예전 4주 대조용 파일은 보관할 수 있다.
// 일부 주만 다르거나 파일이 손상되었을 때는 건너뛰지 않고 아래 대조에서 실패한다.
const backup = existsSync(url('data/weeks')) && saved();
const previous =
  backup &&
  backup.questions.every(
    (q) => q.weeks.length === 4 && q.weeks.every((w, i) => w.w === backup.questions[0].weeks[i].w)
  ) &&
  backup.questions[0].weeks.at(-1).w < d.dates.at(-1);
const raw = previous ? null : backup;

test('공개 자료는 계획한 지역과 업종을 빠짐없이 담는다', () => {
  const plan = JSON.parse(readFileSync(url('data/plan.json')));
  assert.equal(d.questions.length, plan.places.length * plan.kinds.length - plan.skip.length);
  assert.deepEqual(d.dates, plan.dates);
  assert.equal(d.models.length, 6);
  for (const q of d.questions) {
    assert.ok(q.c.length === 4 && q.c.every((w) => w.length === 6), q.q);
    assert.ok(
      q.c.flat().every((c) => c === 0 || (c[0].length && c[0].every((n) => q.n[n]))),
      q.q
    );
  }
});
test('줄인 자료를 펴면 원자료의 이름과 출처가 그대로다', { skip: !raw }, () => {
  assert.deepEqual(compute(raw), d);
  const open = JSON.parse(JSON.stringify(Again.unpack(d)));
  raw.questions.forEach((q, i) => {
    assert.equal(open[i].slug, q.slug);
    q.weeks.forEach((w, j) => {
      for (const a of open[i].weeks[j].a) {
        const o = w.a.find((x) => x.m === a.m);
        const known = o.s === 'ok' && o.e.length > 0;
        assert.equal(a.s === 'ok', known);
        if (!known) continue;
        assert.deepEqual(
          a.e.map(([n]) => n),
          [...new Set(o.e.map(([n]) => n))]
        );
        assert.deepEqual(a.d, o.d);
      }
    });
  });
});
test('첫 화면의 비율을 원자료에서 따로 세어도 같다', { skip: !raw }, () => {
  let chances = 0,
    again = 0;
  for (const q of raw.questions)
    for (const m of d.models) {
      const sets = q.weeks.map((w) => {
        const a = w.a.find((x) => x.m === m);
        return a.s === 'ok' && a.e.length ? new Set(a.e.map(([n]) => Again.key(n))) : null;
      });
      for (let i = 0; i < 3; i++)
        if (sets[i] && sets[i + 1])
          for (const k of sets[i]) {
            chances++;
            if (sets[i + 1].has(k)) again++;
          }
    }
  assert.deepEqual(againTotals(d), { chances, again });
});
test('빠진 주, 겹친 AI, 원문이 섞인 자료는 거절한다', { skip: !raw }, () => {
  const copy = () => structuredClone(raw);
  const a = copy();
  a.questions[0].weeks[1] = a.questions[0].weeks[0];
  assert.throws(() => verify(a));
  const b = copy();
  b.questions[0].weeks[0].models[0] = b.questions[0].weeks[0].models[1];
  assert.throws(() => verify(b));
  const c = copy();
  c.questions[0].weeks[0].a[0].response_text = 'must never reach the page';
  assert.throws(() => verify(c));
  const e = copy();
  e.aliases[0].aliases.push('<script>');
  assert.throws(() => verify(e));
  assert.ok(totals(raw).withNames <= totals(raw).answers);
});
test('첫 화면은 한 파일이며 같은 사이트의 판 정보만 확인하고 다시 만들어도 같다', () => {
  const b = build();
  assert.equal(b.html, build().html);
  assert.match(b.csp, /connect-src 'self'/);
  assert.match(b.csp, /script-src 'sha256-/);
  assert.doesNotMatch(
    b.html,
    /XMLHttpRequest|<script\s+src|response_text|Authorization:\s*Bearer|sessionStorage|\{\{/
  );
  assert.equal(b.html.match(/fetch\s*\(/g).length, 1);
  assert.ok(
    b.html.includes("new URL('edition.json', webRoot)") ||
      b.html.includes("new URL('edition.json',webRoot)")
  );
  assert.match(b.html, /출처: <a[^>]*>GenRank.com/);
  assert.ok(b.html.includes(facts(d).COLLECTED + ' 수집'));
  assert.ok(!serialize({ name: '</script>' }).includes('<'));
  assert.equal(readFileSync(url('index.html'), 'utf8'), b.html);
});
test('바깥 스타일시트는 묶지 않는다', () => {
  assert.throws(
    () => insert({ template: '<head></head>', css: '@import "https://example.com";', scripts: {} }),
    /stylesheet/
  );
});
