import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { parsePrefix, canonicalType, canonicalStatus, customType, normalizeType, typeCode } from '../src/schema.js';
import { emptyStore, createComment, setStatus, addReply, readStore, writeStore, mdPathFor, customTypes, patchComment } from '../src/store.js';
import { renderMarkdown } from '../src/markdown.js';
import { createServer } from '../src/server.js';

test('prefix forms and aliases', () => {
  assert.deepEqual([parsePrefix('D: größer').type, parsePrefix('D: größer').rest], ['design', 'größer']);
  assert.equal(parsePrefix('d!: x').blocker, true);
  assert.equal(parsePrefix('ux!: x').type, 'design');
  assert.equal(parsePrefix('content: x').type, 'content');
  assert.equal(parsePrefix('Frage: warum?').type, 'question');
  assert.equal(parsePrefix('?: warum').type, 'question');
  const ai = parsePrefix('[AI-L!] R10-009 · Bühne');
  assert.deepEqual([ai.type, ai.blocker, ai.origin], ['logic', true, 'ai']);
  assert.equal(parsePrefix('[KI-C] x').origin, 'ai');
  assert.equal(parsePrefix('[D!] old').blocker, true);
  assert.equal(parsePrefix('E-Mail: bitte prüfen').type, null);
  assert.equal(parsePrefix('Da: steht was').type, null);
  assert.equal(parsePrefix('Bitte größer').type, null);
  assert.equal(canonicalType('E'), 'decision');
  assert.equal(canonicalStatus('umgesetzt'), 'implemented');
  assert.equal(canonicalStatus('erledigt'), 'resolved');
});

test('store: create, agent cannot resolve, human can, reply reopens question', () => {
  const s = emptyStore();
  const c = createComment(s, { text: 'C!: Text kürzen', target: { kind: 'element', route: '/', selector: 'h1', tag: 'h1' } });
  assert.equal(c.number, 1);
  assert.equal(c.type, 'content');
  assert.equal(c.blocker, true);
  assert.equal(c.text, 'Text kürzen');
  assert.throws(() => setStatus(c, 'resolved'), /Only a human/);
  setStatus(c, 'question');
  addReply(c, { text: 'Kürzer so?', origin: 'human' });
  assert.equal(c.status, 'open');
  addReply(c, { text: 'Umgesetzt', origin: 'ai', status: 'implemented' });
  assert.equal(c.status, 'implemented');
  setStatus(c, 'resolved', { human: true });
  assert.equal(c.status, 'resolved');
  assert.equal(createComment(s, { text: 'x' }).number, 2);
  assert.throws(() => createComment(s, { text: '  ' }), /empty/);
});

test('custom types: any short word, built-in aliases win, prefixes only once known', () => {
  assert.equal(customType('Perf'), 'perf');
  assert.equal(customType('dark mode'), 'dark-mode');
  assert.equal(customType('D'), null);
  assert.equal(customType('gestaltung'), null);
  assert.equal(customType('2fa'), null);
  assert.equal(customType('x'.repeat(25)), null);
  assert.equal(normalizeType('ux'), 'design');
  assert.equal(normalizeType('seo'), 'seo');
  assert.equal(typeCode('seo'), 'seo');
  assert.equal(parsePrefix('perf: zu langsam').type, null);
  assert.deepEqual([parsePrefix('perf!: zu langsam', ['perf']).type, parsePrefix('perf!: zu langsam', ['perf']).blocker], ['perf', true]);
  assert.equal(parsePrefix('[AI-perf] x', ['perf']).origin, 'ai');
  assert.equal(parsePrefix('E-Mail: x', ['perf']).type, null);

  const s = emptyStore();
  const a = createComment(s, { text: 'perf: Bild 2 MB', type: 'perf' });
  assert.deepEqual([a.type, a.text], ['perf', 'Bild 2 MB']);
  const b = createComment(s, { text: 'PERF!: noch eins' });
  assert.deepEqual([b.type, b.blocker, b.text], ['perf', true, 'noch eins']);
  assert.equal(createComment(s, { text: 'seo: x' }).type, 'design');
  assert.deepEqual(customTypes(s), ['perf']);
  patchComment(b, { type: 'Brand' });
  assert.equal(b.type, 'brand');
  const md = renderMarkdown(s, { lang: 'en' });
  assert.match(md, /## #1 `perf:` perf – Open/);
  assert.match(md, /`brand!:`/);
});

test('markdown export has the table and sections', () => {
  const s = emptyStore();
  createComment(s, { text: '[AI-D] Abstand', target: { kind: 'element', route: '/a', role: 'Button', label: '„Senden“', selector: 'button' } });
  const md = renderMarkdown(s, { lang: 'de' });
  assert.match(md, /\| # \| ID \| Präfix \| Typ \| Status/);
  assert.match(md, /`\[AI-D\]`/);
  assert.match(md, /## #1 `\[AI-D\]` Design – Offen/);
});

test('markdown export links each comment to its page (deep link keeps the query)', () => {
  const s = emptyStore();
  createComment(s, { text: 'D: x', target: { kind: 'element', url: 'http://localhost:4400/pattern/a?platform=ios', route: '/pattern/a', pageTitle: 'Pattern [A]', selector: 'h1' } });
  createComment(s, { text: 'D: y', target: { kind: 'screen', route: '/b' } });
  const md = renderMarkdown(s, { lang: 'en' });
  assert.match(md, /- \*\*Page:\*\* \[Pattern A\]\(http:\/\/localhost:4400\/pattern\/a\?platform=ios&pinpoint=1\)/);
  assert.equal((md.match(/\*\*Page:\*\*/g) || []).length, 1);
});

test('write/read roundtrip writes JSON + md, broken JSON fails loudly', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
  const file = path.join(dir, 'reviews', 'pinpoint.json');
  const s = emptyStore();
  createComment(s, { text: 'L: Ablauf' });
  writeStore(file, s);
  assert.equal(readStore(file).comments[0].type, 'logic');
  assert.ok(fs.existsSync(mdPathFor(file)));
  fs.writeFileSync(file, '{broken');
  assert.throws(() => readStore(file));
});

const get = (port, p, opts = {}) => new Promise((resolve, reject) => {
  const req = http.request({ port, path: p, method: opts.method || 'GET', headers: { 'content-type': 'application/json', ...(opts.headers || {}) } }, (r) => {
    let b = ''; r.on('data', (c) => (b += c)); r.on('end', () => resolve({ status: r.statusCode, headers: r.headers, body: b }));
  });
  req.on('error', reject);
  if (opts.body) req.write(JSON.stringify(opts.body));
  req.end();
});
const listen = (srv) => new Promise((r) => srv.listen(0, () => r(srv.address().port)));

test('proxy injects into HTML, passes other content, serves API', async () => {
  const target = http.createServer((req, res) => {
    if (req.url === '/') { res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': "default-src 'self'" }); res.end('<html><body><h1>Hi</h1></body></html>'); }
    else if (req.url === '/app.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end('console.log(1)'); }
    else { res.writeHead(302, { location: `http://localhost:${target.address().port}/` }); res.end(); }
  });
  const tPort = await listen(target);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
  const store = path.join(dir, 'c.json');
  const proxy = createServer({ target: `http://localhost:${tPort}`, store, lang: 'de' });
  const port = await listen(proxy);
  try {
    const html = await get(port, '/');
    assert.match(html.body, /<script type="module" src="\/__pinpoint\/client.js" data-lang="de"><\/script><\/body>/);
    assert.equal(html.headers['content-security-policy'], undefined);
    assert.equal((await get(port, '/app.js')).body, 'console.log(1)');
    assert.equal((await get(port, '/elsewhere')).headers.location, `http://localhost:${port}/`);
    assert.match((await get(port, '/__pinpoint/client.js')).body, /customElements/);
    const created = await get(port, '/__pinpoint/api/comments', { method: 'POST', body: { text: 'D: größer', target: { kind: 'element', route: '/' } } });
    assert.equal(created.status, 201);
    const id = JSON.parse(created.body).id;
    assert.equal((await get(port, `/__pinpoint/api/comments/${id}`, { method: 'PATCH', body: { status: 'resolved' } })).status, 403);
    assert.equal((await get(port, `/__pinpoint/api/comments/${id}`, { method: 'PATCH', body: { status: 'resolved' }, headers: { 'x-pinpoint-human': '1' } })).status, 200);
    assert.equal(readStore(store).comments[0].status, 'resolved');
    assert.ok(fs.readFileSync(mdPathFor(store), 'utf8').includes('Erledigt'));
  } finally { proxy.close(); target.close(); }
});

test('static mode injects into HTML files and lists folders', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
  fs.mkdirSync(path.join(dir, 'screens'));
  fs.writeFileSync(path.join(dir, 'screens', 'home.html'), '<h1>Home</h1>');
  const srv = createServer({ dir, store: path.join(dir, 'c.json') });
  const port = await listen(srv);
  try {
    assert.match((await get(port, '/screens/home.html')).body, /<h1>Home<\/h1><script type="module" src="\/__pinpoint\/client.js">/);
    assert.match((await get(port, '/screens/')).body, /home\.html/);
    assert.equal((await get(port, '/../etc/passwd')).status, 403);
    assert.equal((await get(port, '/%2e%2e/' + path.basename(dir) + 'x/secret')).status, 403);
  } finally { srv.close(); }
});

test('cli add creates an AI finding on an element, list exports it', async () => {
  const { execFileSync } = await import('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
  const store = path.join(dir, 'c.json');
  const bin = new URL('../bin/pinpoint.js', import.meta.url).pathname;
  execFileSync('node', [bin, 'add', '[AI-L!] Fehlerzustand fehlt', '--route', '/checkout', '--selector', 'main form', '--store', store]);
  execFileSync('node', [bin, 'add', 'Gesamteindruck zu dicht', '--route', '/', '--type', 'D', '--store', store]);
  const s = readStore(store);
  assert.deepEqual([s.comments[0].type, s.comments[0].blocker, s.comments[0].origin, s.comments[0].target.kind], ['logic', true, 'ai', 'element']);
  assert.deepEqual([s.comments[1].type, s.comments[1].target.kind], ['design', 'screen']);
  const md = execFileSync('node', [bin, 'list', '--store', store, '--lang', 'de']).toString();
  assert.match(md, /`\[AI-L!\]`/);
});

test('client does not shadow browser globals (CSS.escape is used for ids)', () => {
  const src = fs.readFileSync(new URL('../client/pinpoint.js', import.meta.url), 'utf8');
  for (const g of ['CSS', 'document', 'window', 'location', 'history', 'navigator'])
    assert.doesNotMatch(src, new RegExp(`^(const|let|var|function|class)\\s+${g}\\b`, 'm'), `top-level "${g}" shadows a browser global`);
});
