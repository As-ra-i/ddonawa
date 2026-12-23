// 브라우저와 정적 페이지가 같은 방식으로 계산한다. 오늘 날짜는 한국 기준.
const Week = (() => {
  const day = 86400000;
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const today = (now = Date.now()) => iso(now + 9 * 3600000);
  const valid = (d) =>
    typeof d === 'string' &&
    /^20\d\d-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) &&
    iso(Date.parse(d)) === d;
  const offset = (d, n) => iso(Date.parse(d) + n * day);
  const sunday = (d) => offset(d, -new Date(d).getUTCDay());
  const fmt = (d) => d.split('-').slice(1).map(Number).join('/');
  const label = (d) =>
    d
      .split('-')
      .map(Number)
      .map((v, i) => v + ['년', '월', '일'][i])
      .join(' ');
  const service = (m) =>
    ({
      'Claude Haiku 5.5': 'Claude',
      'Gemini 3.5 Flash-Lite': 'Gemini',
      'GPT-6 Luna': 'ChatGPT',
      'Google AI Overviews': '구글 AI 개요',
      'Naver AI Tab': '네이버 AI탭',
      'Naver AI Briefing': '네이버 AI 브리핑',
    }[m] ?? m);
  const list = (names) => names.map(service).join(', ');
  const source = (q) => 'https://www.genrank.com/ko-kr/q/' + q.slug;
  const path = (q, key) => (key ? `b/${q.slug}/${encodeURIComponent(key)}/` : `q/${q.slug}/`);
  function diff(rows, from = 2, to = 3) {
    const r = { added: [], lost: [], kept: [], absent: [], unknown: [], before: 0, after: 0, compared: 0 };
    for (const { m, cells } of rows) {
      const a = cells[from],
        b = cells[to];
      if (!a || !b || a === 'none' || b === 'none') {
        r.unknown.push(m);
        continue;
      }
      r.compared++;
      if (a === 'hit') r.before++;
      if (b === 'hit') r.after++;
      r[a === 'hit' ? (b === 'hit' ? 'kept' : 'lost') : b === 'hit' ? 'added' : 'absent'].push(m);
    }
    return r;
  }
  function summary(r) {
    if (!r.compared) return '두 주 모두 이름 목록이 있는 서비스가 없어요';
    const unit = r.unknown.length ? `비교 가능한 ${r.compared}개 중 ` : '';
    if (r.before === r.after && r.added.length)
      return unit + `언급한 AI는 ${r.after}개로 같지만, ${r.added.length}개가 바뀌었어요`;
    if (!r.before && !r.after) return unit + '두 주 모두 이 이름이 보이지 않아요';
    if (r.before === r.after) return unit + `같은 ${r.after}개 서비스에서 이어졌어요`;
    return (
      unit +
      `이름이 나온 서비스가 ${r.before}개에서 ${r.after}개로 ${
        r.after > r.before ? '늘었어요' : '줄었어요'
      }`
    );
  }
  // 두 주 모두 6개 서비스에 이름 목록이 있는 질문만 포함. 한 질문 안에서 이름 하나당 한 번.
  function hiddenChanges(questions) {
    let same = 0,
      changed = 0,
      complete = 0;
    for (const q of questions) {
      let full = false;
      for (const g of Again.groups(q)) {
        const d = diff(Again.board(q, g.names));
        if (d.unknown.length) break;
        full = true;
        if (d.before === d.after && d.after) {
          same++;
          if (d.added.length) changed++;
        }
      }
      if (full) complete++;
    }
    return { same, changed, complete };
  }
  // 한글 자모 하나만 바뀐 이름을 후보로 제시한다. 지점 숫자나 영문 약칭은 자동 추측하지 않는다.
  function near(a, b) {
    if (a === b || a.length < 3 || a.length !== b.length || !/[가-힣]/.test(a)) return false;
    let i = 0;
    while (a[i] === b[i]) i++;
    if (a.slice(i + 1) !== b.slice(i + 1) || !/[가-힣]/.test(a[i]) || !/[가-힣]/.test(b[i])) return false;
    const x = a[i].normalize('NFD'),
      y = b[i].normalize('NFD');
    return [0, 1, 2].filter((i) => x[i] !== y[i]).length === 1;
  }
  function variants(q, input, aliases) {
    const key = Again.key(input);
    const { exact, similar } = Again.find(q, input, aliases);
    const close = Again.groups(q).filter((g) => near(key, g.key));
    return { exact, close, similar: [...new Set([...close, ...similar])].slice(0, 8) };
  }
  function clues(q, rows, names) {
    const d = diff(rows),
      out = [],
      own = new Set(names.map(Again.key));
    for (const m of d.lost) {
      const [a, b] = q.weeks.slice(-2).map((w) => w.a.find((x) => x.m === m));
      const left = new Set(a.e.map(([s]) => Again.key(s)));
      const seen = new Set();
      const fresh = b.e
        .map(([s]) => s)
        .filter((s) => {
          const key = Again.key(s);
          if (!key || seen.has(key) || left.has(key) || own.has(key)) return false;
          seen.add(key);
          return true;
        });
      if (fresh.length) out.push({ m, fresh });
    }
    return out;
  }
  const kinds = ['영업시간', '소개', '주소', '메뉴·가격', '기타'];
  // 변경일이 속한 주의 답은 시각을 모르므로 제외한다. 변경 직전 주와 직후 주를 고정한다.
  function bounds(date) {
    const start = sunday(date);
    return { before: offset(start, -7), after: offset(start, 7) };
  }
  function anchor(d, rows, date) {
    const i = d.dates.indexOf(date);
    if (i < 0) return null;
    return { date, version: d.versions[i], cells: rows.map((r) => [r.m, r.cells[i]]) };
  }
  function update(note, d, rows) {
    const w = bounds(note.date);
    const before = anchor(d, rows, w.before) || note.before || null;
    const after = anchor(d, rows, w.after) || note.after || null;
    return { ...note, before, after };
  }
  function compare(note) {
    if (!note.before || !note.after) return null;
    const a = new Map(note.before.cells),
      b = new Map(note.after.cells);
    return diff(
      [...new Set([...a.keys(), ...b.keys()])].map((m) => ({ m, cells: [a.get(m), b.get(m)] })),
      0,
      1
    );
  }
  // 이번 주 실제로 언급한 서비스부터 확인. 이미 확인한 결과는 같은 측정 주에만 이어 간다.
  function queue(rows) {
    return rows
      .filter((r) => r.cells.at(-1) === 'hit')
      .sort((a, b) => {
        const priority = (r) => ({ miss: 0, none: 1, hit: 2 }[r.cells.at(-2)]);
        return priority(a) - priority(b);
      })
      .map((r) => ({ m: r.m, state: r.cells.at(-2) }));
  }
  function ask(name, area, kind) {
    const target = {
      영업시간: '요일별 영업시간과 쉬는 날',
      소개: '하는 일과 대표 서비스',
      주소: '도로명 주소와 지점명',
      '메뉴·가격': '현재 메뉴나 서비스와 가격',
      기타: '최신 이용 정보',
    }[kind];
    return `${area} 중 ‘${name}’의 ${target}에 대해 알려 주세요. 같은 이름의 다른 지점과 구분해 주세요. 확인한 날짜와 근거 링크도 알려 주고, 확인할 수 없는 내용은 모른다고 해 주세요.`;
  }
  function nextVisit(last, now = today()) {
    // 다음 발행 주의 월요일. 발행이 밀릴 수 있으니 확인일로만 쓴다.
    const due = offset(last, 8);
    return due > now ? due : offset(now, 1);
  }
  // RFC 5545. 한글이 잘리지 않게 한 줄을 UTF-8 75바이트 이내로 접는다.
  function event({ date, slug, name, url, stamp = new Date() }) {
    const esc = (s) =>
      s
        .replaceAll('\\', '\\\\')
        .replaceAll(';', '\\;')
        .replaceAll(',', '\\,')
        .replace(/\r\n?|\n/g, '\\n');
    const ymd = (d) => d.replaceAll('-', '');
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//DDONAWA//Store Check//KO',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:${slug}-${ymd(date)}-${encodeURIComponent(Again.key(name))}@ddonawa.invalid`,
      'DTSTAMP:' + stamp.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z',
      'DTSTART;VALUE=DATE:' + ymd(date),
      'DTEND;VALUE=DATE:' + ymd(offset(date, 1)),
      'TRANSP:TRANSPARENT',
      'SUMMARY:' + esc(`또나와 · ${name} 정보 다시 확인`),
      'DESCRIPTION:' +
        esc(
          `지난주와 달라진 서비스에서 가게 정보를 다시 확인해 보세요. 새 자료는 늦어질 수 있어요.\n${url}`
        ),
      'URL:' + url,
      'END:VEVENT',
      'END:VCALENDAR',
    ];
    const enc = new TextEncoder();
    return (
      lines
        .map((line) => {
          let text = '',
            size = 0;
          for (const ch of line) {
            const n = enc.encode(ch).length;
            if (size + n > 75) {
              text += '\r\n ';
              size = 1;
            }
            text += ch;
            size += n;
          }
          return text;
        })
        .join('\r\n') + '\r\n'
    );
  }
  return {
    valid,
    offset,
    fmt,
    label,
    iso,
    today,
    service,
    list,
    source,
    path,
    diff,
    summary,
    hiddenChanges,
    near,
    variants,
    clues,
    kinds,
    bounds,
    anchor,
    update,
    compare,
    queue,
    ask,
    nextVisit,
    event,
  };
})();
