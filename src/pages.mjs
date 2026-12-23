import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';

export const PUBLIC = 'https://as-ra-i.github.io/ddonawa/';
const web = (n) => readFileSync(new URL('../web/' + n, import.meta.url), 'utf8');
const { Again: A, Week: W } = runInNewContext(
  web('again.js') + '\n' + web('week.js') + '\n;({Again,Week})'
);
export const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
const count = (n) => n.toLocaleString('en-US');
const pct = (a, b) => (b ? Math.round((a * 100) / b) + '%' : '비교 불가');
const a = (href, t, cls = '') => `<a href="${esc(href)}"${cls ? ' class="' + cls + '"' : ''}>${esc(t)}</a>`;
const ul = (links) => '<ul class="links">' + links.map((l) => '<li>' + l + '</li>').join('') + '</ul>';
const row = (kind, t, m) =>
  m.length ? `<div data-kind="${kind}"><dt>${t}</dt><dd>${esc(W.list(m))}</dd></div>` : '';
const details = (s, links) => `<details><summary>${esc(s)}</summary>${ul(links)}</details>`;
const cat = (k) => 'category/' + k + '/';
const region = (p) => 'area/' + p + '/';
const namePath = (q, g) => W.path(q, g.key);
const qPath = (q) => W.path(q);
const logo = web('index.html').match(/<p class="logo">([\s\S]*?)<\/p>/)[1];
export const revision = (d) => ({
  week: d.dates.at(-1),
  collected: d.collected,
  questions: d.questions.length,
  status: 'ready',
});

export function meta({ path, title, description, image, alt }) {
  const url = PUBLIC + path,
    img = PUBLIC + image;
  return `<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="ko_KR">
<meta property="og:site_name" content="또나와">
<meta property="og:url" content="${esc(url)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:alt" content="${esc(alt)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(img)}">`;
}
function describe(d, q, g) {
  const rows = A.board(q, g.names),
    n = A.count(rows),
    diff = W.diff(rows);
  const story = W.summary(diff);
  const moves =
    row('in', '새로 나옴', diff.added) +
    row('out', '이번에 빠짐', diff.lost) +
    row('keep', '계속 나옴', diff.kept) +
    row('absent', '두 주 모두 없음', diff.absent) +
    row('unknown', '비교 불가', diff.unknown);
  const table =
    `<table><caption class="sr">서비스별 4주 언급 기록</caption><thead><tr><th scope="col">서비스</th>${d.dates
      .map((t) => '<th scope="col">' + W.fmt(t) + '</th>')
      .join('')}<th scope="col">합계</th></tr></thead><tbody>` +
    rows
      .map(
        ({ m, cells }) =>
          `<tr><th scope="row">${esc(W.service(m))}</th>${cells
            .map((s, i) => {
              const k = s === 'hit' && cells[i - 1] === 'hit' ? 'again' : s;
              return `<td><span class="mark ${k}" aria-hidden="true">${
                s === 'hit' ? '✓' : s === 'none' ? '?' : ''
              }</span><span class="sr">${
                { hit: '나옴', again: '연속 등장', miss: '안 나옴', none: '비교 불가' }[k]
              }</span></td>`;
            })
            .join('')}<td class="sum">${
            cells.every((c) => c === 'none') ? '?' : cells.filter((c) => c === 'hit').length + '주'
          }</td></tr>`
      )
      .join('') +
    '</tbody></table>';
  return { rows, n, diff, story, moves, table };
}
export function context(d) {
  const Q = A.unpack(d),
    places = new Map(d.places),
    kinds = new Map(d.kinds);
  const short = (q) => places.get(q.place) + ' ' + kinds.get(q.kind);
  const fine = (q) => W.fmt(d.dates[0]) + '부터 4주 · ' + a(W.source(q), '출처 GenRank.com');
  const dates = W.label(d.dates[0]) + '부터 4주';
  const weeks = W.fmt(d.dates[2]) + ' 주와 ' + W.fmt(d.dates[3]) + ' 주';
  const dist = W.hiddenChanges(Q);
  const index =
    details(
      '업종별로 찾기',
      d.kinds.map(([k, t]) => a(cat(k), t))
    ) +
    details(
      '지역별로 찾기',
      d.places.map(([p, t]) => a(region(p), t))
    ) +
    details(
      '질문별로 찾기',
      Q.map((q) => a(qPath(q), short(q)))
    );
  const name = '또나와 | 가게 정보를 바꾼 뒤, AI 답에서 다시 확인할 곳';
  const home = {
    path: '',
    title: name,
    description: `${Q.length}개 지역·업종 질문에서 지난주와 달라진 AI 답을 찾아요. 영업시간이나 주소를 바꾼 날짜를 기록하고, 다시 확인할 곳만 골라 넘겨요.`,
    image: 'og.jpg',
    alt: '또나와 · 가게 정보를 바꿨다면, AI 답도 확인하세요',
    heading: '가게 정보를 바꿨다면, AI 답도 확인하세요',
    sub: '이번 주에 달라진 이름을 찾고, 다시 점검할 곳만 넘겨요.',
  };
  const first = Q[0],
    g = A.top(first, 1)[0],
    res = describe(d, first, g);
  let example;
  for (const q of Q) {
    const hit = A.top(q, Infinity).find((x) => {
      const r = W.diff(A.board(q, x.names));
      return !r.unknown.length && r.added.length && r.before === r.after;
    });
    if (hit) {
      example = { q, g: hit, diff: W.diff(A.board(q, hit.names)) };
      break;
    }
  }
  const fill = {
    HEAD: meta(home),
    SHIFT: pct(dist.changed, dist.same),
    SAME: count(dist.same),
    CHANGED: count(dist.changed),
    FULL: dist.complete,
    FORE: W.fmt(d.dates[2]),
    LAST: W.fmt(d.dates[3]),
    DATESHORT: W.fmt(d.dates[0]),
    PLACE: d.places.map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join(''),
    KINDSHTML: d.kinds.map(([k, v]) => a(cat(k), v, 'chip')).join(''),
    NAME: esc(g.label),
    LINKS: index,
    BRANDURL: namePath(first, g),
    QUESTIONURL: qPath(first),
    ORIGIN: W.source(first),
    RANKED: A.top(first, 8)
      .map((t) => `<li>${a(namePath(first, t), t.label + ' · ' + t.hits + '회')}</li>`)
      .join(''),
    DELTADATES: esc(short(first) + ' · ' + weeks + ' 비교'),
    DELTATITLE: esc(res.story),
    DELTAROWS: res.moves,
    ASKED: esc('“' + first.q + '”에 서비스마다 매주 한 번씩 받은 답이에요.'),
    SUMMARY: `<p class="big">답 ${res.n.asked}개 중 <strong>${res.n.hits}개</strong>에 나왔어요</p>`,
    TABLE: res.table,
    INDEX: 'questions/',
    EXAMPLE: example
      ? esc(
          `${short(example.q)} ‘${example.g.label}’는 두 주 모두 ${
            example.diff.after
          }개 서비스에 나왔어요. 새로 나온 곳은 ${W.list(example.diff.added)}, 빠진 곳은 ${W.list(
            example.diff.lost
          )}예요.`
        )
      : '두 주의 구성을 직접 비교해 보세요.',
    EXAMPLEURL: example ? namePath(example.q, example.g) : qPath(first),
  };
  return { d, Q, places, kinds, dist, short, dates, weeks, fine, home, fill };
}
export function* pages(ctx) {
  const { d, Q, places, kinds, short, dates, weeks, fine, home, dist } = ctx;
  yield home;
  const from = (q, root, g) =>
    root + '#' + new URLSearchParams({ q: q.slug, ...(g ? { name: g.label } : {}) });
  const sourcePage = (q) => a(W.source(q), '출처 GenRank.com · 질문 보기');
  const caption = `${dates} · ${d.models.length}개 서비스 · 주 1회`;
  const intro = (h, t) => `<h1>${esc(h)}</h1><p class="lead">${esc(t)}</p>`;
  const qList = (qs, root) =>
    `<ul>${qs
      .map(
        (q) =>
          `<li><p class="lead">${a(root + qPath(q), q.q)}</p><p class="hint">${esc(
            fineDate()
          )} · ${sourcePage(q)}</p></li>`
      )
      .join('')}</ul>`;
  const fineDate = () => W.fmt(d.dates[0]) + '부터 4주';
  const make = (path, title, description, heading, sub, body, crumbs) => {
    const root = '../'.repeat(path.split('/').length - 1);
    const props = {
      path,
      title: title + ' | 또나와',
      description,
      image: path + 'og.jpg',
      alt: heading + ' · ' + sub,
      heading,
      sub,
    };
    const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="referrer" content="no-referrer"><meta name="color-scheme" content="light dark"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'">${meta(
      props
    )}<link rel="stylesheet" href="${root}assets/style.css"></head>
<body><header class="bar"><a class="logo" href="${root}">${logo}</a><nav>${
      a(root, '가게 점검') + a(root + 'questions/', '질문 찾기')
    }</nav></header>
<main class="page"><nav aria-label="현재 위치"><ol class="crumbs">${crumbs
      .map((c) => '<li>' + c + '</li>')
      .join('')}</ol></nav>${body}</main>
<footer><p>${W.label(d.collected)} 수집 · 출처 ${a(
      'https://www.genrank.com/ko-kr/methodology',
      'GenRank.com'
    )} API</p><p>서비스별 주 1회 표본이에요. 같은 질문도 답이 달라질 수 있어요. 가게의 품질이나 매출을 나타내지 않아요.</p></footer></body></html>`;
    return { ...props, html };
  };
  const iTitle = `지역과 업종으로 찾는 AI 질문 ${Q.length}개`;
  const story = `${weeks}, ${dist.complete}개 질문에서 언급 수가 두 주 모두 같은 ${count(
    dist.same
  )}건을 대조했어요. 그중 ${count(dist.changed)}건은 서비스 구성이 달라졌어요.`;
  yield make(
    'questions/',
    iTitle,
    story,
    iTitle,
    caption,
    intro(iTitle, story) +
      '<p class="hint">각 질문에서 6개 서비스 모두 두 주에 이름 목록이 있고, 양쪽에서 한 번 이상 나온 이름을 한 건으로 세요. 질문별로 따로 비교해요.</p>' +
      '<h2>업종별로 찾기</h2>' +
      ul(d.kinds.map(([k, t]) => a('../' + cat(k), t))) +
      '<h2>지역별로 찾기</h2>' +
      ul(d.places.map(([k, t]) => a('../' + region(k), t))) +
      '<h2>질문별 근거</h2>' +
      qList(Q, '../'),
    [a('../', '또나와'), '전체 질문']
  );
  for (const [isCat, items] of [
    [true, d.kinds],
    [false, d.places],
  ]) {
    for (const [id, label] of items) {
      const qs = Q.filter((q) => (isCat ? q.kind === id : q.place === id));
      const path = isCat ? cat(id) : region(id);
      const text = `${label} · ${isCat ? '지역' : '업종'}별 AI 답변`;
      const summary = `${label}에 관한 질문 ${qs.length}개를 ${dates} 동안 비교했어요. 한 주 전과 달라진 서비스와 가게 이름을 확인해 보세요.`;
      yield make(path, text, summary, text, caption, intro(text, summary) + qList(qs, '../../'), [
        a('../../questions/', '전체 질문'),
        esc(label),
      ]);
    }
  }
  for (const q of Q) {
    const title = short(q) + ' · ' + q.q;
    const groups = A.top(q, Infinity);
    const stats = W.hiddenChanges([q]);
    const info = stats.same
      ? `${weeks}에 서비스 수가 같은 ${stats.same}개 이름 중 ${stats.changed}개는 서비스가 달라졌어요.`
      : stats.complete
      ? '두 주 모두 서비스 수가 같은 이름은 없었어요.'
      : '일부 서비스는 두 주의 이름 목록이 모두 있지 않아 전체 비교에서 뺐어요.';
    const crumbs = [
      a('../../' + region(q.place), places.get(q.place)),
      a('../../' + cat(q.kind), kinds.get(q.kind)),
    ];
    const summary = `${caption}. ${info}`;
    const content =
      intro(q.q, summary) +
      a(from(q, '../../'), '내 가게 점검표 열기', 'btn') +
      '<h2>답에 나온 이름 ' +
      groups.length +
      '개</h2><p>' +
      fine(q) +
      '</p><p class="hint">이름을 누르면 어떤 서비스에서 달라졌는지 볼 수 있어요. 한 칸은 한 주에 이름을 언급한 서비스 수예요. 물음표는 이름 목록이 없는 서비스가 있다는 뜻이에요.</p>' +
      '<table><caption class="sr">주마다 언급한 서비스 수</caption><thead><tr><th scope="col">이름</th>' +
      d.dates.map((w) => '<th scope="col">' + W.fmt(w) + '</th>').join('') +
      '</tr></thead><tbody>' +
      groups
        .map((g) => {
          const rows = A.board(q, g.names);
          return (
            '<tr><th scope="row">' +
            a('../../' + namePath(q, g), g.label) +
            '</th>' +
            d.dates
              .map((_, i) => {
                const known = rows.filter((r) => r.cells[i] !== 'none');
                return (
                  '<td>' +
                  (known.length ? known.filter((r) => r.cells[i] === 'hit').length : '') +
                  (known.length === rows.length ? '' : '?') +
                  '</td>'
                );
              })
              .join('') +
            '</tr>'
          );
        })
        .join('') +
      '</tbody></table><h2>이 지역 다른 질문</h2>' +
      ul(
        Q.filter((x) => x !== q && x.place === q.place).map((x) =>
          a('../../' + qPath(x), kinds.get(x.kind))
        )
      ) +
      '<h2>다른 지역의 같은 업종</h2>' +
      ul(
        Q.filter((x) => x !== q && x.kind === q.kind).map((x) =>
          a('../../' + qPath(x), places.get(x.place))
        )
      );
    yield make(qPath(q), title, short(q) + ' · ' + summary, q.q, caption, content, crumbs);
    for (const g of groups) {
      const brand = g.label,
        root = '../../../',
        r = describe(d, q, g);
      const title = brand + ' · ' + short(q) + '의 4주 AI 기록';
      const summary = `${short(q)} · ${brand}. ${dates} 동안 답 ${r.n.asked}개 중 ${
        r.n.hits
      }개에 나왔어요. ${weeks}, ${r.story}.`;
      const n = r.n,
        first = W.queue(r.rows)[0];
      const todo = first
        ? W.service(first.m) + '부터 영업시간과 주소가 맞는지 직접 확인해 보세요.'
        : '이번 주에 확인한 답에서는 이 표기를 찾지 못했어요. 띄어쓰기와 지점명을 확인해 보세요.';
      const body =
        intro(brand, `“${q.q}” · ${weeks}`) +
        '<section class="delta" aria-label="최근 두 주"><h2>' +
        esc(r.story) +
        '</h2><dl id="deltaRows">' +
        r.moves +
        '</dl><p class="act">' +
        esc(todo) +
        '</p><p>' +
        sourcePage(q) +
        '</p></section>' +
        a(from(q, root, g), brand + ' 점검표 열기', 'btn') +
        `<h2>답 ${n.asked}개 중 ${n.hits}개에 나왔어요</h2><p>${esc(
          caption
        )}</p><p class="hint">체크는 등장, 선은 연속 등장, 빈 고리는 이름 없음, 물음표는 자료 없음이에요.</p>${
          r.table
        }` +
        `<p class="hint">${fine(q)} · 측정 방식 ${esc(d.versions.join(' → '))}</p>` +
        (n.chances
          ? `<p>같은 서비스의 다음 주 답을 비교할 수 있던 ${n.chances}회 중 ${n.again}회에 다시 나왔어요.</p>`
          : '') +
        '<p class="hint">답에서 뽑은 이름이에요. 동명 가게와 지점은 원문에서 확인해 주세요. 표기가 다르면 나뉠 수 있어요.</p>' +
        '<h2>같은 질문의 다른 이름</h2>' +
        ul(
          groups
            .filter((x) => x !== g)
            .slice(0, 4)
            .map((x) => a(root + namePath(q, x), x.label))
        ) +
        a(root + qPath(q), '이 질문에 나온 이름 전체 보기');
      yield make(namePath(q, g), title, summary, brand, short(q) + ' · ' + weeks + ' · ' + r.story, body, [
        a(root + region(q.place), places.get(q.place)),
        a(root + cat(q.kind), kinds.get(q.kind)),
        a(root + qPath(q), '질문 보기'),
      ]);
    }
  }
}
