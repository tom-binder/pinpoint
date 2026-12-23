// pinpoint · background server: start, stop and status of one `pinpoint serve` per store.
// State lives next to the store in <store>.server.json (don't commit it): the running process and the options
// of the last start, so a later start without options repeats them. The process is only ever trusted (and stopped)
// after it has answered with the instance id from that file – a reused PID is never touched.
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'pinpoint.js');
const PORT_BASE = 4400, PORT_COUNT = 100;
const READY_MS = 8000;
const LOCK_STALE_MS = 90 * 1000; // holders refresh their lock more often than this

const base = (store) => store.replace(/\.json$/i, '');
export const serverPathFor = (store) => `${base(store)}.server.json`;
export const serverLogFor = (store) => `${base(store)}.server.log`;
export const channelLockFor = (store) => `${base(store)}.channel.lock`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

// ---- lock files (one server start at a time, one channel per store) ----

const lockPid = (file) => { try { return Number(fs.readFileSync(file, 'utf8')) || 0; } catch { return 0; } };

/** Take the lock, or refresh it if it is ours. False while another live process holds it. */
export function takeLock(file) {
  for (let i = 0; i < 2; i++) {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, String(process.pid), { flag: 'wx' });
      return true;
    } catch (e) { if (e.code !== 'EEXIST') throw e; }
    const pid = lockPid(file);
    if (pid === process.pid) { const now = new Date(); fs.utimesSync(file, now, now); return true; }
    let age;
    try { age = Date.now() - fs.statSync(file).mtimeMs; } catch { continue; } // released just now
    if (age < LOCK_STALE_MS && (alive(pid) || (!pid && age < 2000))) return false; // no pid yet: being written
    fs.rmSync(file, { force: true });
  }
  return false;
}

export function releaseLock(file) {
  if (lockPid(file) === process.pid) fs.rmSync(file, { force: true });
}

// ---- where to listen and which address to name ----

/** PINPOINT_PUBLIC_URL from the environment, else from ~/.config/pinpoint/env (set once per machine). Empty = none. */
export function publicUrlSetting(env = process.env) {
  if (env.PINPOINT_PUBLIC_URL !== undefined) return env.PINPOINT_PUBLIC_URL.trim();
  const file = path.join(env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'pinpoint', 'env');
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch { return ''; }
  const m = text.match(/^\s*(?:export\s+)?PINPOINT_PUBLIC_URL\s*=\s*(.*?)\s*$/m);
  return m ? m[1].replace(/^(["'])(.*)\1$/, '$2') : '';
}

function tailscaleIp(interfaces) {
  for (const [name, list] of Object.entries(interfaces)) {
    if (!/^(tailscale|utun)/i.test(name)) continue;
    for (const a of list || []) {
      const [x, y] = a.address.split('.').map(Number);
      if ((a.family === 'IPv4' || a.family === 4) && x === 100 && y >= 64 && y < 128) return a.address; // 100.64.0.0/10
    }
  }
  return null;
}

/** { host, mode, url(port) }: --host wins, then the HTTPS proxy, then Tailscale, else this machine only. */
export function resolveAddress({ host, env = process.env, interfaces = os.networkInterfaces() } = {}) {
  const pub = publicUrlSetting(env);
  const local = !host || ['127.0.0.1', 'localhost', '0.0.0.0'].includes(host);
  if (pub && local) return { host: host || '127.0.0.1', mode: 'proxy', url: (port) => pub.replaceAll('{port}', String(port)) };
  const ts = host ? null : tailscaleIp(interfaces);
  const h = host || ts || '127.0.0.1';
  const shown = h === '0.0.0.0' ? 'localhost' : h.includes(':') ? `[${h}]` : h;
  return { host: h, mode: host ? 'host' : ts ? 'tailscale' : 'local', url: (port) => `http://${shown}:${port}/` };
}

/** Same project, same port: derived from the store's path, 4400–4499. */
export function derivedPort(store) {
  return PORT_BASE + crypto.createHash('sha1').update(path.resolve(store)).digest().readUInt32BE(0) % PORT_COUNT;
}

const portFree = (port, host) => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.once('error', (e) => (e.code === 'EADDRINUSE' || e.code === 'EACCES' ? resolve(false) : reject(e)));
  s.listen(port, host, () => s.close(() => resolve(true)));
});

async function pickPort(store, host, wanted) {
  if (wanted !== undefined) {
    const p = Number(wanted);
    if (!Number.isInteger(p) || p < 1 || p > 65535) throw new Error(`invalid port "${wanted}"`);
    if (!(await portFree(p, host))) throw new Error(`port ${p} is in use on ${host}`);
    return p;
  }
  const first = derivedPort(store) - PORT_BASE;
  for (let i = 0; i < PORT_COUNT; i++) {
    const p = PORT_BASE + (first + i) % PORT_COUNT;
    if (await portFree(p, host)) return p;
  }
  throw new Error(`no free port between ${PORT_BASE} and ${PORT_BASE + PORT_COUNT - 1}`);
}

// ---- state ----

function readState(store) {
  try { return JSON.parse(fs.readFileSync(serverPathFor(store), 'utf8')) || {}; } catch { return {}; }
}

function writeState(store, state) {
  const file = serverPathFor(store), tmp = `${file}.tmp-${process.pid}`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);
}

/** Does the pinpoint server with this instance id answer at the URL? */
function answers(url, instance, timeout = 1500) {
  return new Promise((resolve) => {
    let u;
    try { u = new URL('/__pinpoint/server', url); } catch { return resolve(false); }
    const req = (u.protocol === 'https:' ? https : http).get(u, { agent: false }, (res) => {
      let s = '';
      res.on('data', (d) => { if (s.length < 1000) s += d; });
      res.on('end', () => { try { resolve(JSON.parse(s).instance === instance); } catch { resolve(false); } });
      res.on('error', () => resolve(false));
    });
    const timer = setTimeout(() => req.destroy(), timeout);
    req.on('error', () => resolve(false));
    req.on('close', () => { clearTimeout(timer); resolve(false); });
  });
}

function localUrl({ host, port }) {
  const h = host === '0.0.0.0' ? '127.0.0.1' : host.includes(':') ? `[${host}]` : host;
  return `http://${h}:${port}/`;
}

/**
 * State of the store's server: { state: 'running'|'stopped'|'unresponsive', pid, host, port, url, mode, options, reachable }.
 * 'unresponsive': the noted process exists but does not answer as this server (hung, or the PID was reused).
 */
export async function serverStatus(store) {
  const s = readState(store);
  if (!s.pid) return { state: 'stopped', options: s.options };
  if (await answers(localUrl(s), s.instance)) {
    const reachable = s.mode === 'proxy' ? await answers(s.url, s.instance, 3000) : true;
    return { ...s, state: 'running', reachable };
  }
  // a hung server still holds its port; a free port means the PID now belongs to something else
  if (alive(s.pid) && !(await portFree(s.port, s.host).catch(() => true))) return { ...s, state: 'unresponsive' };
  if (readState(store).instance === s.instance) writeState(store, { options: s.options }); // orphaned: the process is gone
  return { state: 'stopped', options: s.options };
}

/** Start the server detached, or return the one already running (`already: true`). Without target/dir: as last time. */
export async function startServer(store, { target, dir, port, host, notes, lang, cwd = process.cwd() } = {}) {
  store = path.resolve(cwd, store);
  if (target && dir) throw new Error('Give exactly one of --target <url> or --dir <folder>');
  const lock = `${base(store)}.server.lock`;
  const until = Date.now() + READY_MS + 4000;
  while (!takeLock(lock)) { // another session is starting it right now
    if (Date.now() > until) throw new Error('another start is still in progress');
    await wait(150);
  }
  try {
    const now = await serverStatus(store);
    if (now.state === 'running') return { ...now, already: true };
    if (now.state === 'unresponsive') throw new Error(`process ${now.pid} from the last start is still there but does not answer – check it, end it by hand if it is pinpoint, then delete ${serverPathFor(store)}`);

    const last = now.options || {};
    const given = { target: target !== undefined ? String(target) : undefined, dir: dir !== undefined ? path.resolve(cwd, String(dir)) : undefined };
    const options = {
      ...(given.target || given.dir ? given : { target: last.target, dir: last.dir }),
      port: port ?? last.port, host: host ?? last.host, lang: lang ?? last.lang,
      notes: notes !== undefined ? path.resolve(cwd, String(notes)) : last.notes,
    };
    if (!options.target && !options.dir) throw new Error('nothing to serve yet: give --target <url|port> or --dir <folder> (remembered for the next start)');
    if (options.target) {
      const t = /^\d+$/.test(options.target) ? `http://localhost:${options.target}` : options.target;
      let ok = /^http:\/\//i.test(t);
      try { new URL(t); } catch { ok = false; }
      if (!ok) throw new Error(`invalid target "${options.target}" – use a port or http://…`);
      options.target = t;
    } else if (!fs.statSync(options.dir, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`no such folder: ${options.dir}`);

    const at = resolveAddress({ host: options.host });
    const p = await pickPort(store, at.host, options.port);
    const instance = crypto.randomBytes(8).toString('hex');
    const args = [BIN, 'serve', '--port', String(p), '--host', at.host, '--store', store, '--instance', instance];
    for (const k of ['target', 'dir', 'notes', 'lang']) if (options[k]) args.push(`--${k}`, options[k]);

    const logFile = serverLogFor(store);
    const out = fs.openSync(logFile, 'w');
    let child, exited = false;
    try { child = spawn(process.execPath, args, { cwd, detached: true, windowsHide: true, stdio: ['ignore', out, out] }); }
    finally { fs.closeSync(out); }
    child.on('exit', () => { exited = true; });
    child.on('error', () => { exited = true; });
    child.unref();

    const state = { pid: child.pid, instance, host: at.host, port: p, url: at.url(p), mode: at.mode, startedAt: new Date().toISOString(), options };
    const end = Date.now() + READY_MS;
    while (!exited && Date.now() < end) {
      if (await answers(localUrl(state), instance, 500)) {
        writeState(store, state);
        return { ...state, state: 'running', already: false, reachable: at.mode === 'proxy' ? await answers(state.url, instance, 3000) : true };
      }
      await wait(80);
    }
    if (!exited) child.kill();
    const tail = fs.readFileSync(logFile, 'utf8').trim().split('\n').slice(-3).join(' · ');
    throw new Error(`the server did not start${tail ? `: ${tail}` : ''} (log: ${logFile})`);
  } finally { releaseLock(lock); }
}

/** Stop the running server; its options stay for the next start. */
export async function stopServer(store) {
  const s = await serverStatus(store);
  if (s.state === 'stopped') return { stopped: false };
  if (s.state === 'unresponsive') throw new Error(`process ${s.pid} does not answer as this pinpoint server, so it was left alone – check it, end it by hand if it is pinpoint`);
  process.kill(s.pid, 'SIGTERM');
  const end = Date.now() + 4000;
  while (alive(s.pid) && Date.now() < end) await wait(50);
  if (alive(s.pid)) throw new Error(`process ${s.pid} did not end`);
  writeState(store, { options: s.options });
  return { stopped: true, pid: s.pid, url: s.url };
}

/** Text for the terminal and for the agent. */
export function describeServer(s) {
  const what = s.options?.target || s.options?.dir;
  if (s.state === 'stopped') return what ? `not running  (last: ${what} – start repeats it)` : 'not running';
  if (s.state === 'unresponsive') return `not answering: process ${s.pid} from the last start still exists (port ${s.port})`;
  const lines = [`${s.already ? 'already running' : 'running'}  ${s.url}  →  ${what}`];
  if (s.mode === 'proxy') {
    lines.push(`listens on ${s.host}:${s.port}, behind the proxy from PINPOINT_PUBLIC_URL`);
    if (!s.reachable) lines.push(`warning: this server does not answer at ${s.url} – does the proxy forward port ${s.port}? Otherwise stop, then start with a forwarded --port`);
  } else if (s.mode === 'local') lines.push(`only on this machine; from another one: ssh -N -L ${s.port}:127.0.0.1:${s.port} <this machine>, then http://localhost:${s.port}/`);
  return lines.join('\n');
}
