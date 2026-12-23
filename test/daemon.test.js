import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, execFile } from 'node:child_process';
import { startServer, stopServer, serverStatus, describeServer, resolveAddress, publicUrlSetting, derivedPort, serverPathFor, channelLockFor, takeLock, releaseLock, alive } from '../src/daemon.js';
import { createServer } from '../src/server.js';
import { emptyStore, createComment, writeStore } from '../src/store.js';

process.env.PINPOINT_PUBLIC_URL = ''; // independent of this machine's settings
const bin = new URL('../bin/pinpoint.js', import.meta.url).pathname;
const host = '127.0.0.1';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function project() {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
  fs.mkdirSync(path.join(cwd, 'site'));
  fs.writeFileSync(path.join(cwd, 'site', 'index.html'), '<body><h1>Hi</h1></body>');
  return { cwd, store: path.join(cwd, 'reviews', 'pinpoint.json') };
}
const cli = (cwd, ...a) => new Promise((resolve) => execFile('node', [bin, ...a], { cwd }, (e, out, err) => resolve({ code: e ? e.code : 0, out, err })));

test('address: --host, then PINPOINT_PUBLIC_URL, then Tailscale, then this machine', () => {
  const ts = { lo: [{ family: 'IPv4', address: '127.0.0.1' }], docker0: [{ family: 'IPv4', address: '100.70.0.1' }], tailscale0: [{ family: 'IPv4', address: '100.91.1.2' }] };
  const at = (o) => { const r = resolveAddress(o); return [r.mode, r.host, r.url(4410)]; };
  const env = { PINPOINT_PUBLIC_URL: 'https://box.ts.net:{port}/' };
  assert.deepEqual(at({ env, interfaces: ts }), ['proxy', '127.0.0.1', 'https://box.ts.net:4410/']);
  assert.deepEqual(at({ env, interfaces: ts, host: '10.0.0.5' }), ['host', '10.0.0.5', 'http://10.0.0.5:4410/']);
  assert.deepEqual(at({ env: { PINPOINT_PUBLIC_URL: '' }, interfaces: ts }), ['tailscale', '100.91.1.2', 'http://100.91.1.2:4410/']);
  assert.deepEqual(at({ env: { PINPOINT_PUBLIC_URL: '' }, interfaces: { lo: ts.lo } }), ['local', '127.0.0.1', 'http://127.0.0.1:4410/']);
  const cfg = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
  assert.equal(publicUrlSetting({ XDG_CONFIG_HOME: cfg }), '');
  fs.mkdirSync(path.join(cfg, 'pinpoint'));
  fs.writeFileSync(path.join(cfg, 'pinpoint', 'env'), '# proxy\nexport PINPOINT_PUBLIC_URL="https://a.b:{port}/"\n');
  assert.equal(publicUrlSetting({ XDG_CONFIG_HOME: cfg }), 'https://a.b:{port}/');
  const p = derivedPort('/a/reviews/pinpoint.json');
  assert.ok(p >= 4400 && p < 4500 && p === derivedPort('/a/reviews/pinpoint.json'));
});

test('cli: start detaches, a second start reuses it, status, stop, start repeats the options', async () => {
  const { cwd, store } = project();
  try {
    assert.match((await cli(cwd, 'status')).out, /^not running/);
    const none = await cli(cwd, 'start');
    assert.equal(none.code, 1);
    assert.match(none.err, /--target/);

    const both = await Promise.all([cli(cwd, 'start', '--dir', 'site', '--host', host), cli(cwd, 'start', '--dir', 'site', '--host', host)]);
    assert.deepEqual(both.map((r) => r.code), [0, 0], JSON.stringify(both));
    assert.equal(both.filter((r) => /^already running/.test(r.out)).length, 1, 'two starts at once give one server');
    const s = JSON.parse(fs.readFileSync(serverPathFor(store), 'utf8'));
    assert.match(await (await fetch(s.url)).text(), /__pinpoint\/client\.js/);
    assert.match((await cli(cwd, 'status')).out, new RegExp(`^running {2}http://127.0.0.1:${s.port}/`));

    assert.match((await cli(cwd, 'stop')).out, /^stopped/);
    assert.equal(alive(s.pid), false);
    assert.match((await cli(cwd, 'stop')).out, /^not running/);
    assert.match((await cli(cwd, 'start')).out, /^running/);
    const again = JSON.parse(fs.readFileSync(serverPathFor(store), 'utf8'));
    assert.equal(again.port, s.port);
    assert.match((await cli(cwd, 'status', '1', 'question')).err, /pinpoint: /, 'the comment form of status still works on comments');
  } finally { await stopServer(store); }
});

test('server state: orphaned file is cleaned up, a foreign process is never stopped', async () => {
  const { cwd, store } = project();
  const other = http.createServer((q, r) => r.end('{}'));
  await new Promise((r) => other.listen(0, host, r));
  const bystander = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)']);
  const write = (o) => { fs.mkdirSync(path.dirname(store), { recursive: true }); fs.writeFileSync(serverPathFor(store), JSON.stringify({ host, instance: 'x', options: { dir: path.join(cwd, 'site') }, ...o })); };
  try {
    write({ pid: bystander.pid, port: other.address().port });
    assert.equal((await serverStatus(store)).state, 'unresponsive');
    await assert.rejects(stopServer(store), /left alone/);
    await assert.rejects(startServer(store, { host }), /does not answer/);
    assert.ok(alive(bystander.pid));
    const port = other.address().port;
    await new Promise((r) => other.close(r));
    write({ pid: bystander.pid, port }); // port free: the PID belongs to something else
    assert.equal((await serverStatus(store)).state, 'stopped');
    assert.ok(alive(bystander.pid));
    assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(serverPathFor(store), 'utf8'))), ['options']);
  } finally { bystander.kill(); other.close(); }
});

test('start: taken port, missing folder and bad target fail with a reason; proxy address is checked', async () => {
  const { cwd, store } = project();
  const busy = http.createServer((q, r) => r.end('busy'));
  await new Promise((r) => busy.listen(0, host, r));
  const url = `http://127.0.0.1:${busy.address().port}/`;
  try {
    await assert.rejects(startServer(store, { dir: 'site', cwd, host, port: busy.address().port }), /in use/);
    await assert.rejects(startServer(store, { dir: 'nope', cwd, host }), /no such folder/);
    await assert.rejects(startServer(store, { target: 'ftp://x', cwd, host }), /invalid target/);
    process.env.PINPOINT_PUBLIC_URL = url; // a "proxy" that leads somewhere else
    const s = await startServer(store, { dir: 'site', cwd });
    assert.deepEqual([s.mode, s.host, s.url, s.reachable], ['proxy', host, url, false]);
    assert.match(describeServer(s), /warning/);
    await stopServer(store);
    process.env.PINPOINT_PUBLIC_URL = 'http://127.0.0.1:{port}/';
    const ok = await startServer(store);
    assert.equal(ok.reachable, true);
    assert.doesNotMatch(describeServer(ok), /warning/);
  } finally {
    process.env.PINPOINT_PUBLIC_URL = '';
    await stopServer(store);
    busy.close();
  }
});

test('proxy: redirects keep https behind an HTTPS proxy', async () => {
  const app = http.createServer((q, r) => { r.writeHead(302, { location: `http://localhost:${app.address().port}/next` }); r.end(); });
  await new Promise((r) => app.listen(0, r));
  const { store } = project();
  const pp = createServer({ target: `http://localhost:${app.address().port}`, store });
  await new Promise((r) => pp.listen(0, host, r));
  const loc = async (headers) => (await fetch(`http://127.0.0.1:${pp.address().port}/`, { redirect: 'manual', headers })).headers.get('location');
  try {
    assert.match(await loc({ 'x-forwarded-proto': 'https' }), /^https:\/\/127/);
    assert.match(await loc({}), /^http:\/\/127/);
  } finally { pp.close(); app.close(); }
});

function channel(cwd, store) {
  const child = spawn('node', [bin, 'channel', '--store', store], { cwd, stdio: ['pipe', 'pipe', 'inherit'] });
  const msgs = [];
  let buf = '', id = 100;
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { msgs.push(JSON.parse(buf.slice(0, i))); buf = buf.slice(i + 1); } });
  const send = (m) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
  const waitFor = async (pred, ms = 12000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { const m = msgs.find(pred); if (m) return m; await wait(50); }
    throw new Error('timeout; got ' + JSON.stringify(msgs));
  };
  send({ method: 'notifications/initialized' });
  return {
    msgs,
    kind: (k) => waitFor((m) => m.params?.meta?.kind === k),
    tool: async (name, args) => { const n = id++; send({ id: n, method: 'tools/call', params: { name, arguments: args } }); return (await waitFor((m) => m.id === n)).result; },
    end: () => new Promise((r) => { if (child.exitCode !== null) return r(); child.on('close', r); child.stdin.end(); }),
  };
}

test('channel: starts and stops the server; a second session stays passive and takes over', async () => {
  const { cwd, store } = project();
  const s = emptyStore();
  createComment(s, { text: 'D: wartet' });
  writeStore(store, s);
  const a = channel(cwd, store);
  let b;
  try {
    await a.kind('pending');
    b = channel(cwd, store);
    await b.kind('passive');
    assert.ok(!b.msgs.some((m) => m.params?.meta?.kind === 'pending'));

    const started = await a.tool('pinpoint_start', { dir: 'site' });
    assert.ok(!started.isError, started.content[0].text);
    assert.match(started.content[0].text, /^running {2}http/);
    assert.match((await b.tool('pinpoint_start', { dir: 'site' })).content[0].text, /^already running/);

    await a.end();
    assert.match((await b.tool('pinpoint_server')).content[0].text, /^running/, 'the server outlives the session that started it');
    await b.kind('pending');
    assert.match((await b.tool('pinpoint_stop')).content[0].text, /^stopped/);
  } finally {
    await a.end(); await b?.end();
    await stopServer(store);
  }
  assert.equal(fs.existsSync(channelLockFor(store)), false);
});

test('lock: stale and dead holders lose it, a live one keeps it', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pp-')), 'x.lock');
  assert.ok(takeLock(file) && takeLock(file));
  fs.writeFileSync(file, String(process.ppid));
  assert.equal(takeLock(file), false);
  releaseLock(file);
  assert.ok(fs.existsSync(file), 'only the holder releases it');
  const old = new Date(Date.now() - 5 * 60 * 1000);
  fs.utimesSync(file, old, old);
  assert.ok(takeLock(file));
  releaseLock(file);
  assert.equal(fs.existsSync(file), false);
});
