import { createServer } from 'node:http';

export function preview({ html, csp }) {
  const server = createServer((req, res) => {
    const host = '127.0.0.1:' + server.address().port;
    res.setHeader('Content-Security-Policy', csp + "; frame-ancestors 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'geolocation=(),camera=(),microphone=()');
    if (req.headers.host !== host) return res.writeHead(403).end();
    if (req.method !== 'GET' && req.method !== 'HEAD')
      return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    const path = req.url.split('?')[0];
    if (path === '/favicon.ico') return res.writeHead(204).end();
    if (path !== '/' && path !== '/index.html') return res.writeHead(404).end();
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(html),
    });
    res.end(req.method === 'HEAD' ? undefined : html);
  });
  return server;
}
