// GenRank 요청은 이 모듈에서만 한다. 브라우저는 발행된 축약본만 받는다.
export function check(ok, code = 'invalid') {
  if (!ok) throw new Error(code);
}
export const fields = (obj, keys) =>
  obj != null &&
  typeof obj === 'object' &&
  !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length &&
  keys.every((k) => Object.hasOwn(obj, k));
export function sunday(d) {
  const t = new Date(d + 'T00:00:00Z');
  return (
    typeof d === 'string' &&
    /^20\d\d-\d\d-\d\d$/.test(d) &&
    t.getUTCDay() === 0 &&
    t.toISOString().slice(0, 10) === d
  );
}
export const text = (s, len = 180) =>
  typeof s === 'string' &&
  s.trim().length > 0 &&
  s.length <= len &&
  !/[\p{Cc}\p{Cf}<>]|@|https?:|grk_|bearer |01[016789][. -]?\d{3,4}[. -]?\d{4}/iu.test(s);
export const domain = (s) =>
  typeof s === 'string' &&
  s.length <= 253 &&
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,30}$/.test(s);
export const validSlug = (s) => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,123}$/.test(s);
export function endpoint(slug, week) {
  check(validSlug(slug) && sunday(week), 'target');
  const u = new URL('https://www.genrank.com/api/v2/questions/' + slug + '/results');
  u.searchParams.set('language', 'ko');
  u.searchParams.set('week', week);
  return u;
}
export function validateWeek(row) {
  check(
    fields(row, ['w', 'v', 'models', 'a']) &&
      sunday(row.w) &&
      /^\d{1,3}\.\d{1,3}(?:\.\d+)?$/.test(row.v) &&
      typeof row.v === 'string',
    'edition'
  );
  const { models, a } = row;
  check(
    Array.isArray(models) &&
      models.length > 0 &&
      models.length <= 20 &&
      new Set(models).size === models.length &&
      models.every((m) => text(m, 90) && !/[<>"&']/.test(m)) &&
      Array.isArray(a) &&
      a.length === models.length,
    'panel'
  );
  for (const [i, r] of a.entries()) {
    check(
      fields(r, ['m', 's', 'e', 'd']) &&
        r.m === models[i] &&
        ['ok', 'empty', 'failed', 'missing'].includes(r.s),
      'slot'
    );
    check(
      Array.isArray(r.e) &&
        r.e.length <= 500 &&
        Array.isArray(r.d) &&
        r.d.length <= 500 &&
        (r.s === 'ok' || (!r.e.length && !r.d.length)),
      'content'
    );
    check(r.d.every(domain) && new Set(r.d).size === r.d.length, 'domains');
    let previous = 0;
    // Two names may have the same reported position. Renumbering would change the evidence.
    for (const h of r.e) {
      check(
        Array.isArray(h) &&
          h.length === 2 &&
          text(h[0]) &&
          Number.isSafeInteger(h[1]) &&
          h[1] > 0 &&
          h[1] >= previous &&
          h[1] <= 9999,
        'position'
      );
      previous = h[1];
    }
  }
  return row;
}
export function reduceEdition(reply, { slug, q, week }) {
  endpoint(slug, week);
  const { question, models, responses, meta, week_start: w, methodology_version: v } = reply;
  check(
    question?.slug === slug && question.text === q && text(q) && question.status === 'active',
    'question'
  );
  check(
    meta?.language === 'ko' &&
      w === week &&
      (!meta.week_start || meta.week_start === w) &&
      (!meta.methodology_version || meta.methodology_version === v),
    'scope'
  );
  check(!meta.region_id || meta.region_id === question.region_id, 'region');
  check(Array.isArray(models) && models.length && models.length <= 20 && Array.isArray(responses), 'panel');
  const ordered = new Map();
  for (const m of models) {
    check(typeof m.model_id === 'string' && m.model_id && !ordered.has(m.model_id), 'model');
    ordered.set(m.model_id, m.name);
  }
  const byModel = new Map();
  for (const r of responses) {
    check(
      ordered.has(r.model_id) &&
        !byModel.has(r.model_id) &&
        r.week_start === w &&
        ['ok', 'empty', 'failed'].includes(r.status),
      'response'
    );
    const made = { m: ordered.get(r.model_id), s: r.status, e: [], d: [] };
    if (r.status === 'ok') {
      check(Array.isArray(r.entities) && Array.isArray(r.citations), 'lists');
      made.e = r.entities
        .filter((x) => x.role === 'answer')
        .map((x) => [x.name, x.rank])
        .sort((a, b) => a[1] - b[1]);
      const ds = r.citations
        .map((c) =>
          String(c.domain ?? '')
            .trim()
            .toLowerCase()
        )
        .filter(domain);
      made.d = [...new Set(ds)].sort();
    }
    byModel.set(r.model_id, made);
  }
  return validateWeek({
    w,
    v,
    models: [...ordered.values()],
    a: [...ordered].map(([id, m]) => byModel.get(id) ?? { m, s: 'missing', e: [], d: [] }),
  });
}
async function get(url, token, request) {
  check(typeof token === 'string' && /^grk_[A-Za-z0-9_-]{20,180}$/.test(token), 'format');
  const res = await request(url, {
    method: 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(24000),
    headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
  });
  check(res.ok, 'http_' + res.status);
  check(!res.headers.get('x-genrank-stale'), 'stale');
  const cap = 3000000;
  check(Number(res.headers.get('content-length') ?? 0) <= cap, 'size');
  const chunks = [];
  let n = 0;
  for await (const bytes of res.body) {
    n += bytes.length;
    check(n <= cap, 'size');
    chunks.push(bytes);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  check(!raw.includes(token), 'unsafe');
  return JSON.parse(raw);
}
export async function editions(token, request = fetch) {
  const url = new URL('https://www.genrank.com/api/v2/runs?language=ko&scope=regional&weeks=8');
  const body = await get(url, token, request);
  check(Array.isArray(body.runs), 'runs');
  const weeks = body.runs
    .filter((r) => r.scope === 'regional' && r.language === 'ko' && r.status === 'completed')
    .map((r) => r.week_start);
  check(weeks.length > 0 && weeks.every(sunday), 'runs');
  return [...new Set(weeks)].sort();
}
export async function measure(spec, token, request = fetch) {
  const row = reduceEdition(await get(endpoint(spec.slug, spec.week), token, request), spec);
  check(!JSON.stringify(row).includes(token), 'unsafe');
  return row;
}
