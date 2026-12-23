import { setTimeout as wait } from 'node:timers/promises';
import { check, editions, measure, sunday, validateWeek, validSlug } from './api.mjs';
import { compute } from './analysis.mjs';

const date = (ms) => new Date(ms).toISOString().slice(0, 10);
export const korea = (now = Date.now()) => date(now + 32400000);
export const windowOf = (end) => {
  check(sunday(end), 'end');
  return [3, 2, 1, 0].map((i) => date(Date.parse(end) - i * 604800000));
};

// 지난 판을 재사용할 때 순위는 발행하지도 비교하지도 않는다.
// 칸 안의 목록 순서만 복원한다. 수집 파일을 공개하거나 다시 생성하지 않는다.
export function restore(d, q, i) {
  const models = d.models;
  return validateWeek({
    w: d.dates[i],
    v: d.versions[i],
    models,
    a: q.c[i].map((c, j) =>
      c
        ? {
            m: models[j],
            s: 'ok',
            e: c[0].map((n, k) => [q.n[n], k + 1]),
            d: c[1].map((x) => d.domains[x]),
          }
        : { m: models[j], s: 'missing', e: [], d: [] }
    ),
  });
}

// 첫 요청은 발행 확인. 한도 헤더를 보수적으로 적용하고 429, 인증 오류, 오래된 응답은 재시도하지 않는다.
export function paced(request = fetch, pause = wait, clock = Date.now) {
  let next = 0,
    left = Infinity,
    calls = 0;
  return async (url, options) => {
    check(left > 2, 'quota');
    if (next > clock()) await pause(next - clock());
    const now = clock(),
      today = korea(now);
    const res = await request(url, options);
    calls++;
    const number = (k) => (/^\d+$/.test(res.headers.get(k) ?? '') ? Number(res.headers.get(k)) : Infinity);
    left = Math.min(number('x-quota-remaining'), number('x-quota-month-remaining'), left - 1);
    const basic = sunday(today) || today > '2027-01-19' || number('x-ratelimit-limit') < 30;
    next = now + (basic ? 6200 : 2200);
    if (calls >= (basic ? 98 : 998)) left = 0;
    return res;
  };
}

export async function refresh({
  d,
  plan,
  aliases,
  token,
  request = paced(),
  today = korea(),
  onlyCheck = false,
  read = () => null,
  write = () => {},
  full = false,
}) {
  check(JSON.stringify(plan.dates) === JSON.stringify(d.dates), 'plan');
  const completed = await editions(token, request);
  const latest = completed.at(-1);
  check(latest <= today && latest >= d.dates.at(-1), 'stale');
  const dates = full ? d.dates : windowOf(latest);
  const fresh = dates.filter((w) => !d.dates.includes(w));
  if (onlyCheck || (!full && !fresh.length)) return { latest, fresh, used: 0 };
  check(
    dates.every((w) => completed.includes(w) || (!full && d.dates.includes(w))),
    'pending'
  );
  const questions = [];
  let used = 0;
  for (const q of d.questions) {
    const slug = q.k + '--' + q.p;
    check(validSlug(slug), 'slug');
    const weeks = [];
    for (const week of dates) {
      const i = d.dates.indexOf(week);
      if (!full && i !== -1) {
        weeks.push(restore(d, q, i));
        continue;
      }
      let row = read(slug, week, q.q);
      if (!row) {
        row = await measure({ slug, week, q: q.q }, token, request);
        write(slug, week, q.q, row);
        used++;
      }
      check(validateWeek(row).w === week, 'date');
      weeks.push(row);
    }
    questions.push({ slug, kind: q.k, place: q.p, q: q.q, weeks });
  }
  const updated = { ...plan, dates, collected: full ? d.collected : today };
  const data = compute({ plan: updated, questions, aliases });
  check(
    d.models.every((m) => data.models.includes(m)),
    'panel'
  );
  check(
    data.questions.every((q) => q.n.length && q.c.at(-1).some(Boolean)),
    'incomplete'
  );
  return { latest, fresh, used, data, plan: updated, questions };
}
