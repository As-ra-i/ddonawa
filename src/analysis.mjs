import { check, text, validSlug, validateWeek } from './api.mjs';
import { existsSync, readFileSync } from 'node:fs';

const at = (name) => new URL('../data/' + name, import.meta.url);
const read = (name) => JSON.parse(readFileSync(at(name)));

export function saved() {
  const plan = read('plan.json');
  const questions = [];
  for (const [place] of plan.places)
    for (const [kind] of plan.kinds) {
      const slug = `${kind}--${place}`;
      if (plan.skip.includes(slug)) continue;
      check(existsSync(at(`weeks/${slug}.json`)), 'missing ' + slug);
      questions.push({ place, kind, ...read(`weeks/${slug}.json`) });
    }
  return { plan, questions, aliases: read('aliases.json') };
}

export function verify({ plan, questions, aliases }) {
  check(
    plan.dates.length === 4 &&
      plan.dates.every((d, i) => !i || Date.parse(d) - Date.parse(plan.dates[i - 1]) === 604800000),
    'interval'
  );
  check(new Set(questions.map((q) => q.slug)).size === questions.length, 'questions');
  for (const q of questions) {
    check(validSlug(q.slug) && q.slug === `${q.kind}--${q.place}` && text(q.q), 'question ' + q.slug);
    check(q.weeks.length === 4, 'weeks ' + q.slug);
    q.weeks.forEach((w, i) => check(validateWeek(w).w === plan.dates[i], 'week ' + q.slug));
  }
  check(
    aliases.every((s) => text(s.label) && s.aliases.every((t) => text(t))),
    'aliases'
  );
}

// 네 주 모두 측정한 AI. 모든 질문에서 같아야 한 화면에서 비교할 수 있다
export function commonModels(questions) {
  const steady = (q) => q.weeks[0].models.filter((m) => q.weeks.every((w) => w.models.includes(m)));
  const models = steady(questions[0]);
  check(models.length === 6, 'models');
  for (const q of questions)
    check([...steady(q)].sort().join() === [...models].sort().join(), 'panel ' + q.slug);
  return models;
}

// 화면에 필요한 것만 번호로 줄인다. 답 한 칸은 [이름 번호들, 도메인 번호들], 셀 수 없으면 0
export function compute(data = saved()) {
  verify(data);
  const { plan, questions, aliases } = data;
  const models = commonModels(questions);
  const domains = [];
  const domainId = new Map();
  const idOf = (list, map, v) => {
    if (!map.has(v)) map.set(v, list.push(v) - 1);
    return map.get(v);
  };
  const packed = questions.map((q) => {
    const names = [];
    const nameId = new Map();
    const cells = q.weeks.map((w) =>
      models.map((m) => {
        const a = w.a.find((x) => x.m === m);
        if (a.s !== 'ok' || !a.e.length) return 0;
        return [
          [...new Set(a.e.map(([n]) => idOf(names, nameId, n)))],
          a.d.map((d) => idOf(domains, domainId, d)),
        ];
      })
    );
    return { p: q.place, k: q.kind, q: q.q, n: names, c: cells };
  });
  const versions = plan.dates.map((_, i) => questions[0].weeks[i].v);
  for (const q of questions)
    check(
      q.weeks.every((w, i) => w.v === versions[i]),
      'version ' + q.slug
    );
  return {
    collected: plan.collected,
    dates: plan.dates,
    versions,
    kinds: plan.kinds,
    places: plan.places,
    models,
    domains,
    aliases: { 'places-cafes--seoul-gangnam': aliases.map((a) => [a.label, ...a.aliases]) },
    questions: packed,
  };
}

// 공개하는 자료. 원자료(data/weeks)는 저장소에 넣지 않는다
export const pack = () => read('pack.json');

export function totals({ questions }) {
  const answers = questions.flatMap((q) => q.weeks.flatMap((w) => w.a));
  return {
    questions: questions.length,
    measurements: answers.length,
    answers: answers.filter((a) => a.s === 'ok').length,
    withNames: answers.filter((a) => a.s === 'ok' && a.e.length).length,
  };
}
