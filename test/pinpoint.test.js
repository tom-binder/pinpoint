import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { parsePrefix, canonicalType, canonicalStatus, customType, normalizeType, typeCode, nameOf, displayName, parseBem, textTokens } from '../src/schema.js';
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

test('notes: default file next to the store, --notes elsewhere, no silent overwrite', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
  const srv = createServer({ dir, store: path.join(dir, 'c.json') });
  const port = await listen(srv);
  try {
    let r = JSON.parse((await get(port, '/__pinpoint/api/notes')).body);
    assert.equal(r.text, '');
    r = JSON.parse((await get(port, '/__pinpoint/api/notes', { method: 'PUT', body: { text: '- Idee A\n', base: r.version } })).body);
    assert.equal(fs.readFileSync(path.join(dir, 'c.notes.md'), 'utf8'), '- Idee A\n');
    fs.appendFileSync(path.join(dir, 'c.notes.md'), '- vom Agenten\n'); // someone else writes in between
    const stale = await get(port, '/__pinpoint/api/notes', { method: 'PUT', body: { text: '- Idee A\n- Idee B\n', base: r.version } });
    assert.equal(stale.status, 409);
    const cur = JSON.parse(stale.body);
    assert.equal(cur.text, '- Idee A\n- vom Agenten\n');
    assert.equal(fs.readFileSync(path.join(dir, 'c.notes.md'), 'utf8'), cur.text);
    const ok = await get(port, '/__pinpoint/api/notes', { method: 'PUT', body: { text: cur.text + '- Idee B\n', base: cur.version } });
    assert.equal(ok.status, 200);
  } finally { srv.close(); }
  const inbox = path.join(dir, 'feedback', 'inbox.md');
  const srv2 = createServer({ dir, store: path.join(dir, 'c.json'), notes: inbox });
  const port2 = await listen(srv2);
  try {
    const r = JSON.parse((await get(port2, '/__pinpoint/api/notes')).body);
    await get(port2, '/__pinpoint/api/notes', { method: 'PUT', body: { text: '# Inbox\n', base: r.version } });
    assert.equal(fs.readFileSync(inbox, 'utf8'), '# Inbox\n');
  } finally { srv2.close(); }
});

test('one comment on several elements: target.also is kept, cleaned and exported', () => {
  const s = emptyStore();
  const c = createComment(s, { text: 'D: gleicher Abstand', target: { kind: 'element', route: '/', selector: 'h1', tag: 'h1', also: [{ selector: 'h2', tag: 'h2', label: 'Sub', evil: 1 }, { tag: 'p' }, null] } });
  assert.deepEqual(c.target.also, [{ selector: 'h2', tag: 'h2', label: 'Sub' }]);
  assert.equal(createComment(s, { text: 'x', target: { kind: 'screen', route: '/', also: [{ selector: 'h2' }] } }).target.also, undefined);
  const md = renderMarkdown(s, { lang: 'de' });
  assert.match(md, /\+ 1 weitere/);
  assert.match(md, /\*\*Außerdem:\*\* h2 Sub \(`h2`\)/);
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

test('drafts: hidden from agents until the round is sent', async () => {
  const { sendRound, isDraft, writeAgent, agentView, agentPathFor } = await import('../src/store.js');
  const s = emptyStore();
  const a = createComment(s, { text: 'D: a', draft: true });
  const b = createComment(s, { text: 'D: b', draft: true });
  const c = createComment(s, { text: 'D: c' });
  assert.deepEqual([isDraft(a), isDraft(c)], [true, false]);
  patchComment(a, { draft: false });
  assert.ok(!isDraft(a) && a.sentAt);
  assert.deepEqual(sendRound(s).map((x) => x.number), [b.number]);
  assert.deepEqual(sendRound(s), []);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
  const file = path.join(dir, 'reviews', 'pinpoint.json');
  assert.equal(agentView(file), null);
  writeAgent(file, { state: 'working', comment: '#7', note: 'Abstände' });
  assert.ok(agentPathFor(file).endsWith('pinpoint.agent.json'));
  const v = agentView(file);
  assert.deepEqual([v.state, v.comment, v.note, v.stale], ['working', 7, 'Abstände', false]);
  assert.equal(writeAgent(file, { connected: true }).note, 'Abstände'); // heartbeat keeps the state
  assert.equal(writeAgent(file, { state: 'idle' }).comment, undefined);
  assert.equal(agentView(file, Date.now() + 11 * 60 * 1000).stale, true);
  assert.throws(() => writeAgent(file, { state: 'sleeping' }), /Unknown agent state/);
});

test('drafts: an agent reply or another status ends the draft', () => {
  const s = emptyStore();
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((x) => createComment(s, { text: `D: ${x}`, draft: true }));
  addReply(a, { text: 'done', origin: 'ai', status: 'implemented' });
  addReply(b, { text: 'seen', origin: 'ai' });
  setStatus(c, 'resolved', { human: true });
  addReply(d, { text: 'a note to myself' });
  assert.deepEqual([a, b, c, d].map((x) => [!!x.draft, !!x.sentAt]), [[false, true], [false, true], [false, true], [true, false]]);

  // stores written before this rule are healed when read; open drafts stay drafts
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pp-')), 'c.json');
  a.draft = true; delete a.sentAt;
  writeStore(file, s);
  const [a2, , , d2] = readStore(file).comments;
  assert.deepEqual([a2.draft, a2.sentAt, d2.draft], [undefined, a.updatedAt, true]);
});

test('api: round sends drafts, agent status rides along with the comments', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
  const store = path.join(dir, 'c.json');
  const srv = createServer({ dir, store });
  const port = await listen(srv);
  try {
    await get(port, '/__pinpoint/api/comments', { method: 'POST', body: { text: 'D: eins', draft: true } });
    await get(port, '/__pinpoint/api/comments', { method: 'POST', body: { text: 'D: zwei', draft: true } });
    assert.equal(readStore(store).comments.filter((c) => c.draft).length, 2);
    const r = await get(port, '/__pinpoint/api/round', { method: 'POST' });
    assert.deepEqual(JSON.parse(r.body).sent, [1, 2]);
    assert.equal(readStore(store).comments.filter((c) => c.draft).length, 0);
    await get(port, '/__pinpoint/api/agent', { method: 'PUT', body: { state: 'working', comment: 2 } });
    const all = JSON.parse((await get(port, '/__pinpoint/api/comments')).body);
    assert.deepEqual([all.agent.state, all.agent.comment], ['working', 2]);
  } finally { srv.close(); }
});

test('cli: list leaves drafts out, send sends them, agent reports', async () => {
  const { execFileSync } = await import('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
  const store = path.join(dir, 'c.json');
  const s = emptyStore();
  createComment(s, { text: 'D: Entwurf eins', draft: true });
  writeStore(store, s);
  const bin = new URL('../bin/pinpoint.js', import.meta.url).pathname;
  const run = (...a) => execFileSync('node', [bin, ...a, '--store', store]).toString();
  assert.doesNotMatch(run('list'), /Entwurf eins/);
  assert.match(run('list', '--drafts'), /Entwurf eins/);
  assert.match(run('send'), /sent #1/);
  assert.match(run('list'), /Entwurf eins/);
  assert.match(run('agent', 'working', '1', 'Passe', 'Abstände', 'an'), /agent working #1 · Passe Abstände an/);
});

test('channel: speaks MCP over stdio, pushes sent rounds and designer replies, tools answer', async () => {
  const { spawn } = await import('node:child_process');
  const { sendRound } = await import('../src/store.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
  const store = path.join(dir, 'c.json');
  const s = emptyStore();
  createComment(s, { text: 'D: wartet schon' });
  createComment(s, { text: 'C: Entwurf', draft: true });
  writeStore(store, s);
  const bin = new URL('../bin/pinpoint.js', import.meta.url).pathname;
  const child = spawn('node', [bin, 'channel', '--store', store], { stdio: ['pipe', 'pipe', 'inherit'] });
  const msgs = [];
  let buf = '';
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { msgs.push(JSON.parse(buf.slice(0, i))); buf = buf.slice(i + 1); } });
  const send = (m) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
  const waitFor = async (pred, ms = 6000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { const m = msgs.find(pred); if (m) return m; await new Promise((r) => setTimeout(r, 50)); }
    throw new Error('timeout waiting for message; got ' + JSON.stringify(msgs));
  };
  const channel = (kind) => (m) => m.method === 'notifications/claude/channel' && m.params.meta.kind === kind;
  try {
    send({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } } });
    const init = await waitFor((m) => m.id === 1);
    assert.deepEqual(init.result.capabilities.experimental, { 'claude/channel': {} });
    assert.match(init.result.instructions, /pinpoint_reply/);
    send({ method: 'notifications/initialized' });
    const pend = await waitFor(channel('pending'));
    assert.equal(pend.params.meta.comments, '1');
    assert.doesNotMatch(pend.params.content, /Entwurf/);

    const s2 = readStore(store); sendRound(s2); writeStore(store, s2);
    const round = await waitFor(channel('round'));
    assert.equal(round.params.meta.comments, '2');
    assert.match(round.params.content, /Entwurf/);

    send({ id: 2, method: 'tools/call', params: { name: 'pinpoint_reply', arguments: { number: 2, text: 'Kürzer oder länger?', status: 'question' } } });
    assert.match((await waitFor((m) => m.id === 2)).result.content[0].text, /#2 → question/);
    assert.equal(JSON.parse(fs.readFileSync(store.replace(/\.json$/, '.agent.json'), 'utf8')).state, 'waiting');

    const s3 = readStore(store); addReply(s3.comments[1], { text: 'Kürzer', origin: 'human' }); writeStore(store, s3);
    const reply = await waitFor(channel('reply'));
    assert.equal(reply.params.meta.comments, '2');
    assert.ok(!msgs.some((m) => channel('reply')(m) && m !== reply), 'own AI reply must not echo back');

    send({ id: 3, method: 'tools/call', params: { name: 'pinpoint_status', arguments: { number: 1, status: 'resolved' } } });
    assert.equal((await waitFor((m) => m.id === 3)).result.isError, true);
    send({ id: 4, method: 'tools/list' });
    assert.deepEqual((await waitFor((m) => m.id === 4)).result.tools.map((t) => t.name), ['pinpoint_list', 'pinpoint_reply', 'pinpoint_status', 'pinpoint_agent', 'pinpoint_start', 'pinpoint_stop', 'pinpoint_server']);
  } finally {
    child.stdin.end();
    await new Promise((r) => child.on('close', r));
  }
  assert.equal(JSON.parse(fs.readFileSync(store.replace(/\.json$/, '.agent.json'), 'utf8')).connected, false);
});

test('element names: data attributes before BEM, components as path', () => {
  const el = (attrs, parentElement = null) => ({ parentElement, getAttribute: (k) => attrs[k] ?? null });
  const blocks = new Set(['product-card', 'grid']);
  const grid = el({ class: 'grid mt-4' });
  const card = el({ class: 'grid__item product-card' }, grid);
  const price = el({ class: 'text-sm product-card__price product-card__price--sale' }, el({ class: 'product-card__body' }, card));
  assert.deepEqual(nameOf(price, blocks), { name: 'product-card__price', path: ['grid', 'product-card'] });
  assert.equal(displayName(nameOf(price, blocks)), 'product-card › price');
  assert.equal(displayName(nameOf(price, blocks), { full: true }), 'grid › product-card › price');
  assert.deepEqual(nameOf(el({ class: 'x__y', 'data-testid': 'buy', 'data-ux': 'Buy' }, card), blocks), { name: 'Buy', path: ['grid', 'product-card'] });
  assert.equal(displayName({ role: 'Button', label: '"Book"', ...nameOf(el({}, card), blocks) }), 'product-card › Button "Book"');
  assert.deepEqual(nameOf(el({ class: 'mt-4 flex' })), {});
  assert.equal(displayName({ role: 'Button', label: '"Book"' }), 'Button "Book"');
  for (const c of ['Card_title__3xK1a', 'Button__Styled-sc-1abc-0', '-mt-2', '__x']) assert.equal(parseBem(c), null, c);
});

test('element name and path are stored, cleaned and exported', () => {
  const s = emptyStore();
  const target = { kind: 'element', route: '/', selector: 'b', role: 'Text', label: 'x', name: 'card__price', path: ['card', 3, ''], also: [{ selector: 'i', name: 7, path: 'no' }] };
  const c = createComment(s, { text: 'D: x', target });
  assert.deepEqual([c.target.name, c.target.path], ['card__price', ['card']]);
  assert.deepEqual(c.target.also, [{ selector: 'i' }]);
  assert.match(renderMarkdown(s), /\*\*Name:\*\* `card__price` in `card`/);
});

test('text tokens: colours, element names, comment numbers, plain text', () => {
  const only = (s, n) => textTokens(s, n).filter((x) => x.t !== 'text').map((x) => `${x.t} ${x.v}`);
  assert.deepEqual(only('#1e40af statt #FFF, #card__title größer'), ['color #1e40af', 'color #FFF', 'ref #card__title']);
  assert.deepEqual(only('rgb(1, 2, 3) oklch(62% 0.19 259 / 50%)'), ['color rgb(1, 2, 3)', 'color oklch(62% 0.19 259 / 50%)']);
  assert.deepEqual(only('wie #123 und #12', (n) => n === 123), []);
  assert.deepEqual(only('#123'), ['color #123']);
  assert.deepEqual(only('https://x.de/#top a.html#top &#39; rgb(1;x:url(y))'), []);
  assert.equal(textTokens('a #fff b').map((x) => x.v).join(''), 'a #fff b');
});

test('images: upload, attach, serve, export, delete; only real images', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pinpoint-'));
  const store = path.join(dir, 'pinpoint.json');
  const server = createServer({ dir, store });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const at = `http://127.0.0.1:${server.address().port}/__pinpoint`;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const up = (body, type = 'image/png') => fetch(`${at}/api/assets`, { method: 'POST', headers: { 'Content-Type': type }, body });
  try {
    assert.equal((await up('<svg onload="x"/>', 'image/svg+xml')).status, 415);
    assert.equal((await up(png, 'text/plain')).status, 415);
    assert.equal((await up(Buffer.alloc(5 * 1024 * 1024 + 1))).status, 413);
    const { file } = await (await up(png)).json();
    assert.match(file, /^pinpoint\.assets\/a-.*\.png$/);
    assert.match(fs.readFileSync(path.join(dir, 'pinpoint.assets/.gitignore'), 'utf8'), /^\*$/m);
    const post = async (url, body) => (await fetch(url, { method: 'POST', body: JSON.stringify(body) })).json();
    const c = await post(`${at}/api/comments`, { text: '', attachments: [{ file, w: 1, h: 1, kind: 'capture' }, { file: '../../etc/passwd' }] });
    assert.deepEqual(c.attachments, [{ file, w: 1, h: 1, kind: 'capture' }]);
    const reply = (await (await up(png)).json()).file;
    await post(`${at}/api/comments/1/replies`, { text: 'so', attachments: [{ file: reply }] });
    const got = await fetch(`${at}/assets/${path.basename(file)}`);
    assert.deepEqual([got.status, got.headers.get('content-type')], [200, 'image/png']);
    assert.equal((await fetch(`${at}/assets/..%2Fpinpoint.json`)).status, 404);
    assert.ok(fs.readFileSync(path.join(dir, 'pinpoint.md'), 'utf8').includes(`![Image 1](<${file}>)`));
    assert.ok(renderMarkdown(readStore(store), { base: dir }).includes(`> ![Image 1](<${dir}/${reply}>)`));
    await fetch(`${at}/api/comments/1`, { method: 'DELETE' });
    assert.deepEqual(fs.readdirSync(path.join(dir, 'pinpoint.assets')), ['.gitignore']);
    assert.match(await (await fetch(`${at}/color.js`)).text(), /MIT License[\s\S]*HexBase/);
  } finally { server.close(); }
});
