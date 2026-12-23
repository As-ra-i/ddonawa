// 정적 배포본을 만든다. 생성하지 않은 파일을 집어넣지 않는다.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check } from '../src/api.mjs';
import { pack } from '../src/analysis.mjs';
import { context, pages, PUBLIC, revision, esc } from '../src/pages.mjs';
import { build, digest } from '../src/bundle.mjs';
const base = fileURLToPath(new URL('../dist/', import.meta.url));
const to = (path, content) => {
  const name = join(base, decodeURIComponent(path));
  check(name.startsWith(base), 'path');
  mkdirSync(dirname(name), { recursive: true });
  writeFileSync(name, content);
};
const ctx = context(pack()),
  urls = [],
  images = [],
  paths = new Set();
const template = readFileSync(new URL('../web/og.html', import.meta.url), 'utf8');
const html = build().html;
let bytes = 0;
for (const p of pages(ctx)) {
  check(!paths.has(p.path), 'duplicate');
  paths.add(p.path);
  const body = p.html || html;
  check(
    !/noindex|[{}]{2}[A-Z]{3,}[{}]{2}|\/Users\/|\/private\/tmp\/|grk_[\w-]{15,}|onerror=/i.test(body),
    'content'
  );
  to(p.path + 'index.html', body);
  bytes += Buffer.byteLength(body);
  urls.push(`<url><loc>${esc(PUBLIC + p.path)}</loc></url>`);
  const values = { TITLE: p.heading, SUB: p.sub, DATE: '출처 GenRank.com · ' + ctx.dates };
  images.push({ path: p.image, values, hash: digest(template + JSON.stringify(values)) });
}
to('assets/style.css', readFileSync(new URL('../web/style.css', import.meta.url)));
to('edition.json', JSON.stringify(revision(ctx.d)));
to(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join(
    '\n'
  )}\n</urlset>`
);
to('robots.txt', 'User-agent: *\nAllow: /\nSitemap: ' + PUBLIC + 'sitemap.xml\n');
to('.nojekyll', '');
mkdirSync(new URL('../.site-cache/', import.meta.url), { recursive: true });
writeFileSync(new URL('../.site-cache/images.json', import.meta.url), JSON.stringify(images));
console.log('정적 문서', paths.size, '개, HTML', bytes, '바이트');
