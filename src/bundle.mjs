import { createHash } from 'node:crypto';
import { Script, runInNewContext } from 'node:vm';
import { check as must } from './api.mjs';
import { readFileSync } from 'node:fs';
import { context, PUBLIC } from './pages.mjs';
import { pack } from './analysis.mjs';
const read = (file) => readFileSync(new URL('../web/' + file, import.meta.url), 'utf8');
export const digest = (value) => createHash('sha256').update(value).digest('hex');

export const serialize = (data) =>
  JSON.stringify(data)
    .replaceAll('<', '\\u003c')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
const normalize = (s) => s.replace(/\r\n?/g, '\n');
const hash = (s) => "'sha256-" + createHash('sha256').update(s).digest('base64') + "'";

function policy(scripts) {
  return [
    "default-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "connect-src 'self'",
    "object-src 'none'",
    'img-src data: blob:',
    'font-src data:',
    "style-src 'unsafe-inline'",
    'script-src ' + scripts.map(hash).join(' '),
  ].join('; ');
}

export function insert({ template, css, scripts }) {
  let page = normalize(template);
  const styles = normalize(css);
  must(!/<\/?script\b|<\/style\b|@import\b|url\(\s*['"]?https?:/i.test(styles), 'stylesheet');
  const link = /<link\b(?=[^>]*href=["'](?:\.\/)?style\.css["'])(?=[^>]*rel=["']stylesheet["'])[^>]*>/gi;
  must(
    (page.match(link) || []).length === 1 && !/\son\w+\s*=|<base\b|http-equiv=['"]refresh/i.test(page),
    'template'
  );
  page = page.replace(link, () => '<style>' + styles + '</style>');
  const content = [];
  let cursor = 0;
  const order = Object.keys(scripts);
  page = page.replace(
    /<script\b[^>]*src=["'](?:\.\/)?([\w.-]+\.js)["'][^>]*>\s*<\/script\s*>/gi,
    (_, name) => {
      must(order[cursor++] === name, 'script_order');
      if (scripts[name] === null) return '';
      const body = normalize(scripts[name]).replace(/<\/script\b/gi, (match) => '<\\/' + match.slice(2));
      new Script(body, { filename: name });
      content.push(body);
      return '<script>' + body + '</script>';
    }
  );
  must(
    cursor === order.length && (page.match(/<script\b/gi) || []).length === content.length,
    'script_count'
  );
  must(
    !/<(?:iframe|frame|embed|object|base)\b|<script\b[^>]*\bsrc\s*=|<link\b[^>]*href=['"](?!data:|https:\/\/as-ra-i\.github\.io\/ddonawa\/)/i.test(
      page
    ),
    'resource'
  );
  must(
    !/grk_[\w-]{15,}|GENRANK_API_KEY|Authorization:\s*Bearer|\/Users\/|\/private\/tmp\/|response_text/i.test(
      page
    ),
    'private'
  );
  must(/<head(?:\s[^>]*)?>/i.test(page), 'head');
  const csp = policy(content);
  const guard =
    '<meta charset="utf-8"><meta name="referrer" content="no-referrer">' +
    '<meta http-equiv="Content-Security-Policy" content="' +
    csp +
    '">';
  page = page
    .replace(/<meta\s+charset\s*=\s*["']?utf-8["']?\s*\/?>/gi, '')
    .replace(/<head(?:\s[^>]*)?>/i, (head) => head + guard);
  const bytes = Buffer.byteLength(page);
  must(bytes <= 1_000_000, 'size');
  return { html: page, csp, sha256: digest(page), bytes };
}

// 모든 질문에서, 한 주에 나온 이름이 다음 주에도 같은 AI에서 나온 횟수
export function againTotals(d) {
  const Again = runInNewContext(read('again.js') + ';Again');
  const t = { chances: 0, again: 0 };
  for (const q of Again.unpack(d))
    for (const g of Again.groups(q)) {
      const c = Again.count(Again.board(q, g.names));
      t.chances += c.chances;
      t.again += c.again;
    }
  return t;
}
const day = (d) => d.split('-').map(Number);
// 화면 글의 날짜와 수는 자료에서 채운다
export function facts(d) {
  const [y, m, dd] = day(d.dates[0]);
  const [cy, cm, cd] = day(d.collected);
  const t = againTotals(d);
  const short = (x) => `${day(x)[1]}월 ${day(x)[2]}일`;
  return {
    START: `${y}년 ${m}월 ${dd}일`,
    DATES: d.dates.map(short).join(', '),
    VERSIONS: d.dates.map((x, i) => `${short(x)} 주 ${d.versions[i]}`).join(', '),
    COLLECTED: `${cy}년 ${cm}월 ${cd}일`,
    PLACES: String(d.places.length),
    KINDS: String(d.kinds.length),
    QUESTIONS: String(d.questions.length),
    AGAIN: `${Math.round((t.again / t.chances) * 100)}%`,
    CHANCES: t.chances.toLocaleString('en-US'),
    AGAINS: t.again.toLocaleString('en-US'),
  };
}

export function build() {
  const d = pack();
  const fill = { ...facts(d), ...context(d).fill };
  const template = read('index.html').replace(/\{\{(\w+)\}\}/g, (_, k) => {
    must(k in fill, 'fact ' + k);
    return fill[k];
  });
  return insert({
    template,
    css: read('style.css'),
    scripts: {
      'data.js':
        'const PUBLIC=' + serialize(PUBLIC) + ';const D=' + serialize({ ...d, average: fill.AGAIN }) + ';',
      'again.js': read('again.js'),
      'week.js': read('week.js'),
      'book.js': read('book.js'),
      'draw.js': read('draw.js'),
      'app.js': read('app.js'),
    },
  });
}
