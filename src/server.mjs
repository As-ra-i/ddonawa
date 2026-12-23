// 로컬 전용. 검사한 공개 산출물만 내보낸다. 원자료, 개인 기록, 개발 폴더에는 URL이 없다.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pack } from './analysis.mjs';
import { context, pages, revision } from './pages.mjs';

export function preview({ html, csp }, { useDist = false } = {}) {
  const root = fileURLToPath(new URL('../dist/', import.meta.url)),
    d = pack();
  let archive;
  const server = createServer((req, res) => {
    const host = '127.0.0.1:' + server.address().port;
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'geolocation=(),camera=(),microphone=()');
    if (req.headers.host !== host) return res.writeHead(403).end();
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    const send = (type, body) => {
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': Buffer.byteLength(body) });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    const path = req.url.split('?')[0];
    if (path === '/favicon.ico') return res.writeHead(204).end();
    if (path === '/' || path === '/index.html') {
      res.setHeader('Content-Security-Policy', csp + "; frame-ancestors 'none'");
      return send('text/html; charset=utf-8', useDist ? readFileSync(join(root, 'index.html')) : html);
    }
    if (path === '/edition.json') return send('application/json', JSON.stringify(revision(d)));
    if (path === '/assets/style.css')
      return send('text/css; charset=utf-8', readFileSync(new URL('../web/style.css', import.meta.url)));
    if (!archive) archive = new Map([...pages(context(d))].map((p) => ['/' + p.path, p]));
    const img = path.endsWith('/og.jpg');
    const item = archive.get(img ? path.slice(0, -6) : path);
    if (!item) return res.writeHead(404).end();
    const dir = join(root, decodeURIComponent(item.path));
    if (img) {
      const target = join(dir, 'og.jpg');
      if (!existsSync(target)) return res.writeHead(404).end();
      return send('image/jpeg', readFileSync(target));
    }
    return send('text/html; charset=utf-8', useDist ? readFileSync(join(dir, 'index.html')) : item.html);
  });
  return server;
}
