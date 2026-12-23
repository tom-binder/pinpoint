// pinpoint · local server: reverse proxy in front of any dev server (--target) or a static folder (--dir).
// Injects the overlay into HTML responses; everything else passes through unchanged (incl. WebSockets for HMR).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { handle, injectHtml } from './api.js';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4', '.webm': 'video/webm',
};

export function createServer({ target, dir, store, lang, notes, instance }) {
  if (!target === !dir) throw new Error('Give exactly one of --target <url> or --dir <folder>');
  const opts = { store, lang, notes, instance };
  const t = target ? new URL(target) : null;

  const server = http.createServer(async (req, res) => {
    if (await handle(req, res, opts)) return;
    if (t) return proxy(req, res, t, opts);
    return serveStatic(req, res, path.resolve(dir), opts);
  });

  if (t) {
    // WebSocket / HMR pass-through
    server.on('upgrade', (req, socket, head) => {
      const up = http.request({
        hostname: t.hostname, port: t.port || 80, path: req.url, method: req.method, autoSelectFamily: true,
        headers: { ...req.headers, host: t.host },
      });
      up.on('upgrade', (upRes, upSocket, upHead) => {
        const lines = [`HTTP/1.1 ${upRes.statusCode} ${upRes.statusMessage}`];
        for (let i = 0; i < upRes.rawHeaders.length; i += 2) lines.push(`${upRes.rawHeaders[i]}: ${upRes.rawHeaders[i + 1]}`);
        socket.write(lines.join('\r\n') + '\r\n\r\n');
        if (upHead?.length) socket.write(upHead);
        if (head?.length) upSocket.write(head);
        upSocket.pipe(socket).pipe(upSocket);
        upSocket.on('error', () => socket.destroy());
        socket.on('error', () => upSocket.destroy());
      });
      up.on('response', (r) => { socket.end(`HTTP/1.1 ${r.statusCode} ${r.statusMessage}\r\n\r\n`); });
      up.on('error', () => socket.destroy());
      up.end();
    });
  }
  return server;
}

function proxy(req, res, t, opts) {
  const headers = { ...req.headers, host: t.host, 'accept-encoding': 'identity' }; // plain HTML so it can be injected
  delete headers['if-none-match']; delete headers['if-modified-since']; // avoid 304 for cached, un-injected HTML
  const up = http.request({ hostname: t.hostname, port: t.port || 80, path: req.url, method: req.method, headers, autoSelectFamily: true }, (r) => {
    const h = { ...r.headers };
    if (h.location) h.location = h.location.replace(t.origin, `${/^https\b/i.test(req.headers['x-forwarded-proto'] || '') ? 'https' : 'http'}://${req.headers.host}`);
    const isHtml = /text\/html/i.test(h['content-type'] || '');
    if (!isHtml) {
      res.writeHead(r.statusCode, h);
      return r.pipe(res);
    }
    const chunks = [];
    r.on('data', (c) => chunks.push(c));
    r.on('end', () => {
      const body = injectHtml(Buffer.concat(chunks).toString('utf8'), opts);
      delete h['content-length']; delete h['content-encoding'];
      delete h['content-security-policy']; // dev only: a strict CSP would block the overlay
      h['cache-control'] = 'no-store';
      res.writeHead(r.statusCode, h);
      res.end(body);
    });
  });
  up.on('error', (e) => {
    res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`pinpoint: target ${t.origin} not reachable (${e.code || e.message}). Is the dev server running?`);
  });
  req.pipe(up);
}

function serveStatic(req, res, root, opts) {
  let rel = decodeURIComponent((req.url || '/').split('?')[0]);
  let file = path.join(root, rel);
  if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    const index = path.join(file, 'index.html');
    if (fs.existsSync(index)) file = index;
    else return listing(res, file, rel, opts);
  }
  if (!fs.existsSync(file)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  res.setHeader('Cache-Control', 'no-store');
  if (type.startsWith('text/html')) {
    res.writeHead(200, { 'Content-Type': type });
    return res.end(injectHtml(fs.readFileSync(file, 'utf8'), opts));
  }
  res.writeHead(200, { 'Content-Type': type });
  fs.createReadStream(file).pipe(res);
}

function listing(res, dirPath, rel, opts) {
  const base = rel.endsWith('/') ? rel : rel + '/';
  const items = fs.readdirSync(dirPath, { withFileTypes: true })
    .filter((d) => !d.name.startsWith('.'))
    .map((d) => `<li><a href="${base}${encodeURIComponent(d.name)}${d.isDirectory() ? '/' : ''}">${d.name}${d.isDirectory() ? '/' : ''}</a></li>`)
    .join('');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(injectHtml(`<!doctype html><meta charset="utf-8"><title>${base}</title><body style="font:16px system-ui;margin:2rem"><h1>${base}</h1><ul>${items}</ul></body>`, opts));
}
