#!/usr/bin/env node
// pinpoint · CLI. Comments on coded designs, right in the browser – for designers, devs and AI agents.
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from '../src/server.js';
import { readStore, writeStore, findComment, addReply, setStatus, createComment, DEFAULT_STORE } from '../src/store.js';
import { renderMarkdown } from '../src/markdown.js';
import { OPEN_STATUSES, canonicalStatus, uiLang } from '../src/schema.js';

const HELP = `pinpoint – comment on coded designs in the browser

Usage
  pinpoint serve --target <url> [--port 4400] [--store FILE] [--lang de|en]
        Proxy in front of a running dev server (Vite, Next, Astro, Storybook …); open http://localhost:<port>
  pinpoint serve --dir <folder> [--port 4400] [--store FILE] [--lang de|en]
        Serve static HTML (e.g. key screens) with the overlay
  pinpoint list [--status open|all|<s>,<s>] [--out FILE.md] [--json FILE.json] [--store FILE] [--lang de|en]
        Export comments as Markdown (default: open ones = open, question, in_progress, implemented)
  pinpoint add <text> [--route /path] [--selector CSS] [--label TEXT] [--type T] [--blocker] [--human]
        New comment, e.g. an AI finding: pinpoint add "[AI-D] Abstand uneinheitlich" --route / --selector "main h1"
        (as AI unless --human; without --selector it is a screen comment)
  pinpoint reply <number> <text> [--status implemented|question|in_progress] [--author NAME] [--human]
        Answer in the thread (as agent unless --human)
  pinpoint status <number> <status> [--human]
        Change status; "resolved" requires --human (agents set "implemented")

Store: ${DEFAULT_STORE} (JSON, source) + .md log next to it. Schema: schema/SCHEMA.md
Language: --lang, else PINPOINT_LANG, else LANG.`;

const argv = process.argv.slice(2);
const cmd = argv[0];
const flags = {};
const pos = [];
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    const k = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) flags[k] = true;
    else { flags[k] = next; i++; }
  } else pos.push(a);
}
const store = path.resolve(flags.store || DEFAULT_STORE);
const lang = uiLang(flags.lang || process.env.PINPOINT_LANG || process.env.LANG);
const fail = (m) => { console.error(`pinpoint: ${m}`); process.exit(1); };

try {
  if (!cmd || cmd === 'help' || flags.help) {
    console.log(HELP);
  } else if (cmd === 'serve') {
    const port = Number(flags.port || 4400);
    const target = flags.target && (String(flags.target).match(/^\d+$/) ? `http://localhost:${flags.target}` : String(flags.target));
    const server = createServer({ target, dir: flags.dir, store, lang: flags.lang ? lang : undefined });
    server.listen(port, () => {
      console.log(`pinpoint  http://localhost:${port}  →  ${target || path.resolve(flags.dir)}`);
      console.log(`store     ${path.relative(process.cwd(), store)}  (+ .md)`);
      console.log('comment   Alt+C or the 💬 button · Esc leaves comment mode');
    });
    server.on('error', (e) => fail(e.code === 'EADDRINUSE' ? `port ${port} is in use – try --port ${port + 1}` : e.message));
  } else if (cmd === 'list') {
    const data = readStore(store);
    const want = !flags.status ? OPEN_STATUSES : flags.status === 'all' ? null : String(flags.status).split(',').map(canonicalStatus).filter(Boolean);
    const comments = want ? data.comments.filter((c) => want.includes(c.status)) : data.comments;
    const md = renderMarkdown(data, { lang, comments });
    if (flags.out) { fs.mkdirSync(path.dirname(path.resolve(flags.out)), { recursive: true }); fs.writeFileSync(flags.out, md); console.log(`${comments.length} → ${flags.out}`); }
    if (flags.json) { fs.writeFileSync(flags.json, JSON.stringify({ ...data, comments }, null, 2) + '\n'); console.log(`${comments.length} → ${flags.json}`); }
    if (!flags.out && !flags.json) process.stdout.write(md);
  } else if (cmd === 'add') {
    const text = pos.join(' ');
    if (!text) fail('usage: pinpoint add <text> [--route …] [--selector …]');
    const data = readStore(store);
    const target = flags.selector
      ? { kind: 'element', route: flags.route || '/', selector: String(flags.selector), label: flags.label ? String(flags.label) : undefined, textSnippet: flags.snippet ? String(flags.snippet) : undefined }
      : { kind: 'screen', route: flags.route || '/' };
    const c = createComment(data, { text, type: flags.type, blocker: flags.blocker ? true : undefined, origin: flags.human ? 'human' : 'ai', author: flags.author, target });
    writeStore(store, data, { lang });
    console.log(`#${c.number} + ${c.type}${c.blocker ? '!' : ''} (${c.origin}) ${target.route}`);
  } else if (cmd === 'reply') {
    const [ref, ...rest] = pos;
    if (!ref || !rest.length) fail('usage: pinpoint reply <number> <text> [--status …]');
    const data = readStore(store);
    const c = findComment(data, ref);
    addReply(c, { text: rest.join(' '), origin: flags.human ? 'human' : 'ai', author: flags.author, status: flags.status }, { human: !!flags.human });
    writeStore(store, data, { lang });
    console.log(`#${c.number} ← reply (${c.status})`);
  } else if (cmd === 'status') {
    const [ref, s] = pos;
    if (!ref || !s) fail('usage: pinpoint status <number> <status> [--human]');
    const data = readStore(store);
    const c = findComment(data, ref);
    setStatus(c, s, { human: !!flags.human });
    writeStore(store, data, { lang });
    console.log(`#${c.number} → ${c.status}`);
  } else {
    fail(`unknown command "${cmd}" – see pinpoint help`);
  }
} catch (e) {
  fail(e.message);
}
