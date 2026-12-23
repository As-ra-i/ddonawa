// 모든 정적 경로를 실제 파일과 대조. 링크 대상, 잘못된 파일, 제목·그림·본문·출처 누락을 배포 전에 확인한다.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../src/bundle.mjs';
import { pack } from '../src/analysis.mjs';
import { context, pages, PUBLIC, revision } from '../src/pages.mjs';
import { check } from '../src/api.mjs';
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const read = (path, encoding = 'utf8') => readFileSync(join(root, decodeURIComponent(path)), encoding);
const d = pack(),
  ctx = context(d),
  home = build().html;
const sitemap = read('sitemap.xml'),
  mapped = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
const allowed = new Set(['.nojekyll', 'assets/style.css', 'robots.txt', 'sitemap.xml', 'edition.json']);
const rendered = JSON.parse(readFileSync(new URL('../.site-cache/rendered.json', import.meta.url)));
const images = JSON.parse(readFileSync(new URL('../.site-cache/images.json', import.meta.url)));
check(
  images.every((x) => x.hash === rendered[x.path]),
  'outdated pictures'
);
check(read('robots.txt').includes('Allow: /') && !read('robots.txt').includes('Disallow:'), 'robots');
check(JSON.stringify(revision(d)) === read('edition.json'), 'revision');
check(
  read('assets/style.css') === readFileSync(new URL('../web/style.css', import.meta.url), 'utf8'),
  'css'
);
const paths = new Set(),
  titles = new Set(),
  descriptions = new Set(),
  refs = new Map();
let size = 0,
  count = 0;
for (const p of pages(ctx)) {
  const url = PUBLIC + p.path;
  const file = p.path + 'index.html';
  const body = read(file);
  check(body === (p.html || home), 'old page ' + p.path);
  const html = body.split('<script>')[0];
  const jpg = read(p.image, null);
  const offset = jpg.indexOf(Buffer.from([255, 192]));
  check(
    offset >= 0 &&
      jpg.readUInt16BE(offset + 5) === 630 &&
      jpg.readUInt16BE(offset + 7) === 1200 &&
      jpg.readUInt16BE(jpg.length - 2) === 0xffd9,
    'jpeg'
  );
  size += jpg.length + Buffer.byteLength(body);
  check(!paths.has(url) && mapped.has(url), 'sitemap ' + url);
  check(!titles.has(p.title) && !descriptions.has(p.description), 'duplicate ' + p.path);
  titles.add(p.title);
  descriptions.add(p.description);
  paths.add(url);
  allowed.add(decodeURIComponent(file));
  allowed.add(decodeURIComponent(p.image));
  check(
    html.includes('rel="canonical" href="' + url + '"') &&
      html.includes('property="og:image" content="' + PUBLIC + p.image + '"'),
    'meta'
  );
  check(
    html.includes('<h1>') &&
      html.includes('출처') &&
      html.includes('GenRank.com') &&
      html.includes('https://www.genrank.com/ko-kr/q/'),
    'source'
  );
  check(!/noindex|response_text|grk_[\w-]{16,}|\/Users\/|\/private\/tmp\//i.test(html), 'private');
  const links = new Set();
  for (const m of html.matchAll(/<a\b[^>]* href="([^"]+)"/g)) {
    const dst = new URL(m[1].replaceAll('&amp;', '&'), url);
    if (dst.origin === 'https://www.genrank.com') continue;
    dst.hash = '';
    check(dst.href.startsWith(PUBLIC), 'unexpected destination');
    links.add(dst.href);
    count++;
  }
  refs.set(url, links);
}
check(mapped.size === paths.size, 'sitemap count');
const visited = new Set([PUBLIC]);
for (const url of visited) {
  check(paths.has(url), 'broken ' + url);
  for (const next of refs.get(url)) visited.add(next);
}
check(visited.size === paths.size, 'unreachable pages');
let files = 0;
for (const relative of readdirSync(root, { recursive: true })) {
  const stat = statSync(join(root, relative));
  if (stat.isDirectory()) continue;
  check(stat.isFile() && allowed.has(relative.normalize('NFC')), 'unexpected file ' + relative);
  files++;
}
check(files === allowed.size, 'missing file');
console.log({
  pages: paths.size,
  links: count,
  images: images.length,
  files,
  megabytes: Math.round(size / 1e6),
});
