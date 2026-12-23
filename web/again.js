// 같은 AI가 한 이름을 매주 다시 말했는지 세는 순수 함수들
const Again = (() => {
  const norm = (s) =>
    s
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^a-z0-9가-힣]/g, '');
  // 한글 이름과 괄호 속 영문(또는 그 반대)은 같은 이름의 병기로 보고 한글만 남긴다
  const hangul = /[가-힣]/;
  function key(s) {
    const t = s.normalize('NFKC');
    const outside = t.replace(/\(([^()]*)\)/g, (all, inner) =>
      /\p{L}/u.test(inner) && !hangul.test(inner) ? ' ' : all
    );
    if (hangul.test(outside.replace(/\([^()]*\)/g, ''))) return norm(outside) || norm(t);
    const inner = t.match(/\(([^()]*[가-힣][^()]*)\)\s*$/);
    // 괄호 속이 지점이나 동네면 이름이 아니다
    return norm(inner && !/[점역동구시]$/.test(inner[1].trim()) ? inner[1] : t);
  }
  // 번호로 줄인 자료를 원래 모양으로 편다
  function unpack(d) {
    return d.questions.map(({ p, k, q, n, c }) => ({
      slug: `${k}--${p}`,
      place: p,
      kind: k,
      q,
      weeks: c.map((row, i) => ({
        w: d.dates[i],
        v: d.versions[i],
        models: d.models,
        a: row.map((cell, j) =>
          cell
            ? {
                m: d.models[j],
                s: 'ok',
                e: cell[0].map((x) => [n[x]]),
                d: cell[1].map((x) => d.domains[x]),
              }
            : { m: d.models[j], s: 'none', e: [], d: [] }
        ),
      })),
    }));
  }
  const steadyModels = (q) => q.weeks[0].models.filter((m) => q.weeks.every((w) => w.models.includes(m)));

  // 칸: hit 나옴, miss 안 나옴, none 셀 수 없음
  function board(q, names) {
    const set = new Set(names);
    return steadyModels(q).map((m) => ({
      m,
      cells: q.weeks.map((w) => {
        const a = w.a.find((x) => x.m === m);
        if (!a || a.s !== 'ok' || !a.e.length) return 'none';
        return a.e.some(([n]) => set.has(n)) ? 'hit' : 'miss';
      }),
    }));
  }
  function count(rows) {
    const r = { asked: 0, hits: 0, chances: 0, again: 0, everyWeek: 0, models: 0 };
    for (const { cells } of rows) {
      const hits = cells.filter((c) => c === 'hit').length;
      r.asked += cells.filter((c) => c !== 'none').length;
      r.hits += hits;
      if (hits) r.models++;
      if (hits === cells.length) r.everyWeek++;
      for (let i = 1; i < cells.length; i++)
        if (cells[i - 1] === 'hit' && cells[i] !== 'none') {
          r.chances++;
          if (cells[i] === 'hit') r.again++;
        }
    }
    return r;
  }
  // 이름 묶음: 같은 key 를 한 이름으로
  const cache = new WeakMap();
  function groups(q) {
    if (!cache.has(q)) cache.set(q, build(q));
    return cache.get(q);
  }
  function build(q) {
    const models = new Set(steadyModels(q));
    const map = new Map();
    for (const w of q.weeks)
      for (const a of w.a)
        if (models.has(a.m) && a.s === 'ok')
          for (const [n] of a.e) {
            const k = key(n);
            if (!map.has(k)) map.set(k, new Set());
            map.get(k).add(n);
          }
    return [...map].map(([k, set]) => {
      const names = [...set].sort((a, b) => a.length - b.length);
      return { key: k, label: names[0], names, hits: count(board(q, names)).hits };
    });
  }
  const top = (q, n) =>
    [...groups(q)].sort((a, b) => b.hits - a.hits || a.label.localeCompare(b.label, 'ko')).slice(0, n);
  // aliases: 사람이 확인한 같은 곳의 다른 표기 묶음. 자동으로 합치지 않고 후보로만 보여 준다
  function find(q, input, aliases = []) {
    const k = key(input);
    if (!k) return { exact: null, similar: [] };
    const known = new Set(
      aliases
        .map((s) => s.map(key))
        .filter((s) => s.includes(k))
        .flat()
    );
    const all = groups(q);
    const exact = all.find((g) => g.key === k) || null;
    const similar =
      k.length < 2
        ? []
        : all.filter(
            (g) =>
              g !== exact &&
              g.key.length > 1 &&
              (known.has(g.key) || g.key.includes(k) || k.includes(g.key))
          );
    return { exact, similar: similar.sort((a, b) => b.hits - a.hits).slice(0, 6) };
  }
  // 이름이 나온 답이 함께 참고한 사이트. 모바일 주소는 합치고, 답 하나에 한 번씩 센다
  function sources(q, names) {
    const set = new Set(names),
      models = steadyModels(q),
      map = new Map();
    let answers = 0;
    for (const w of q.weeks)
      for (const a of w.a)
        if (models.includes(a.m) && a.s === 'ok' && a.d.length && a.e.some(([n]) => set.has(n))) {
          answers++;
          for (const d of new Set(a.d.map((x) => x.replace(/^m\./, '')))) map.set(d, (map.get(d) || 0) + 1);
        }
    return { answers, list: [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) };
  }
  return { unpack, key, steadyModels, board, count, groups, top, find, sources };
})();
