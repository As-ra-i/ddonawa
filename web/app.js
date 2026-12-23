const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};
const AI = {
  'Claude Haiku 5.5': 'Claude',
  'Gemini 3.5 Flash-Lite': 'Gemini',
  'GPT-6 Luna': 'ChatGPT',
  'Google AI Overviews': '구글 AI 개요',
  'Naver AI Tab': '네이버 AI탭',
  'Naver AI Briefing': '네이버 AI 브리핑',
};
const MODEL = {
  'Claude Haiku 5.5': 'Haiku 5.5',
  'Gemini 3.5 Flash-Lite': '3.5 Flash-Lite',
  'GPT-6 Luna': 'GPT-6 Luna',
};
const Q = Again.unpack(D);
const PLACE = new Map(D.places);
const KIND = new Map(D.kinds);
const short = (q) => `${PLACE.get(q.place)} ${KIND.get(q.kind)}`;
const weekName = (d) => {
  const [, m, day] = d.split('-');
  return `${+m}/${+day}`;
};
const last = (s) => s.charCodeAt(s.length - 1) - 0xac00;
const iga = (s) => (last(s) >= 0 && last(s) < 11172 && last(s) % 28 ? '이' : '가');
const S = { q: Q[0], name: '', extra: new Set() };

function current() {
  const { exact, similar } = Again.find(S.q, S.name, D.aliases[S.q.slug]);
  const picked = similar.filter((g) => S.extra.has(g.key));
  const used = [...(exact ? [exact] : []), ...picked];
  const names = used.flatMap((g) => g.names);
  const rows = Again.board(S.q, names);
  return { exact, similar, used, names, rows, n: Again.count(rows), label: exact?.label || used[0]?.label };
}
function choose(q, name) {
  S.q = q;
  S.name = name;
  S.extra.clear();
  $('#name').value = name;
  render();
}

// 표를 읽지 않아도 되도록 AI를 나온 정도로 나눠 말한다
function byAI(rows) {
  const g = { every: [], some: [], never: [] };
  for (const { m, cells } of rows) {
    const known = cells.filter((c) => c !== 'none'),
      hits = known.filter((c) => c === 'hit').length;
    if (known.length) g[!hits ? 'never' : hits === 4 ? 'every' : 'some'].push(
        ((AI[m] || m) + (hits && hits < 4 ? ` ${hits}주` : '')).replaceAll(' ', '\u00a0')
      );
  }
  const list = el('dl', { className: 'by' });
  for (const [k, t] of [
    ['every', '매주 나옴'],
    ['some', '몇 주만 나옴'],
    ['never', '안 나옴'],
  ])
    if (g[k].length) list.append(el('div', {}, el('dt', {}, t), el('dd', {}, g[k].join(', '))));
  return list;
}

const total = (rows) => rows.length * D.dates.length;
const keep = (n) => `한 번 나온 뒤 다음 주에도 나온 건 ${n.chances}번 중 ${n.again}번(${Math.round((n.again / n.chances) * 100)}%)이에요.`;
function headline({ used, n, label, similar, rows }) {
  const box = $('#headline');
  if (used.length) {
    const more = used.length > 1 ? ` 외 표기 ${used.length - 1}개` : '';
    box.replaceChildren(
      el('p', { className: 'who' }, label + more),
      el('p', { className: 'big' }, `${n.asked}번 중 `, el('strong', {}, `${n.hits}번`), ' 나왔어요'),
      el('p', { className: 'sub' }, `${total(rows)}번은 AI ${rows.length}곳 × ${D.dates.length}주예요.${n.asked < total(rows) ? ' 셀 수 없는 답은 뺐어요.' : ''}`),
      ...(n.chances ? [el('p', { className: 'keep' }, keep(n), el('span', {}, `모든 이름을 합치면 ${D.average}예요.`))] : []),
      byAI(rows)
    );
    return;
  }
  const elsewhere = S.name.trim()
    ? Q.filter((q) => q !== S.q && Again.find(q, S.name).exact).slice(0, 6)
    : [];
  box.replaceChildren(
    el('p', { className: 'who' }, S.name.trim() ? `찾는 이름: ${S.name.trim().slice(0, 60)}` : '아직 이름을 고르지 않았어요'),
    el(
      'p',
      { className: 'big' },
      S.name.trim() ? (similar.length ? '비슷한 이름이 있어요' : '4주 답에서 찾지 못했어요') : '어떤 이름을 볼까요?'
    ),
    el(
      'p',
      { className: 'sub' },
      similar.length
        ? '이름 입력 칸 아래에서 같은 곳을 눌러 주세요.'
        : S.name.trim()
        ? '다르게 적혔거나, 이 질문에서는 나오지 않았을 수 있어요.'
        : '이름을 적거나 자주 나온 이름을 눌러 보세요.'
    )
  );
  if (elsewhere.length)
    box.append(
      el(
        'div',
        { className: 'chips' },
        ...elsewhere.map((q) =>
          el('button', { type: 'button', className: 'chip', onclick: () => choose(q, S.name) }, `${short(q)}에서 보기`)
        )
      )
    );
}

// 측정 방식의 큰 버전이 바뀐 첫 주
const changed = (i) => i > 0 && S.q.weeks[i].v.split('.')[0] !== S.q.weeks[i - 1].v.split('.')[0];
const period = `${D.dates[0].replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1년 $2월 $3일')}부터 4주`;

function table({ rows, used }) {
  const box = $('#board');
  if (!used.length) return box.replaceChildren();
  const head = el('tr', {}, el('th', { scope: 'col' }, 'AI'));
  D.dates.forEach((d, i) => head.append(el('th', { scope: 'col', className: changed(i) ? 'cut' : '' }, weekName(d))));
  head.append(el('th', { scope: 'col' }, '합계'));
  const body = el('tbody');
  for (const { m, cells } of rows) {
    const tr = el('tr', {}, el('th', { scope: 'row' }, AI[m] || m, MODEL[m] ? el('small', {}, MODEL[m]) : ''));
    cells.forEach((c, i) => {
      const again = c === 'hit' && cells[i - 1] === 'hit';
      const text = again ? '또 나옴' : { hit: '나옴', miss: '안 나옴', none: '셀 수 없음' }[c];
      const mark = el('span', { className: `mark ${again ? 'again' : c}` }, again ? '또' : { hit: '✓', none: '?', miss: '' }[c]);
      mark.setAttribute('aria-hidden', 'true');
      tr.append(el('td', { className: changed(i) ? 'cut' : '' }, mark, el('span', { className: 'sr' }, text)));
    });
    tr.append(el('td', { className: 'sum' }, `${cells.filter((c) => c === 'hit').length}주`));
    body.append(tr);
  }
  const key = (cls, t, label) => {
    const mark = el('span', { className: `mark ${cls}` }, t);
    mark.setAttribute('aria-hidden', 'true');
    return el('span', {}, mark, label);
  };
  const legend = el('p', { className: 'legend' }, key('hit', '✓', '이름이 나온 주'), key('again', '또', '지난주에 이어 또 나옴'), key('miss', '', '안 나온 주'));
  if (rows.some((r) => r.cells.includes('none'))) legend.append(key('none', '?', '셀 수 없음'));
  box.replaceChildren(
    legend,
    el('table', {}, el('caption', { className: 'sr' }, 'AI별 4주 기록, 열은 각 주가 시작한 날'), el('thead', {}, head), body),
    el('p', { className: 'hint note' }, '날짜는 각 주가 시작한 날이에요. 세로선부터는 측정 방식이 바뀌었어요.')
  );
}

function next({ used, names, rows, label }) {
  const box = $('#next');
  if (!used.length) {
    box.replaceChildren();
    return;
  }
  const missed = rows.filter((r) => r.cells.at(-1) === 'miss' && r.cells.includes('hit')).map((r) => AI[r.m] || r.m);
  const src = Again.sources(S.q, names);
  const list = src.list.filter(([, n]) => n > 1).slice(0, 5);
  const link = el(
    'a',
    { href: `https://www.genrank.com/ko-kr/q/${S.q.slug}`, target: '_blank', rel: 'noopener noreferrer' },
    'GenRank에서 이 질문 보기'
  );
  box.replaceChildren(
    el('h2', {}, '다음에 해 볼 일'),
    el(
      'div',
      { className: 'todo' },
      el('h3', {}, missed.length ? '빠진 곳부터 다시 물어보기' : '다음 주에 한 번 더 보기'),
      el(
        'p',
        {},
        missed.length
          ? `전에는 나왔는데 마지막 주에 빠진 곳은 ${missed.join(', ')}예요. 같은 질문으로 직접 물어보세요.`
          : '전에 나온 곳에서는 마지막 주에도 빠지지 않았어요. 다음 주 답도 이어서 확인해 보세요.'
      ),
      el('button', { type: 'button', className: 'btn ask-again', onclick: () => copy(S.q.q, '질문을 복사했어요. AI에 붙여 넣어 보세요') }, '질문 복사'),
      link
    )
  );
  if (list.length)
    box.append(
      el(
        'div',
        { className: 'todo' },
        el('h3', {}, '답에 붙은 출처에서 우리 정보 확인하기'),
        el('p', {}, `${label}${iga(label)} 나온 답 가운데 출처가 있는 ${src.answers}개를 모았어요. 답 전체에 붙은 출처라 이 이름을 소개한 곳인지는 열어 봐야 알 수 있어요. 우리 가게가 나오면 주소와 소개가 맞는지 살펴보고, 틀렸으면 고쳐 달라고 요청하세요.`),
        el('ul', { className: 'sources' }, ...list.map(([d, n]) => el('li', {}, el('span', {}, d), el('span', {}, `답 ${n}개`))))
      )
    );
}

function picker({ exact, similar }) {
  $('#place').value = S.q.place;
  for (const b of $('#kinds').children) {
    b.setAttribute('aria-pressed', b.dataset.kind === S.q.kind);
    b.disabled = !Q.some((q) => q.place === S.q.place && q.kind === b.dataset.kind);
  }
  $('#names').replaceChildren(...Again.groups(S.q).map((g) => el('option', { value: g.label })));
  $('#variants').hidden = !similar.length;
  $('#variantChips').replaceChildren(
    ...similar.map((g) => {
      const b = el('button', { type: 'button', className: 'chip' }, g.label);
      b.setAttribute('aria-pressed', S.extra.has(g.key));
      b.onclick = () => {
        S.extra.has(g.key) ? S.extra.delete(g.key) : S.extra.add(g.key);
        render();
        [...$('#variantChips').children].find((x) => x.textContent === g.label)?.focus();
      };
      return b;
    })
  );
  $('#top').replaceChildren(
    ...Again.top(S.q, 8).map((g) => {
      const b = el('button', { type: 'button' }, el('span', {}, g.label), el('span', { className: 'times' }, `${g.hits}번`));
      b.setAttribute('aria-pressed', exact?.key === g.key);
      b.onclick = () => {
        choose(S.q, g.label);
        [...$('#top').querySelectorAll('button')].find((x) => x.firstChild.textContent === g.label)?.focus({ preventScroll: true });
        if (matchMedia('(max-width: 859px)').matches) $('#card').scrollIntoView({ block: 'start' });
      };
      return el('li', {}, b);
    })
  );
}
function render() {
  const c = current();
  picker(c);
  $('#asked').textContent =
    `“${S.q.q}”라고 AI 서비스 ${c.rows.length}곳에 매주 한 번씩 물었어요.`;
  headline(c);
  table(c);
  next(c);
  $('#actions').hidden = !c.used.length;
}

let timer;
function toast(t) {
  $('#toast').textContent = t;
  $('#toast').classList.add('on');
  clearTimeout(timer);
  timer = setTimeout(() => $('#toast').classList.remove('on'), 2200);
}
// 웹에 올렸을 때만 같은 도장판을 여는 주소를 붙인다
function link(label) {
  if (!location.protocol.startsWith('http')) return '';
  return `\n${location.href.split('#')[0]}#${new URLSearchParams({ q: S.q.slug, name: label })}`;
}
function sentence({ label, n }) {
  return `“${S.q.q}”를 AI ${Again.steadyModels(S.q).length}곳에 4주 동안 물었더니, ${label}${iga(label)} ${n.asked}번 중 ${n.hits}번 나왔어요.\n출처: GenRank.com, ${period}${link(label)}`;
}
async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    const t = el('textarea', { value: text });
    document.body.append(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    toast(ok ? done : '이 브라우저에서는 복사할 수 없어요');
  }
}
$('#copy').onclick = () => copy(sentence(current()), '문장을 복사했어요');
function draw({ label, n, rows }) {
  const W = 1080,
    H = 1350,
    c = el('canvas', { width: W, height: H }),
    g = c.getContext('2d');
  const font = (w, s) => (g.font = `${w} ${s}px -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`);
  const text = (t, x, y, color, max) => {
    g.fillStyle = color;
    g.fillText(t, x, y, max);
  };
  const red = '#d7261e';
  const dot = (x, y, r, fill, line) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    if (fill) (g.fillStyle = fill), g.fill();
    if (line) (g.strokeStyle = line), (g.lineWidth = 6), g.stroke();
  };
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  font(500, 38);
  text(`“${S.q.q}”`, 80, 130, '#5e5e63', 920);
  font(700, 60);
  text(label, 80, 225, '#1d1d1f', 920);
  font(800, 96);
  text(`${n.asked}번 중 ${n.hits}번 나왔어요`, 80, 345, red, 920);
  const x0 = 520,
    dx = 145,
    y0 = 505,
    dy = 98;
  g.textAlign = 'center';
  font(500, 32);
  D.dates.forEach((d, i) => text(weekName(d), x0 + i * dx, 440, '#5e5e63'));
  rows.forEach(({ m, cells }, r) => {
    const y = y0 + r * dy;
    g.textAlign = 'left';
    font(600, 36);
    text(AI[m] || m, 80, y + 13, '#1d1d1f', 340);
    g.textAlign = 'center';
    cells.forEach((k, i) => {
      const x = x0 + i * dx;
      if (k === 'hit' && cells[i - 1] === 'hit') {
        dot(x, y, 42, red);
        font(800, 42);
        text('또', x, y + 15, '#fff');
      } else if (k === 'hit') {
        dot(x, y, 42, red);
        font(800, 42);
        text('✓', x, y + 15, '#fff');
      }
      else if (k === 'miss') dot(x, y, 8, '#c7c7cc');
      else font(500, 36), text('?', x, y + 13, '#6e6e73');
    });
  });
  g.textAlign = 'left';
  font(800, 44);
  text('또나와', 80, 1255, red);
  font(500, 30);
  text(`AI ${rows.length}곳에 매주 한 번씩 물었어요. 또 = 지난주에 이어 또 나옴`, 80, 1150, '#5e5e63', 920);
  if (n.chances) {
    font(700, 34);
    text(`다음 주에도 또 나옴 ${Math.round((n.again / n.chances) * 100)}% · 모든 이름을 합치면 ${D.average}`, 80, 1096, '#1d1d1f', 920);
    font(500, 30);
  }
  text('자주 나왔다고 더 좋은 곳이라는 뜻은 아니에요.', 80, 1192, '#5e5e63', 920);
  if (location.protocol.startsWith('http')) text(location.host + location.pathname.replace(/(index\.html|\/)$/, ''), 80, 1300, '#5e5e63', 920);
  g.textAlign = 'right';
  font(500, 30);
  text(`출처: GenRank.com, ${period}`, W - 80, 1253, '#5e5e63');
  return c;
}
$('#save').onclick = () => {
  const c = current();
  draw(c).toBlob(async (blob) => {
    const file = new File([blob], '또나와.png', { type: 'image/png' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
      } catch (e) {
        if (e.name !== 'AbortError') toast('이미지를 공유하지 못했어요');
      }
      return;
    }
    const url = URL.createObjectURL(blob);
    el('a', { href: url, download: `또나와_${c.label.replace(/[\\/:*?"<>|]/g, ' ')}.png` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('이미지를 저장했어요');
  }, 'image/png');
};

$('#period').textContent = period;
$('#place').append(...D.places.map(([v, t]) => el('option', { value: v }, t)));
$('#kinds').append(
  ...D.kinds.map(([k, t]) => {
    const b = el('button', { type: 'button', className: 'chip' }, t);
    b.dataset.kind = k;
    b.onclick = () => go(S.q.place, k);
    return b;
  })
);
$('#place').onchange = (e) => go(e.target.value, S.q.kind);
// 공개된 질문이 없는 조합이면 그 지역의 첫 업종으로 간다
function go(place, kind) {
  const q = Q.find((x) => x.place === place && x.kind === kind) || Q.find((x) => x.place === place);
  choose(q, Again.top(q, 1)[0]?.label || '');
}
$('#name').oninput = (e) => {
  S.name = e.target.value;
  S.extra.clear();
  render();
};
// 주소에 질문과 이름이 있으면 그 도장판을 연다
function open() {
  const p = new URLSearchParams(location.hash.slice(1));
  const q = Q.find((x) => x.slug === p.get('q')) || Q[0];
  choose(q, (p.get('name') || '').slice(0, 80) || Again.top(q, 1)[0].label);
}
addEventListener('hashchange', open);
open();
