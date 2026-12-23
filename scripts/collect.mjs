// 운영자 전용. data/plan.json 의 질문과 주를 GenRank API 에서 읽어 축약해 data/weeks 에 쌓는다.
// 키는 표준 입력 첫 줄로만 받는다. 받은 칸은 건너뛰고, 한도나 인증 문제에서는 바로 멈춘다.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { endpoint, reduceEdition, check } from '../src/api.mjs';

const token = readFileSync(0, 'utf8').trim();
check(/^grk_[A-Za-z0-9_-]{20,180}$/.test(token), 'format');
const plan = JSON.parse(readFileSync(new URL('../data/plan.json', import.meta.url)));
const dir = new URL('../data/weeks/', import.meta.url);
mkdirSync(dir, { recursive: true });
const RESERVE = 200; // 하루 한도에서 남겨 둘 호출 수
const failed = [];
let calls = 0;

for (const [place] of plan.places)
  for (const [kind] of plan.kinds) {
    const slug = `${kind}--${place}`;
    if (plan.skip.includes(slug)) continue; // GenRank 가 공개하지 않은 조합
    const file = new URL(slug + '.json', dir);
    const saved = existsSync(file) ? JSON.parse(readFileSync(file)) : { slug, q: null, weeks: [] };
    for (const week of plan.dates) {
      if (saved.weeks.some((w) => w.w === week)) continue;
      const started = Date.now();
      let res;
      try {
        res = await fetch(endpoint(slug, week), {
          redirect: 'error',
          signal: AbortSignal.timeout(30000),
          headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
        });
        calls++;
        if ([401, 403, 429].includes(res.status)) {
          console.error('멈춤', res.status, slug, week, '호출', calls);
          process.exit(1);
        }
        check(res.ok, 'http_' + res.status);
        check(!res.headers.get('x-genrank-stale'), 'stale');
        const reply = await res.json();
        const q = saved.q ?? reply.question?.text;
        const row = reduceEdition(reply, { slug, q, week });
        check(!JSON.stringify(row).includes(token), 'unsafe');
        saved.q = q;
        saved.weeks.push(row);
        saved.weeks.sort((a, b) => (a.w < b.w ? -1 : 1));
        const tmp = new URL(slug + '.tmp', dir);
        writeFileSync(tmp, JSON.stringify(saved));
        renameSync(tmp, file);
      } catch (e) {
        failed.push([slug, week, e.message]);
      }
      const left = Number(res?.headers.get('x-quota-remaining') ?? NaN);
      if (left <= RESERVE) {
        console.error('남은 한도', left, '이라 멈춤');
        process.exit(1);
      }
      if (calls % 40 === 0) console.log('호출', calls, '남은 한도', left, '실패', failed.length);
      await wait(Math.max(0, 2200 - (Date.now() - started)));
    }
  }
console.log('끝', calls, '실패', JSON.stringify(failed));
