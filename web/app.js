const $ = (selector) => document.querySelector(selector);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};
const btn = (name, onclick, className = '') => el('button', { type: 'button', className, onclick }, name);
const AI = Object.fromEntries(D.models.map((m) => [m, Week.service(m)]));
const MODEL = {
  'Claude Haiku 5.5': 'Haiku 5.5',
  'Gemini 3.5 Flash-Lite': '3.5 Flash-Lite',
  'GPT-6 Luna': 'GPT-6 Luna',
};
const Q = Again.unpack(D),
  PLACE = new Map(D.places),
  KIND = new Map(D.kinds);
const short = (q) => PLACE.get(q.place) + ' ' + KIND.get(q.kind);
const weekName = Week.fmt,
  period = Week.label(D.dates[0]) + '부터 4주';
const lastWeek = D.dates.at(-1);
const S = { q: Q[0], name: '', extra: new Set(), saved: null };
const source = (t = 'GenRank 원문 보기', q = S.q) =>
  el('a', { href: Week.source(q), target: '_blank', rel: 'noopener noreferrer' }, t);
const realWeb = location.protocol.startsWith('http');
const webRoot = realWeb ? new URL('./', location.href).href : PUBLIC;
const bySlug = (slug) => Q.find((q) => q.slug === slug);
let { book, error: storeError } = Book.read(Q, D);

function current() {
  const { exact, similar, close } = Week.variants(S.q, S.name, D.aliases[S.q.slug]);
  const selected = Again.groups(S.q).filter((g) => S.extra.has(g.key) && g !== exact);
  const used = exact ? [exact, ...selected] : selected;
  const names = used.flatMap((g) => g.names),
    rows = Again.board(S.q, names);
  const ref = S.saved || Book.choice(S.q, used);
  return {
    exact,
    similar: [...new Set([...similar, ...selected])],
    close,
    used,
    names,
    rows,
    n: Again.count(rows),
    label: used[0]?.label,
    ref,
    id: Book.id(ref),
    d: Week.diff(rows),
  };
}
function choose(q, name, extra = [], saved = null) {
  $('#handoff').hidden = true;
  S.q = q;
  S.name = name;
  S.extra = new Set(extra);
  S.saved = saved;
  $('#name').value = name;
  $('#neighbors').open = false;
  $('#changeDate').value = Week.today();
  $('#changeKind').selectedIndex = 0;
  render();
}
function go(place, kind) {
  const q = Q.find((x) => x.place === place && x.kind === kind) || Q.find((x) => x.place === place);
  choose(q, Again.top(q, 1)[0]?.label || '');
  if (q.kind !== kind) toast('이 조합은 자료가 없어 ' + KIND.get(q.kind) + '로 열었어요.');
}
function jump(sel) {
  const n = $(sel);
  if (!n) return;
  if (!n.matches('input,button,select,a')) n.tabIndex = -1;
  n.focus({ preventScroll: true });
  n.scrollIntoView({ block: 'start' });
}
function pickName(label) {
  choose(S.q, label);
  jump('#card');
}
function noteLink() {
  const a = el(
    'a',
    {
      href: '#logbook',
      onclick: (e) => {
        e.preventDefault();
        jump('#logbook');
      },
    },
    '바꾼 정보 기록하고 점검하기'
  );
  return a;
}
function picker(c) {
  $('#place').value = S.q.place;
  for (const b of $('#kinds').children) {
    b.setAttribute('aria-pressed', b.dataset.kind === S.q.kind);
    b.disabled = !Q.some((q) => q.place === S.q.place && q.kind === b.dataset.kind);
  }
  const group = $('#kinds'),
    active = group.querySelector('[aria-pressed="true"]');
  if (active && group.scrollWidth > group.clientWidth) {
    const a = active.getBoundingClientRect(),
      b = group.getBoundingClientRect();
    if (a.left < b.left + 6 || a.right > b.right - 6)
      group.scrollLeft += (a.left + a.right - b.left - b.right) / 2;
  }
  if ($('#names').dataset.slug !== S.q.slug) {
    $('#names').dataset.slug = S.q.slug;
    $('#names').replaceChildren(...Again.top(S.q, Infinity).map((g) => el('option', { value: g.label })));
  }
  $('#variants').hidden = !c.similar.length;
  const help = el(
    'p',
    { className: 'hint' },
    c.exact ? '같은 가게일 때만 표기를 합쳐 보세요.' : '찾는 가게가 있으면 눌러 보세요.'
  );
  const notes = [];
  const near = c.close[0];
  if (near && c.exact) {
    const original = c.exact.hits;
    const sum = Again.count(Again.board(S.q, c.exact.names.concat(near.names))).hits;
    const trace = Again.board(S.q, near.names)
      .flatMap((r) => r.cells.map((s, i) => (s === 'hit' ? weekName(D.dates[i]) + ' ' + AI[r.m] : null)))
      .filter(Boolean);
    notes.push(
      el(
        'p',
        {},
        el('strong', {}, '한 글자가 달라요. '),
        '‘' +
          near.label +
          '’도 나왔어요. ' +
          trace.slice(0, 2).join(', ') +
          (trace.length > 2 ? ' 외 ' + (trace.length - 2) + '건' : '')
      ),
      el(
        'p',
        {},
        '두 이름을 합치면 ',
        el('strong', {}, `${original}회 → ${sum}회`),
        '. 같은 답은 한 번만 세요.'
      )
    );
  } else if (c.exact && c.used.length > 1) {
    notes.push(
      el('p', {}, '선택한 표기로 합산하면 ', el('strong', {}, `${c.exact.hits}회 → ${c.n.hits}회`))
    );
  }
  const chips = $('#variantChips');
  chips.replaceChildren(
    ...c.similar.map((g, i) => {
      const b = btn(
        g.label,
        () => {
          if (!c.exact) {
            pickName(g.label);
            return;
          }
          S.saved = null;
          $('#handoff').hidden = true;
          if (S.extra.has(g.key)) S.extra.delete(g.key);
          else S.extra.add(g.key);
          render();
          $('#variantChips').children[i]?.focus({ preventScroll: true });
          toast(`${current().n.hits}회로 다시 셌어요`);
        },
        'chip'
      );
      if (c.exact) b.setAttribute('aria-pressed', S.extra.has(g.key));
      return b;
    })
  );
  $('#variants').replaceChildren(...notes, help, chips);
  $('#top').replaceChildren(
    ...Again.top(S.q, 8).map((g) => {
      const b = btn(el('span', {}, g.label), () => pickName(g.label));
      b.append(el('span', { className: 'times' }, g.hits + '회'));
      b.setAttribute('aria-pressed', c.exact === g);
      return el('li', {}, b);
    })
  );
  $('#topLabel').textContent = short(S.q) + ' · 4주간 자주 나온 순';
  $('#rankSource').replaceChildren(weekName(D.dates[0]) + '부터 4주 · ', source('출처 GenRank.com'));
}
function delta(c) {
  const { d, rows, names, used, label } = c;
  const visible = !!used.length;
  $('#storeName').textContent = visible
    ? label + (used.length > 1 ? ` · 표기 ${used.length}개 합산` : '')
    : '';
  $('#delta').hidden = !visible;
  if (!visible) return;
  $('#deltaDates').textContent = `${short(S.q)} · ${weekName(D.dates[2])} 주와 ${weekName(
    lastWeek
  )} 주 비교`;
  $('#deltaTitle').textContent = Week.summary(d);
  const parts = [
    ['in', '새로 나옴', d.added],
    ['out', '이번에 빠짐', d.lost],
    ['keep', '계속 나옴', d.kept],
    ['absent', '두 주 모두 없음', d.absent],
    ['unknown', '비교 불가', d.unknown],
  ];
  $('#deltaRows').replaceChildren(
    ...parts
      .filter((p) => p[2].length)
      .map(([kind, t, models]) => {
        const div = el('div', {}, el('dt', {}, t), el('dd', {}, Week.list(models)));
        div.dataset.kind = kind;
        return div;
      })
  );
  const first = Week.queue(rows)[0];
  $('#deltaAction').replaceChildren(
    first
      ? `${d.added.length ? '이번에 새로 나온 ' : ''}${
          AI[first.m]
        }에서 가게 정보가 맞는지 먼저 확인해 보세요. `
      : '최신 주에 찾은 이름이 없어요. 질문과 표기부터 다시 확인해 보세요. ',
    noteLink()
  );
  $('#sourceLink').href = Week.source(S.q);
  $('#sourceLink').textContent = '출처 GenRank.com · 같은 질문의 답 보기';
  const clues = Week.clues(S.q, rows, names);
  $('#neighbors').hidden = !clues.length;
  $('#newNames').replaceChildren(
    ...clues.flatMap(({ m, fresh }) =>
      fresh.slice(0, 4).map((name) => btn(AI[m] + ' · ' + name, () => pickName(name), 'chip'))
    )
  );
}
function headline(c) {
  const { used, label, n, rows, similar } = c,
    box = $('#headline');
  if (!used.length) {
    const name = S.name.trim(),
      elsewhere = name ? Q.filter((q) => q !== S.q && Again.find(q, name).exact).slice(0, 5) : [];
    box.replaceChildren(
      el(
        'p',
        { className: 'big' },
        !name
          ? '가게 이름을 골라 보세요'
          : similar.length
          ? '비슷한 이름이 있어요'
          : '이 표기는 찾지 못했어요'
      ),
      el(
        'p',
        { className: 'sub' },
        !name
          ? '이름을 입력하거나 목록에서 하나를 누르세요.'
          : similar.length
          ? '위에서 맞는 이름을 골라 주세요.'
          : '지역이나 지점명을 바꿔 보세요. 이 질문의 4주 목록에 없는 이름도 다른 답에는 나올 수 있어요.'
      ),
      el(
        'div',
        { className: 'chips' },
        ...elsewhere.map((q) => btn(short(q) + '에서 보기', () => choose(q, S.name), 'chip')),
        btn(
          '이름 다시 찾기',
          () => {
            $('#name').focus();
            $('#name').select();
          },
          'chip'
        )
      )
    );
    return;
  }
  const missing = rows.length * D.dates.length - n.asked;
  box.replaceChildren(
    el('p', { className: 'who' }, label),
    el('p', { className: 'big' }, `답 ${n.asked}개 중 `, el('strong', {}, n.hits + '개'), '에 나왔어요'),
    el(
      'p',
      { className: 'sub' },
      `AI 서비스 ${rows.length}개 × ${D.dates.length}주` +
        (missing ? ` · 이름을 셀 수 없는 답 ${missing}개 제외` : '')
    ),
    el(
      'p',
      { className: 'keep' },
      n.chances
        ? `다음 주까지 비교할 수 있던 ${n.chances}회 중 ${n.again}회, 같은 서비스에 또 나왔어요.`
        : '이름이 나온 뒤 바로 다음 주와 비교할 기회가 없었어요.'
    )
  );
}

const changed = (i) => i > 0 && S.q.weeks[i].v.split('.')[0] !== S.q.weeks[i - 1].v.split('.')[0];

function table({ rows, used }) {
  const box = $('#board');
  if (!used.length) return box.replaceChildren();
  const head = el('tr', {}, el('th', { scope: 'col' }, 'AI'));
  D.dates.forEach((d, i) =>
    head.append(el('th', { scope: 'col', className: changed(i) ? 'cut' : '' }, weekName(d)))
  );
  head.append(el('th', { scope: 'col' }, '합계'));
  const body = el('tbody');
  for (const { m, cells } of rows) {
    const tr = el(
      'tr',
      {},
      el('th', { scope: 'row' }, AI[m] || m, MODEL[m] ? el('small', {}, MODEL[m]) : '')
    );
    cells.forEach((c, i) => {
      const again = c === 'hit' && cells[i - 1] === 'hit';
      const text = again ? '또 나옴' : { hit: '나옴', miss: '안 나옴', none: '셀 수 없음' }[c];
      const mark = el(
        'span',
        { className: `mark ${again ? 'again' : c}` },
        again ? '✓' : { hit: '✓', none: '?', miss: '' }[c]
      );
      mark.setAttribute('aria-hidden', 'true');
      tr.append(
        el('td', { className: changed(i) ? 'cut' : '' }, mark, el('span', { className: 'sr' }, text))
      );
    });
    tr.append(
      el(
        'td',
        { className: 'sum' },
        cells.every((c) => c === 'none') ? '?' : `${cells.filter((c) => c === 'hit').length}주`
      )
    );
    body.append(tr);
  }
  const key = (cls, t, label) => {
    const mark = el('span', { className: `mark ${cls}` }, t);
    mark.setAttribute('aria-hidden', 'true');
    return el('span', {}, mark, label);
  };
  const legend = el(
    'p',
    { className: 'legend' },
    key('hit', '✓', '이름이 나온 주'),
    key('again', '✓', '연속 등장'),
    key('miss', '', '안 나온 주')
  );
  if (rows.some((r) => r.cells.includes('none'))) legend.append(key('none', '?', '셀 수 없음'));
  box.replaceChildren(
    legend,
    el(
      'table',
      {},
      el('caption', { className: 'sr' }, 'AI별 4주 기록, 열은 각 주가 시작한 날'),
      el('thead', {}, head),
      body
    ),
    el(
      'p',
      { className: 'hint note' },
      '날짜는 시작일이에요. 측정 방식 ' +
        D.versions.join(' → ') +
        '. ' +
        (D.dates.some((_, i) => changed(i)) ? '세로선은 큰 변경을 표시해요. ' : '') +
        '방식에 따라 결과가 달라질 수 있어요. ',
      source('출처 GenRank.com')
    )
  );
}

function next(c) {
  const { used, names, d } = c,
    box = $('#next');
  const qCopy = btn(
    '원래 질문 복사',
    () => copy(S.q.q, '질문을 복사했어요. 같은 조건으로 물어보세요.'),
    'btn ask-again'
  );
  if (!used.length) {
    box.replaceChildren(
      el('h2', {}, '원래 질문으로 직접 확인하기'),
      el(
        'div',
        { className: 'todo' },
        el(
          'p',
          {},
          '“' +
            S.q.q +
            '”에 가게 이름을 보태지 말고 그대로 물어보세요. 직접 받은 답과 이 표본은 다를 수 있어요.'
        ),
        qCopy,
        source('출처 GenRank.com')
      )
    );
    if (S.name.trim())
      box.append(
        el(
          'div',
          { className: 'todo' },
          el('h3', {}, '이름을 넣어 가게 정보만 확인할 수도 있어요'),
          el('p', {}, '이름을 알려 준 뒤의 답은 추천 횟수에 넣지 않아요.'),
          btn(
            '가게 정보 확인 질문 복사',
            () => copy(Week.ask(S.name.trim(), short(S.q), '기타'), '입력한 이름이 든 질문을 복사했어요.'),
            'btn plain'
          )
        )
      );
    return;
  }
  const src = Again.sources(S.q, names);
  const todo = el(
    'div',
    { className: 'todo' },
    el('h3', {}, d.lost.length ? '이번에 빠진 곳부터 다시 묻기' : '손님이 했던 질문으로 다시 묻기'),
    el(
      'p',
      {},
      d.lost.length ? `${Week.list(d.lost)}에서 이번 주에 빠졌어요. ` : '',
      '“' + S.q.q + '”를 그대로 붙여 넣으세요. 가게 이름을 먼저 쓰면 비교 조건이 달라져요.'
    ),
    qCopy,
    source('원래 질문 보기')
  );
  const more = el('details', {}, el('summary', {}, '같은 질문과 답변 출처 확인하기'), todo);
  box.replaceChildren(el('h2', {}, '질문과 출처'), more);
  if (src.list.length) {
    const list = src.list.slice(0, 5);
    more.append(
      el(
        'div',
        { className: 'todo' },
        el('h3', {}, '답 전체에 달린 출처'),
        el(
          'p',
          {},
          `${period} 동안 이 이름이 나온 답 중 출처가 있는 ${src.answers}개를 셌어요. 특정 가게를 직접 소개했는지는 원문에서 확인하세요. 모바일 주소는 합쳤어요.`
        ),
        el(
          'ul',
          { className: 'sources' },
          ...list.map(([host, num]) =>
            el('li', {}, el('span', {}, host), el('span', {}, '답 ' + num + '개'))
          )
        ),
        source('출처 GenRank.com · 답변과 링크 확인')
      )
    );
  }
}
function edit(change) {
  try {
    book = Book.save(change, Q, D);
    storeError = '';
    return true;
  } catch {
    storeError = '이 브라우저에 저장하지 못했어요. 사이트 저장 권한과 여유 공간을 확인하세요.';
    $('#pinNote').textContent = storeError;
    toast(storeError);
    return false;
  }
}
function restorePin(r) {
  const q = bySlug(r.slug);
  const groups = Book.get(q, r);
  const name = groups[0]?.label || r.label;
  choose(
    q,
    name,
    groups.slice(1).map((g) => g.key),
    r
  );
}
function watch(c) {
  const saved = book.pins.some((p) => Book.id(p) === c.id);
  $('#pin').hidden = !c.used.length && !saved;
  $('#pin').setAttribute('aria-pressed', saved);
  $('#pin').textContent = saved ? '내 가게 저장됨' : '내 가게로 저장';
  $('#pinNote').textContent =
    storeError ||
    (saved
      ? '이 기기에 저장했어요. 한 번 더 누르면 저장이 해제돼요.'
      : '저장한 가게는 이 브라우저에만 남아요.');
  $('#pin').onclick = () => {
    if (
      !edit((b) => {
        b.pins = b.pins.filter((p) => Book.id(p) !== c.id);
        if (!saved) b.pins.unshift(c.ref);
      })
    )
      return;
    toast(saved ? '저장만 해제했어요. 변경 기록은 남아 있어요.' : '이 브라우저에 저장했어요.');
    watch(c);
  };
  const entries = new Map();
  for (const p of [...book.pins, ...book.notes]) if (!entries.has(Book.id(p))) entries.set(Book.id(p), p);
  $('#watchlist').hidden = !entries.size;
  $('#watchlist').replaceChildren(
    ...[...entries].map(([id, p]) => {
      const q = bySlug(p.slug),
        matches = Book.get(q, p),
        d = Week.diff(
          Again.board(
            q,
            matches.flatMap((g) => g.names)
          )
        );
      const info =
        [d.added.length ? '새로 ' + d.added.length : '', d.lost.length ? '빠짐 ' + d.lost.length : '']
          .filter(Boolean)
          .join(' · ') ||
        (matches.length ? (d.unknown.length ? '일부 비교 불가' : '변동 없음') : '표기 미확인');
      const b = btn(p.label + (p.keys.length > 1 ? ' 외 ' + (p.keys.length - 1) : ''), () => {
        restorePin(p);
        jump('#card');
      });
      const flagged = book.pins.some((x) => Book.id(x) === id);
      b.append(el('small', {}, short(q) + ' · ', el('b', {}, info), flagged ? '' : ' · 기록'));
      b.setAttribute('aria-pressed', id === c.id);
      return b;
    })
  );
}
function windowText(s, date) {
  if (!s) return date > lastWeek ? '측정 대기' : '이전 자료 없음';
  const known = s.cells.filter(([, t]) => t !== 'none'),
    hits = known.filter(([, t]) => t === 'hit');
  return known.length ? `${known.length}개 중 ${hits.length}개에 나옴` : '이름 목록 없음';
}
// 교대 링크는 공개 이름, 정보 종류, 측정 주, 아직 확인할 서비스만 담는다.
// 수신자가 급하게 체크하더라도 보내는 기기의 기록이 자동으로 바뀌지 않는다.
function shiftLink(c, kind, models) {
  const url = new URL(appUrl(c)),
    h = new URLSearchParams(url.hash.slice(1));
  h.set('week', lastWeek);
  h.set('item', String(Week.kinds.indexOf(kind)));
  h.set('check', models.map((m) => D.models.indexOf(m)).join(''));
  url.hash = h.toString();
  return url.href;
}
function receive(params) {
  const c = current(),
    kind = Week.kinds[Number(params.get('item'))],
    stamp = params.get('week');
  const digits = params.get('check') || '';
  const host = $('#handoff');
  if (
    !c.exact ||
    !kind ||
    !Week.valid(stamp) ||
    !/^[0-5]{1,6}$/.test(digits) ||
    !/^[0-4]$/.test(params.get('item') || '') ||
    !params.get('name') ||
    new Set(digits).size !== digits.length
  ) {
    toast('받은 링크에 빠진 정보가 있어요. 새 링크를 요청하세요.');
    return;
  }
  host.hidden = false;
  const audit = el('div', { className: 'audit' });
  const title = el('h3', {}, `인계받은 일 · ${c.label} ${kind}`);
  if (stamp !== lastWeek) {
    host.replaceChildren(
      title,
      el(
        'p',
        {},
        '받은 점검표는 ' +
          Week.label(stamp) +
          ' 시작 주의 기록이에요. 지금 자료와 주가 달라요. 아래 최신 기록을 보고 새 점검표를 요청해 주세요.'
      )
    );
    jump('#handoff');
    return;
  }
  const targets = [...new Set([...digits].map((n) => D.models[Number(n)]))];
  if (!targets.every((m) => Week.queue(c.rows).some((r) => r.m === m))) {
    host.replaceChildren(
      title,
      el('p', {}, '이름과 서비스가 현재 자료와 일치하지 않아요. 새 점검표를 요청해 주세요.')
    );
    jump('#handoff');
    return;
  }
  const marks = new Map(),
    status = el('h4'),
    message = el(
      'p',
      {},
      `${short(S.q)} · ${weekName(
        stamp
      )} 주. 질문을 복사한 뒤 각 서비스에 붙여 넣고 가게 공지와 대조하세요. 표시한 값은 이 화면을 닫으면 사라져요.`
    );
  const prompt = btn('확인 질문 복사', () =>
    copy(Week.ask(c.label, short(S.q), kind), '질문을 복사했어요.')
  );
  const reply = btn('확인 결과 복사', () => {
    const msg = [
      `${c.label} · ${kind} 확인 결과 (${weekName(stamp)} 주)`,
      ...targets.map((m) => AI[m] + ' · ' + (marks.get(m) || Book.choices[0])),
      '직접 확인한 결과예요. 참고한 질문 ' + Week.source(S.q),
    ].join('\n');
    copy(msg, '결과를 복사했어요. 요청한 분께 직접 전달하세요.');
  });
  function progress() {
    const n = targets.filter((m) => marks.get(m) && marks.get(m) !== Book.choices[0]).length;
    status.textContent = `받은 ${targets.length}곳 중 ${n}곳 확인`;
    reply.disabled = !n;
  }
  status.setAttribute('aria-live', 'polite');
  audit.append(status, message);
  for (const m of targets) {
    const select = el('select', {}, ...Book.choices.map((t) => el('option', { value: t }, t)));
    select.onchange = () => {
      marks.set(m, select.value);
      progress();
    };
    audit.append(el('label', {}, el('span', {}, AI[m]), select));
  }
  audit.append(
    prompt,
    reply,
    searchTip(c, kind, targets),
    el(
      'p',
      {},
      '결과를 복사해서 답장하세요. 상대방 기록은 자동으로 바뀌지 않아요. ',
      source('출처 GenRank.com')
    )
  );
  progress();
  host.replaceChildren(title, audit);
  jump('#handoff');
}

function handover(c, note, queue, marks) {
  const tasks = queue.filter(({ m }) => marks.get(m) !== '맞아요');
  const names = tasks.map(({ m }) => AI[m] + ' · ' + (marks.get(m) || Book.choices[0]));
  return [
    `${c.label} · ${note.kind} 확인 부탁드려요.`,
    `${short(S.q)}에서 ${weekName(lastWeek)} 주에 이름이 나온 서비스 중 확인할 곳이에요.`,
    ...names,
    '아래 점검표에서 질문을 복사해 가게 공지와 대조하고 결과를 답장해 주세요.',
    shiftLink(
      c,
      note.kind,
      tasks.map((t) => t.m)
    ),
    '출처 GenRank.com ' + Week.source(S.q),
  ].join('\n');
}
function searchTip(c, kind, models) {
  const words = [short(S.q), c.label, kind === '기타' ? '가게 정보' : kind].join(' ');
  const prompt = Week.ask(c.label, short(S.q), kind);
  const tip = el('details', {}, el('summary', {}, '확인 질문과 검색어 보기'), el('p', {}, prompt));
  if (models.some((m) => /Naver|Overviews/.test(m))) {
    tip.append(
      el('p', {}, '검색형 서비스에서는 아래 짧은 검색어를 써 보세요. AI 요약이 뜨지 않을 수도 있어요.'),
      el('p', {}, el('strong', {}, words)),
      btn('짧은 검색어 복사', () => copy(words, '검색어를 복사했어요.'))
    );
  }
  return tip;
}
function checkList(note, c) {
  const q = Week.queue(c.rows),
    marks = Book.checks(note, lastWeek);
  const audit = el('div', { className: 'audit' });
  const target = Week.bounds(note.date).after;
  const title = el('h4'),
    intro = el('p');
  audit.append(title, intro);
  const ready = lastWeek >= target;
  const prompt = btn('확인 질문 복사', () =>
    copy(
      Week.ask(c.label, short(S.q), note.kind),
      '확인용 질문을 복사했어요. 해당 서비스에 붙여 넣어 보세요.'
    )
  );
  const send = btn('남은 일 복사', () =>
    copy(handover(c, note, q, marks), '문장과 점검 링크를 복사했어요. 직접 전달하세요.')
  );
  function progress() {
    const done = q.filter(({ m }) => marks.get(m) === '맞아요').length;
    const left = q.length - done;
    title.textContent = q.length
      ? `${weekName(lastWeek)} 주에 나온 곳 · ${left}곳 확인 필요`
      : '이번 주에 나온 이름이 없어요';
    intro.textContent =
      (ready ? '' : '변경 뒤 첫 주 자료는 아직 없어요. ') +
      (q.length
        ? '아래는 최신 표본을 바탕으로 만든 확인 목록이에요. 질문을 복사해 직접 물어보고 가게 공지와 맞춰 보세요.'
        : '원래 질문과 표기를 확인하세요. 이름을 찾지 못한 이유는 알 수 없어요.');
    send.disabled = !left;
    send.textContent = left ? `남은 ${left}곳 점검표 복사` : '모두 확인했어요';
  }
  progress();
  for (const { m, state } of q) {
    const choice = el('select', {}, ...Book.choices.map((t) => el('option', { value: t }, t)));
    choice.setAttribute('aria-label', AI[m] + ' ' + note.kind + ' 확인 결과');
    choice.value = marks.get(m) || Book.choices[0];
    choice.onchange = () => {
      const value = choice.value;
      if (
        !edit((b) =>
          Book.marked(
            b.notes.find((n) => Book.noteId(n) === Book.noteId(note)),
            lastWeek,
            m,
            value
          )
        )
      ) {
        choice.value = marks.get(m) || Book.choices[0];
        return;
      }
      marks.set(m, value);
      progress();
      toast('이 기기에 확인 결과를 기록했어요.');
    };
    audit.append(
      el(
        'label',
        {},
        el(
          'span',
          {},
          AI[m],
          el(
            'small',
            {},
            { miss: '이번에 새로 나옴', hit: '지난주에도 나옴', none: '지난주 비교 불가' }[state]
          )
        ),
        choice
      )
    );
  }
  if (q.length)
    audit.append(
      prompt,
      send,
      searchTip(
        c,
        note.kind,
        q.map((r) => r.m)
      ),
      el(
        'p',
        {},
        '‘맞아요’만 완료로 봐요. 복사한 문장에는 남은 곳과 표시한 상태가 들어가요. 링크에는 가게 이름, 정보 종류, 측정 주와 남은 서비스만 담아요.'
      )
    );
  else audit.append(btn('원래 질문 복사', () => copy(S.q.q, '질문을 복사했어요.')));
  const first = note.checks.filter(([w]) => w !== lastWeek);
  if (first.length)
    audit.append(
      el(
        'details',
        {},
        el('summary', {}, '지난주까지의 확인 기록'),
        ...first.map(([w, m, t]) => el('p', {}, Week.label(w) + ' 주 · ' + Week.service(m) + ' · ' + t))
      )
    );
  audit.append(el('p', {}, source('출처 GenRank.com · ' + weekName(lastWeek) + ' 주 질문')));
  return audit;
}
function log(c) {
  const panel = $('#history'),
    records = book.notes.filter((n) => Book.id(n) === c.id);
  $('#logbook').hidden = !c.used.length && !records.length;
  if ($('#logbook').hidden) return;
  $('#logTitle').textContent = (c.label || c.ref.label) + ' · 바꾼 정보 기록하기';
  $('#changeDate').max = Week.today();
  $('#record').onclick = () => {
    const date = $('#changeDate').value,
      kind = $('#changeKind').value;
    if (!Week.valid(date) || date > Week.today()) {
      toast('오늘 또는 이전 날짜를 골라 주세요.');
      $('#changeDate').focus();
      return;
    }
    const note = Week.update({ ...c.ref, date, kind, checks: [] }, D, c.rows);
    if (records.some((r) => Book.noteId(r) === Book.noteId(note))) {
      toast('같은 날짜에 이미 기록했어요.');
      return;
    }
    if (!edit((b) => b.notes.unshift(note))) return;
    log(c);
    watch(c);
    jump('#history');
    toast('변경 기록을 저장했어요.');
  };
  panel.replaceChildren();
  if (!records.length) {
    panel.append(
      el(
        'p',
        { className: 'empty' },
        '기록하면 바꾼 주를 빼고 직전 주와 바로 다음 주를 비교해요. 가게 이름과 기록은 이 브라우저에만 저장해요.'
      )
    );
  }
  for (const n of records) {
    const w = Week.bounds(n.date),
      cmp = Week.compare(n);
    const before = el(
      'p',
      {},
      weekName(w.before) + ' 주 · 변경 전',
      el('strong', {}, windowText(n.before, w.before))
    );
    const after = el(
      'p',
      {},
      weekName(w.after) + ' 주 · 변경 후',
      el('strong', {}, windowText(n.after, w.after))
    );
    const audit = checkList(n, c);
    const recap = cmp
      ? Week.summary(cmp) +
        '. ' +
        (cmp.added.length ? '새로 나온 곳은 ' + Week.list(cmp.added) + '. ' : '') +
        (cmp.lost.length ? '빠진 곳은 ' + Week.list(cmp.lost) + '. ' : '') +
        (cmp.unknown.length ? '양쪽 모두 확인할 수 있는 서비스만 비교했어요. ' : '') +
        (n.before.version !== n.after.version ? '두 주의 측정 방식도 달라요.' : '')
      : !n.after && w.after > lastWeek
      ? Week.label(w.after) + ' 주 자료가 올라오면 전후를 확인할 수 있어요.'
      : '비교할 두 주의 기록이 모두 필요해요.';
    audit.prepend(el('p', {}, recap));
    const remove = btn('지우기', () => {
      if (!confirm('이 기기에서 이 날짜의 변경 기록과 확인 결과를 지울까요?')) return;
      if (
        edit((b) => {
          b.notes = b.notes.filter((x) => Book.noteId(x) !== Book.noteId(n));
        })
      ) {
        log(c);
        watch(c);
        toast('이 날짜의 기록을 지웠어요.');
        $('#record').focus();
      }
    });
    remove.setAttribute('aria-label', Week.label(n.date) + ' ' + n.kind + ' 기록 지우기');
    panel.append(
      el('article', {}, el('h3', {}, Week.label(n.date) + ' · ' + n.kind), before, after, audit, remove)
    );
  }
  const day = Week.nextVisit(lastWeek);
  $('.remind .hint').textContent = Week.label(day) + ' 하루 일정 파일을 받아요. 발행은 늦어질 수 있어요.';
  $('#calendar').onclick = () => {
    const url = appUrl(c);
    const ics = Week.event({ date: day, slug: S.q.slug, name: c.label || c.ref.label, url });
    download(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), '또나와_' + day + '.ics');
    toast('파일을 열고 캘린더에 추가하세요.');
  };
}

let timer;
function toast(t) {
  $('#toast').textContent = t;
  $('#toast').classList.add('on');
  clearTimeout(timer);
  timer = setTimeout(() => $('#toast').classList.remove('on'), 3300);
}
async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    const prior = document.activeElement,
      t = el('textarea', { value: text });
    let ok = false;
    try {
      document.body.append(t);
      t.select();
      ok = document.execCommand('copy');
    } catch {}
    t.remove();
    prior?.focus({ preventScroll: true });
    if (ok) toast(done);
    else window.prompt('이 브라우저에서 자동 복사를 못 했어요. 아래 문장을 직접 복사하세요.', text);
  }
}
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
function appUrl(c, root = PUBLIC) {
  const p = new URLSearchParams({ q: S.q.slug });
  if (c.used.length) p.set('name', c.label);
  for (const g of c.used.slice(1)) p.append('add', g.key);
  return root + '#' + p;
}
function resultUrl(c) {
  if (c.used.length === 1) return PUBLIC + Week.path(S.q, c.used[0].key);
  return appUrl(c);
}
function sentence(c) {
  const d = c.d;
  return [
    `${short(S.q)} · ${c.used.map((g) => g.label).join(' + ')}`,
    `“${S.q.q}” · ${period}, AI 서비스 ${D.models.length}개`,
    `이름을 비교할 수 있는 답 ${c.n.asked}개 중 ${c.n.hits}개에 등장했어요.`,
    `${weekName(D.dates[2])} 주와 ${weekName(lastWeek)} 주 · ${Week.summary(d)}.`,
    d.added.length ? '새로 나옴 · ' + Week.list(d.added) : '',
    d.lost.length ? '이번에 빠짐 · ' + Week.list(d.lost) : '',
    '한 주에 한 번씩 본 답이라 서비스나 가게의 품질을 뜻하지 않아요.',
    '출처 GenRank.com ' + Week.source(S.q),
    '또나와에서 보기 ' + resultUrl(c),
  ]
    .filter(Boolean)
    .join('\n');
}
$('#copy').onclick = () => copy(sentence(current()), '공개 결과와 주소만 복사했어요.');
$('#save').onclick = async () => {
  const c = current();
  try {
    const blob = await new Promise((resolve, reject) =>
      draw(c).toBlob((b) => (b ? resolve(b) : reject(Error('empty'))), 'image/png')
    );
    const file = new File([blob], '또나와.png', { type: 'image/png' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    download(blob, '또나와_' + c.label.replace(/[\\/:*?"<>|]/g, ' ') + '.png');
    toast('이미지 다운로드를 시작했어요.');
  } catch {
    toast('이미지를 만들지 못했어요. 문장 복사를 이용해 주세요.');
  }
};
function render() {
  const c = current();
  picker(c);
  watch(c);
  delta(c);
  $('#asked').textContent = '“' + S.q.q + '”에 서비스마다 매주 한 번씩 받은 답이에요.';
  headline(c);
  table(c);
  next(c);
  log(c);
  $('#actions').hidden = !c.used.length;
  $('.weeks').hidden = !c.used.length;
  $('.fact').hidden = !c.used.length;
  if (!c.used.length) $('#facts').open = false;
  $('#detailLink').href = c.used.length ? resultUrl(c).replace(PUBLIC, webRoot) : webRoot + Week.path(S.q);
  $('#detailLink').textContent = c.used.length > 1 ? '합친 결과 링크' : '가게별 기록 보기';
  $('#qLink').href = webRoot + Week.path(S.q);
  $('#qLink').textContent = short(S.q) + '에 나온 이름 전체 보기';
  $('#qLink').hidden = !realWeb;
  $('#detailLink').hidden = !realWeb;
}
const hand = el('section', { id: 'handoff', hidden: true });
hand.setAttribute('aria-label', '인계받은 점검표');
$('#delta').before(hand);
$('#period').textContent = period;
$('#place').replaceChildren(...D.places.map(([value, t]) => el('option', { value }, t)));
$('#kinds').replaceChildren(
  ...D.kinds.map(([k, t]) => {
    const b = btn(t, () => go(S.q.place, k), 'chip');
    b.dataset.kind = k;
    return b;
  })
);
$('#place').onchange = (e) => go(e.target.value, S.q.kind);
$('#name').oninput = (e) => {
  $('#handoff').hidden = true;
  S.name = e.target.value;
  S.saved = null;
  S.extra.clear();
  render();
};
$('#name').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.isComposing && current().used.length) jump('#card');
};
function openSelection() {
  const p = new URLSearchParams(location.hash.slice(1)),
    q = bySlug(p.get('q'));
  if (q) {
    const chosen = Again.find(q, (p.get('name') || '').slice(0, 180)).exact;
    const named = chosen?.label || p.get('name')?.slice(0, 180) || Again.top(q, 1)[0]?.label || '';
    const allowed = Week.variants(q, named, D.aliases[q.slug]).similar.map((g) => g.key);
    choose(
      q,
      named,
      p
        .getAll('add')
        .filter((k) => allowed.includes(k))
        .slice(0, 8)
    );
    if (p.has('check')) {
      if (!chosen || p.getAll('add').some((k) => !allowed.includes(k))) {
        toast('이름 표기가 이번 자료와 달라요. 점검표를 새로 요청하세요.');
        return;
      }
      receive(p);
    } else if (p.get('view') === 'log' && !$('#logbook').hidden) jump('#logbook');
    else if (chosen) jump('#card');
  } else if (book.pins.length || book.notes.length) restorePin(book.pins[0] || book.notes[0]);
  else choose(Q[0], Again.top(Q[0], 1)[0]?.label || '');
}
addEventListener('hashchange', () => {
  if (!location.hash || location.hash.startsWith('#q=')) openSelection();
});
addEventListener('storage', (e) => {
  if (e.key === Book.storageKey || !e.key) {
    ({ book, error: storeError } = Book.read(Q, D));
    render();
  }
});
openSelection();
const showFacts = () => {
  if (location.hash === '#facts') {
    $('#facts').open = true;
    $('#facts').scrollIntoView();
  }
};
$('a[href="#facts"]').onclick = (e) => {
  e.preventDefault();
  $('#facts').open = true;
  jump('#facts');
};
addEventListener('hashchange', showFacts);
showFacts();
// 저장한 단일 파일에는 정적 문서 폴더가 없다. 사용자가 눌렀을 때만 웹의 자료를 연다.
if (!realWeb) {
  for (const a of document.querySelectorAll('#facts a,#indexLinks a')) {
    const path = a.getAttribute('href');
    if (/^(questions|category|area|q|b)\//.test(path)) a.href = new URL(path, PUBLIC).href;
  }
}

// 정적 배포본 갱신. 저장한 가게·검색어나 변경 기록을 포함하지 않은 같은 주소만 확인한다.
async function checkEdition(manual = false) {
  const status = $('#freshness'),
    button = $('#refresh'),
    collected = Week.label(D.collected) + ' 수집';
  if (!realWeb) {
    status.textContent = collected + ' · 파일로 보고 있어요.';
    button.textContent = '웹에서 최신판 열기';
    button.onclick = () => window.open(appUrl(current()), '_blank', 'noopener,noreferrer');
    return;
  }
  if (button.disabled) return;
  button.disabled = true;
  button.textContent = '확인 중…';
  const controller = new AbortController(),
    slow = setTimeout(() => {
      status.textContent = '확인이 늦어지고 있어요. 저장된 기록은 계속 볼 수 있어요.';
    }, 1200);
  const limit = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(new URL('edition.json', webRoot), {
      signal: controller.signal,
      cache: 'no-store',
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!res.ok) throw Error('http');
    const raw = await res.text();
    if (raw.length > 1024) throw Error('size');
    const m = JSON.parse(raw);
    if (
      !Week.valid(m.week) ||
      new Date(m.week).getUTCDay() !== 0 ||
      m.week < lastWeek ||
      m.questions !== Q.length ||
      !Week.valid(m.collected) ||
      m.collected < m.week ||
      m.status !== 'ready'
    )
      throw Error('release');
    if (m.week > lastWeek || m.collected > D.collected) {
      status.textContent = weekName(m.week) + ' 주 새 기록이 있어요.';
      button.textContent = '새 기록 열기';
      button.onclick = () => location.assign(appUrl(current(), webRoot + '?edition=' + m.week));
    } else {
      status.textContent = collected + (manual ? ' · 최근 배포본이에요.' : '');
      button.textContent = '최신 자료 확인';
    }
  } catch (e) {
    status.textContent =
      (e.name === 'AbortError' ? '시간이 초과됐어요. ' : '새 자료를 확인하지 못했어요. ') +
      weekName(lastWeek) +
      ' 주까지의 기록을 보여 드려요.';
    button.textContent = '다시 시도';
  } finally {
    clearTimeout(slow);
    clearTimeout(limit);
    button.disabled = false;
  }
}
$('#refresh').onclick = () => checkEdition(true);
$('#freshness').setAttribute('role', 'status');
checkEdition();
addEventListener('pageshow', (e) => {
  if (e.persisted) checkEdition();
});
