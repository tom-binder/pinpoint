// pinpoint · HTTP layer shared by the proxy, the static server and the Vite plugin.
// Routes under /__pinpoint/: client assets (client.js, schema.js, color.js), attached images and the comment API.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readStore, writeStore, createComment, findComment, addReply, patchComment, sendRound, agentView, writeAgent } from './store.js';
import { saveAsset, findAsset, removeAssets, MAX_IMAGE_BYTES } from './assets.js';
import { readNotes, writeNotes, notesPathFor } from './notes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = {
  '/__pinpoint/client.js': path.join(ROOT, 'client', 'pinpoint.js'),
  '/__pinpoint/schema.js': path.join(ROOT, 'src', 'schema.js'),
  '/__pinpoint/color.js': path.join(ROOT, 'client', 'vendor', 'vanilla-colorful.js'), // loaded when the colour picker opens
};
export const PREFIX = '/__pinpoint/';

/** Script tag injected into every HTML page. */
export function injectTag({ lang } = {}) {
  return `<script type="module" src="/__pinpoint/client.js"${lang ? ` data-lang="${lang}"` : ''}></script>`;
}

/** Insert the tag before </body> (or append). Skips pages that already contain it. */
export function injectHtml(html, opts) {
  if (html.includes('/__pinpoint/client.js')) return html;
  const tag = injectTag(opts);
  const i = html.toLowerCase().lastIndexOf('</body>');
  return i === -1 ? html + tag : html.slice(0, i) + tag + html.slice(i);
}

const notesFile = (opts) => opts.notes || notesPathFor(opts.store);

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.statusCode = status;
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'no-store');
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const s = Buffer.concat(chunks).toString('utf8');
      try { resolve(s ? JSON.parse(s) : {}); } catch { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

/** Raw body up to a limit; the rest of a too large one is read but dropped, so the client gets the answer. */
function readBinary(req, limit) {
  return new Promise((resolve, reject) => {
    let chunks = [], size = 0;
    req.on('data', (c) => { size += c.length; if (size <= limit) chunks.push(c); else chunks = []; });
    req.on('end', () => (size > limit ? reject(Object.assign(new Error('Image is larger than 5 MB'), { status: 413 })) : resolve(Buffer.concat(chunks))));
    req.on('error', reject);
  });
}

/**
 * Handle a request if it belongs to pinpoint. Returns true when handled.
 * opts: { store: path to JSON, lang: 'en'|'de' (Markdown log), notes: path to the notes file (default <store>.notes.md) }
 */
export async function handle(req, res, opts) {
  const url = (req.url || '').split('?')[0];
  if (!url.startsWith(PREFIX)) return false;

  if (ASSETS[url]) {
    send(res, 200, fs.readFileSync(ASSETS[url], 'utf8'), 'text/javascript; charset=utf-8');
    return true;
  }
  if (url === '/__pinpoint/config') {
    send(res, 200, { lang: opts.lang || null, store: path.relative(process.cwd(), opts.store), notes: path.relative(process.cwd(), notesFile(opts)) });
    return true;
  }

  if (url === '/__pinpoint/server') { // lets `pinpoint start|stop|status` recognise its own server
    send(res, 200, { instance: opts.instance || null });
    return true;
  }

  if (url.startsWith('/__pinpoint/assets/') && req.method === 'GET') {
    const a = findAsset(opts.store, url.slice('/__pinpoint/assets/'.length));
    if (!a) return send(res, 404, { error: 'Not found' }), true;
    res.writeHead(200, { 'Content-Type': a.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=31536000, immutable' });
    res.end(fs.readFileSync(a.file));
    return true;
  }

  try {
    const human = req.headers['x-pinpoint-human'] === '1';
    if (url === '/__pinpoint/api/agent') {
      if (req.method === 'GET') return send(res, 200, agentView(opts.store)), true;
      if (req.method === 'PUT') return send(res, 200, writeAgent(opts.store, await readBody(req))), true;
      return send(res, 405, { error: 'Method not allowed' }), true;
    }
    if (url === '/__pinpoint/api/notes') {
      const file = notesFile(opts);
      const where = { file: path.relative(process.cwd(), file) };
      if (req.method === 'GET') return send(res, 200, { ...readNotes(file), ...where }), true;
      if (req.method === 'PUT') {
        try { return send(res, 200, { ...writeNotes(file, await readBody(req)), ...where }), true; }
        catch (e) { if (e.status === 409) return send(res, 409, { error: e.message, ...e.current, ...where }), true; throw e; }
      }
      return send(res, 405, { error: 'Method not allowed' }), true;
    }
    if (url === '/__pinpoint/api/assets' && req.method === 'POST') {
      if (!/^image\//i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'Send the image with its image/… content type' }), true; // also keeps other sites out (CORS preflight)
      return send(res, 201, { file: saveAsset(opts.store, await readBinary(req, MAX_IMAGE_BYTES)) }), true;
    }
    if (url === '/__pinpoint/api/round' && req.method === 'POST') {
      const store = readStore(opts.store);
      const sent = sendRound(store);
      if (sent.length) writeStore(opts.store, store, { lang: opts.lang });
      return send(res, 200, { sent: sent.map((c) => c.number) }), true;
    }
    const m = url.match(/^\/__pinpoint\/api\/comments(?:\/([^/]+))?(\/replies)?$/);
    if (!m) return send(res, 404, { error: 'Not found' }), true;
    const store = readStore(opts.store);
    const save = () => writeStore(opts.store, store, { lang: opts.lang });

    if (!m[1] && req.method === 'GET') return send(res, 200, { ...store, agent: agentView(opts.store) }), true;
    if (!m[1] && req.method === 'POST') {
      const c = createComment(store, await readBody(req));
      save();
      return send(res, 201, c), true;
    }
    const c = findComment(store, decodeURIComponent(m[1]));
    if (m[2] && req.method === 'POST') {
      addReply(c, await readBody(req), { human });
      save();
      return send(res, 201, c), true;
    }
    if (req.method === 'PATCH') {
      patchComment(c, await readBody(req), { human });
      save();
      return send(res, 200, c), true;
    }
    if (req.method === 'DELETE') {
      store.comments.splice(store.comments.indexOf(c), 1);
      save();
      removeAssets(opts.store, c);
      return send(res, 200, { ok: true }), true;
    }
    send(res, 405, { error: 'Method not allowed' });
  } catch (e) {
    send(res, e.status || 500, { error: e.message });
  }
  return true;
}
