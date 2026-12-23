// pinpoint · MCP channel for Claude Code (stdio, newline-delimited JSON-RPC, no SDK).
// Pushes what the designer sends into a running Claude Code session and gives Claude tools to answer:
//   • a round of comments sent from the panel ("Send round" / `pinpoint send`)
//   • a designer's reply in a thread (the thread works like a chat)
// Claude Code loads it as a development channel:  claude --dangerously-load-development-channels server:pinpoint
// Spec: https://code.claude.com/docs/en/channels-reference (research preview – the contract may change).
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { readStore, writeStore, findComment, addReply, setStatus, isDraft, writeAgent } from './store.js';
import { renderMarkdown } from './markdown.js';
import { OPEN_STATUSES } from './schema.js';
import { startServer, stopServer, serverStatus, describeServer, takeLock, releaseLock, channelLockFor } from './daemon.js';

const PROTOCOLS = ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25'];
const POLL_MS = 1000;
const SETTLE_MS = 1500; // wait for quiet before pushing, so a burst of saves arrives as one event
const HEARTBEAT_MS = 30 * 1000;

const INSTRUCTIONS = `pinpoint is the designer's comment tool for this project: pins on elements of the running app, stored in the pinpoint store (JSON + Markdown).
Events arrive as <channel source="pinpoint" kind="round|reply|pending" comments="7,8">…</channel>:
- kind="round": the designer sent a round of new comments. Work through them in order.
- kind="reply": the designer answered in a thread (often to your question). Continue that comment.
- kind="pending": comments that were already waiting when this session connected.
- kind="passive": another session on this project already receives the comments; this one takes over when that one ends. Nothing to do.
The pinpoint server (the page with the comment overlay) is separate from this channel and may be off. When the user asks to start, stop or check pinpoint, use pinpoint_start, pinpoint_stop and pinpoint_server, and tell them the address. Do not start or stop it unasked.
How to work a comment, so the designer sees progress in the panel:
1. pinpoint_reply with status "in_progress" and one short line on what you will do (this also shows "working on #n" in the panel).
2. Do the work in the code.
3. pinpoint_reply with status "implemented" and one sentence on what changed – or status "question" with one concrete question when you need a decision. Never guess on decisions.
Rules from the comment type: "?:" questions get an answer, no code change; "E:" decisions get options, not code; "I:" ideas are parked – reply that you parked it; "M:" marks a manual change – never overwrite it. Blockers ("!") first.
Images in a comment are local files with absolute paths: read them before you start. "#card__title" in a text names an element (BEM class, data-ux, data-component or data-testid), "#1e40af" is a colour.
Only a human sets "resolved". Keep replies short and in the designer's language. Use pinpoint_list to see all open comments; pinpoint_agent to report idle/working/waiting with a note.`;

const TOOLS = [
  {
    name: 'pinpoint_list',
    description: 'Open comments the designer has sent (Markdown with element, selector, route, text and thread). Drafts are not included.',
    inputSchema: { type: 'object', properties: { status: { type: 'string', description: 'open (default) or all' } } },
  },
  {
    name: 'pinpoint_reply',
    description: 'Answer in a comment thread and optionally set its status (in_progress, question, implemented). The designer sees it in the panel within seconds.',
    inputSchema: {
      type: 'object',
      properties: {
        number: { type: 'integer', description: 'Comment number, e.g. 7 for #7' },
        text: { type: 'string', description: 'One or two short sentences' },
        status: { type: 'string', enum: ['in_progress', 'question', 'implemented'] },
      },
      required: ['number', 'text'],
    },
  },
  {
    name: 'pinpoint_status',
    description: 'Set a comment status without a reply (in_progress, question, implemented, open). Only a human sets resolved.',
    inputSchema: {
      type: 'object',
      properties: { number: { type: 'integer' }, status: { type: 'string', enum: ['open', 'in_progress', 'question', 'implemented'] } },
      required: ['number', 'status'],
    },
  },
  {
    name: 'pinpoint_agent',
    description: 'Report what you are doing in the panel status line: idle, working (with comment number) or waiting (for the designer).',
    inputSchema: {
      type: 'object',
      properties: {
        state: { type: 'string', enum: ['idle', 'working', 'waiting'] },
        comment: { type: 'integer', description: 'Comment number while working' },
        note: { type: 'string', description: 'One short line, e.g. "Running the tests"' },
      },
      required: ['state'],
    },
  },
  {
    name: 'pinpoint_start',
    description: 'Start the pinpoint server for this project in the background and get its address (returns the running one if there is one). Give target or dir the first time; without them it repeats the last start. Only when the user asks for it.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Port or http URL of the running dev server, e.g. 5173' },
        dir: { type: 'string', description: 'Folder with static HTML, instead of target' },
        port: { type: 'integer', description: 'Port for pinpoint itself; default: derived from the project' },
      },
    },
  },
  {
    name: 'pinpoint_stop',
    description: 'Stop the pinpoint server of this project. Other sessions and open browser tabs use it too, so only when the user asks for it.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'pinpoint_server',
    description: 'Whether the pinpoint server of this project runs, and at which address.',
    inputSchema: { type: 'object', properties: {} },
  },
];

/** What the channel remembers per comment: sent or not, and how many human replies it has seen. */
export function snapshot(store) {
  const m = new Map();
  for (const c of store.comments) m.set(c.id, { sent: !isDraft(c), human: c.replies.filter((r) => r.origin !== 'ai').length });
  return m;
}

/** Changes between two snapshots that Claude should hear about: newly sent human comments, new human replies. */
export function diff(before, store) {
  const round = [], replies = [];
  for (const c of store.comments) {
    if (isDraft(c) || c.origin === 'ai' || c.status === 'resolved') continue;
    const was = before.get(c.id);
    const human = c.replies.filter((r) => r.origin !== 'ai').length;
    if (!was || !was.sent) { if (c.status === 'open') round.push(c); }
    else if (human > was.human) replies.push(c);
  }
  return { round, replies };
}

/** Comments waiting for an agent: sent, by a human, open (not answered or worked on yet). */
export function pending(store) {
  return store.comments.filter((c) => !isDraft(c) && c.origin !== 'ai' && c.status === 'open');
}

export async function runChannel({ store: file, lang = 'en', serverLang, input = process.stdin, output = process.stdout }) {
  const write = (msg) => output.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n');
  const notify = (method, params) => write({ method, params });
  const log = (...a) => process.stderr.write(`pinpoint channel: ${a.join(' ')}\n`); // stdout is the protocol

  const base = path.dirname(path.resolve(file)); // absolute image paths, so Claude can read the files
  let seen = snapshot(readStore(file));
  let lastMtime = mtime(file);
  let queued = { round: new Map(), replies: new Map() };
  let settleTimer = null;
  let timers = [];
  const lock = channelLockFor(file); // two sessions on one project: only one gets the comments pushed
  let active = false;

  const push = (kind, comments, intro) => {
    if (!comments.length) return;
    const store = readStore(file);
    const md = renderMarkdown(store, { lang, base, comments: comments.map((c) => findComment(store, c.id)) });
    notify('notifications/claude/channel', {
      content: `${intro}\n\n${md}`,
      meta: { kind, comments: comments.map((c) => c.number).join(',') },
    });
  };

  const flush = () => {
    settleTimer = null;
    const { round, replies } = queued;
    queued = { round: new Map(), replies: new Map() };
    push('round', [...round.values()], `The designer sent a round of ${round.size} comment(s) in pinpoint.`);
    push('reply', [...replies.values()], `The designer replied in ${replies.size} thread(s) in pinpoint.`);
  };

  const check = () => {
    const m = mtime(file);
    if (m === lastMtime) return;
    lastMtime = m;
    let store;
    try { store = readStore(file); } catch (e) { return log(e.message); } // half-written by another process: next tick
    const { round, replies } = diff(seen, store);
    seen = snapshot(store);
    for (const c of round) queued.round.set(c.id, c);
    for (const c of replies) if (!queued.round.has(c.id)) queued.replies.set(c.id, c);
    if (queued.round.size || queued.replies.size) { clearTimeout(settleTimer); settleTimer = setTimeout(flush, SETTLE_MS); }
  };

  const agent = (patch) => { try { writeAgent(file, patch); } catch (e) { log(e.message); } };

  const hold = () => { try { return takeLock(lock); } catch (e) { log(e.message); return true; } }; // no lock possible: work as before

  const activate = () => {
    const store = readStore(file);
    active = true;
    seen = snapshot(store);
    lastMtime = mtime(file);
    agent({ state: 'idle', note: '', connected: true });
    const waiting = pending(store);
    push('pending', waiting, `${waiting.length} comment(s) were already waiting in pinpoint when this session connected.`);
  };

  const tick = () => {
    if (active) return check();
    if (hold()) try { activate(); } catch (e) { releaseLock(lock); log(e.message); } // the other session ended
  };

  const heartbeat = () => {
    if (!active) return;
    if (hold()) return agent({ connected: true });
    active = false; // slept so long that another session took over
    clearTimeout(settleTimer);
    queued = { round: new Map(), replies: new Map() };
  };

  const start = () => {
    if (hold()) activate();
    else notify('notifications/claude/channel', {
      content: 'Another Claude session on this project already receives the pinpoint comments. This session stays passive and takes over when that one ends; the pinpoint tools work here as well.',
      meta: { kind: 'passive', comments: '' },
    });
    timers.push(setInterval(tick, POLL_MS), setInterval(heartbeat, HEARTBEAT_MS));
  };

  const stop = () => {
    for (const t of timers) clearInterval(t);
    clearTimeout(settleTimer);
    if (!active) return;
    agent({ state: 'idle', note: '', connected: false });
    releaseLock(lock);
  };

  const callTool = async (name, args = {}) => {
    if (name === 'pinpoint_start') {
      const { target, dir, port } = args;
      return describeServer(await startServer(file, { target, dir, port, lang: serverLang }));
    }
    if (name === 'pinpoint_stop') {
      const r = await stopServer(file);
      return r.stopped ? `stopped ${r.url}` : 'not running';
    }
    if (name === 'pinpoint_server') return describeServer(await serverStatus(file));
    if (name === 'pinpoint_list') {
      const store = readStore(file);
      const list = store.comments.filter((c) => !isDraft(c) && (args.status === 'all' || OPEN_STATUSES.includes(c.status)));
      return renderMarkdown(store, { lang, base, comments: list });
    }
    if (name === 'pinpoint_agent') {
      const a = writeAgent(file, { state: args.state, comment: args.comment, note: args.note ?? '' });
      return `agent ${a.state}${a.comment ? ` #${a.comment}` : ''}`;
    }
    if (name === 'pinpoint_reply' || name === 'pinpoint_status') {
      const store = readStore(file);
      const c = findComment(store, args.number);
      if (name === 'pinpoint_reply') addReply(c, { text: args.text, origin: 'ai', status: args.status });
      else setStatus(c, args.status);
      writeStore(file, store, { lang });
      seen = snapshot(store); // our own write is not news
      lastMtime = mtime(file);
      if (c.status === 'in_progress') agent({ state: 'working', comment: c.number, note: name === 'pinpoint_reply' ? args.text : '' });
      else if (c.status === 'question') agent({ state: 'waiting', note: `#${c.number}` });
      else if (!store.comments.some((x) => x.status === 'in_progress')) agent({ state: 'idle', note: '' });
      return `#${c.number} → ${c.status}`;
    }
    throw Object.assign(new Error(`unknown tool: ${name}`), { code: -32602 });
  };

  const onMessage = async (msg) => {
    const { id, method, params } = msg;
    if (method === 'initialize') {
      const v = params?.protocolVersion;
      return write({ id, result: {
        protocolVersion: PROTOCOLS.includes(v) ? v : '2025-06-18',
        capabilities: { experimental: { 'claude/channel': {} }, tools: {} },
        serverInfo: { name: 'pinpoint', version: '0.7.0' },
        instructions: INSTRUCTIONS,
      } });
    }
    if (method === 'notifications/initialized') return start();
    if (method === 'ping') return write({ id, result: {} });
    if (method === 'tools/list') return write({ id, result: { tools: TOOLS } });
    if (method === 'tools/call') {
      try {
        return write({ id, result: { content: [{ type: 'text', text: await callTool(params?.name, params?.arguments) }] } });
      } catch (e) {
        return write({ id, result: { content: [{ type: 'text', text: e.message }], isError: true } });
      }
    }
    if (id !== undefined && method) write({ id, error: { code: -32601, message: `Method not found: ${method}` } });
  };

  const rl = readline.createInterface({ input });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { return write({ id: null, error: { code: -32700, message: 'Parse error' } }); }
    onMessage(msg).catch((e) => log(e.message));
  });
  await new Promise((resolve) => rl.on('close', resolve));
  stop();
}

function mtime(file) {
  try { return fs.statSync(file).mtimeMs; } catch { return 0; }
}
