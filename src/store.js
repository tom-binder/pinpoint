// pinpoint · comment store: one JSON file (source) + a Markdown log next to it (for humans and agents).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SCHEMA_ID, STATUSES, normalizeType, canonicalStatus, parsePrefix, isCustomType } from './schema.js';
import { renderMarkdown } from './markdown.js';

export const DEFAULT_STORE = 'reviews/pinpoint.json';

export function emptyStore() {
  return { schema: SCHEMA_ID, updatedAt: new Date().toISOString(), nextNumber: 1, comments: [] };
}

export function readStore(file) {
  if (!fs.existsSync(file)) return emptyStore();
  const raw = fs.readFileSync(file, 'utf8');
  const data = JSON.parse(raw); // a broken file must fail loudly, never be overwritten silently
  if (!Array.isArray(data.comments)) throw new Error(`${file}: "comments" is not an array`);
  data.schema ||= SCHEMA_ID;
  for (const c of data.comments) if (isDraft(c) && c.status !== 'open') { delete c.draft; c.sentAt ||= c.updatedAt; } // only open comments are drafts (older stores)
  data.nextNumber ||= data.comments.reduce((m, c) => Math.max(m, c.number || 0), 0) + 1;
  return data;
}

export function writeStore(file, store, { lang = 'en' } = {}) {
  store.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file); // atomic: server and CLI may write the same file
  fs.writeFileSync(mdPathFor(file), renderMarkdown(store, { lang }), 'utf8');
  return store;
}

export function mdPathFor(file) {
  return file.replace(/\.json$/i, '') + '.md';
}

const id = (p) => `${p}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;

/** Create a comment from client input. A text prefix (D:, ux!:, [AI-L] …) sets type/blocker unless given explicitly. */
export function createComment(store, input) {
  const text = String(input.text || '').trim();
  const attachments = cleanAttachments(input.attachments);
  if (!text && !attachments) throw httpError(400, 'Comment text must not be empty');
  const given = normalizeType(input.type);
  const p = parsePrefix(text, [...customTypes(store), ...(isCustomType(given) ? [given] : [])]);
  const type = given || p.type || 'design';
  const now = new Date().toISOString();
  const c = {
    id: id('c'),
    number: store.nextNumber++,
    source: input.source === 'figma' ? 'figma' : 'web',
    origin: input.origin === 'ai' || p.origin === 'ai' ? 'ai' : 'human',
    type,
    blocker: input.blocker != null ? !!input.blocker : p.blocker,
    status: 'open',
    draft: input.draft ? true : undefined, // collected by the designer, not yet sent to agents
    text: p.type ? p.rest.trim() || text : text,
    attachments,
    author: input.author ? String(input.author).slice(0, 80) : undefined,
    target: sanitizeTarget(input.target),
    createdAt: now,
    updatedAt: now,
    replies: [],
  };
  store.comments.push(c);
  return c;
}

/** Custom type names used in the store, in order of first use. */
export function customTypes(store) {
  return [...new Set(store.comments.map((c) => c.type).filter(isCustomType))];
}

export function findComment(store, ref) {
  const n = Number(ref);
  const c = store.comments.find((x) => x.id === ref || (Number.isInteger(n) && x.number === n));
  if (!c) throw httpError(404, `Comment ${ref} not found`);
  return c;
}

/** Status change. `resolved` only by a human (UI click or CLI --human). */
export function setStatus(c, status, { human = false } = {}) {
  const s = canonicalStatus(status);
  if (!s) throw httpError(400, `Unknown status "${status}" – use ${STATUSES.join(', ')}`);
  if (s === 'resolved' && !human) throw httpError(403, 'Only a human sets "resolved" – agents use "implemented"');
  c.status = s;
  if (s !== 'open') send(c); // someone acted on it: no longer a draft
  c.updatedAt = new Date().toISOString();
}

export function addReply(c, { text, origin = 'human', author, status, attachments: files }, opts = {}) {
  const t = String(text || '').trim();
  const attachments = cleanAttachments(files);
  if (!t && !attachments) throw httpError(400, 'Reply must not be empty');
  c.replies.push({ id: id('r'), origin: origin === 'ai' ? 'ai' : 'human', author: author || undefined, text: t, attachments, createdAt: new Date().toISOString() });
  if (origin === 'ai') send(c); // the agent has seen it
  if (status) setStatus(c, status, opts);
  else if (c.status === 'question' && origin !== 'ai') c.status = 'open'; // designer answered a question
  c.updatedAt = new Date().toISOString();
}

export function patchComment(c, patch, opts = {}) {
  if (patch.draft === false) send(c);
  else if (patch.draft === true && c.status === 'open') c.draft = true;
  if (typeof patch.text === 'string' && patch.text.trim()) c.text = patch.text.trim();
  if (patch.type) c.type = normalizeType(patch.type) || c.type;
  if (patch.blocker != null) c.blocker = !!patch.blocker;
  if (patch.target !== undefined) c.target = sanitizeTarget(patch.target);
  if (patch.status) setStatus(c, patch.status, opts);
  c.updatedAt = new Date().toISOString();
}

/** Drafts: comments the designer is still collecting. Agents only see a comment once it is sent. */
export const isDraft = (c) => c.draft === true;

function send(c) {
  if (!isDraft(c)) return false;
  delete c.draft;
  c.sentAt = new Date().toISOString();
  return true;
}

/** Send all drafts as one round. Returns the comments sent. */
export function sendRound(store) {
  const sent = store.comments.filter((c) => send(c));
  for (const c of sent) c.updatedAt = c.sentAt;
  return sent;
}

// ---------- agent status (separate file, not committed: changes often, says nothing after the session) ----------
export const AGENT_STATES = ['idle', 'working', 'waiting'];
const AGENT_STALE_MS = 10 * 60 * 1000;

export function agentPathFor(file) {
  return file.replace(/\.json$/i, '') + '.agent.json';
}

export function readAgent(file) {
  try { return JSON.parse(fs.readFileSync(agentPathFor(file), 'utf8')); } catch { return null; }
}

/** Write the agent status. state: idle | working | waiting; comment: number being worked on; note: one line for the panel. */
export function writeAgent(file, { state, comment, note, name, connected } = {}) {
  const prev = readAgent(file) || {};
  const s = state ? String(state).toLowerCase() : prev.state || 'idle';
  if (!AGENT_STATES.includes(s)) throw httpError(400, `Unknown agent state "${state}" – use ${AGENT_STATES.join(', ')}`);
  const now = new Date().toISOString();
  const out = {
    state: s,
    comment: s === 'working' && comment != null && comment !== '' ? Number(String(comment).replace(/^#/, '')) || undefined : undefined,
    note: note != null ? String(note).slice(0, 160) || undefined : s === prev.state ? prev.note : undefined,
    name: name ? String(name).slice(0, 40) : prev.name,
    connected: connected ?? prev.connected,
    updatedAt: state || note != null ? now : prev.updatedAt || now,
    heartbeatAt: now,
  };
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const target = agentPathFor(file);
  const tmp = `${target}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(out, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, target);
  return out;
}

/** Agent status for the panel: null when never written; `stale` when nothing was heard for 10 minutes. */
export function agentView(file, now = Date.now()) {
  const a = readAgent(file);
  if (!a) return null;
  const last = Date.parse(a.heartbeatAt || a.updatedAt || 0);
  return { ...a, stale: !(now - last < AGENT_STALE_MS) };
}

/** Attached images: only files pinpoint saved itself (see assets.js), up to 10. */
function cleanAttachments(list) {
  const size = (n) => (Number.isFinite(n) && n > 0 ? Math.round(n) : undefined);
  const out = (Array.isArray(list) ? list : [])
    .filter((a) => typeof a?.file === 'string' && /^[^/\\]+\.assets\/a-[a-z0-9]+-[a-f0-9]+\.(png|jpg|webp|gif)$/.test(a.file))
    .slice(0, 10)
    .map((a) => ({ file: a.file, w: size(a.w), h: size(a.h), kind: a.kind === 'capture' ? 'capture' : 'upload' }));
  return out.length ? out : undefined;
}

/** Element name and the components around it: short strings only. */
function cleanName(o) {
  if (typeof o.name === 'string' && o.name) o.name = o.name.slice(0, 80); else delete o.name;
  const path = Array.isArray(o.path) ? o.path.filter((p) => typeof p === 'string' && p).slice(-4).map((p) => p.slice(0, 80)) : [];
  if (path.length) o.path = path; else delete o.path;
  return o;
}

function sanitizeTarget(t) {
  if (!t || typeof t !== 'object') return undefined;
  const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] != null).map((k) => [k, o[k]]));
  if (t.kind === 'figma') return { kind: 'figma', ...pick(t, ['fileKey', 'nodeId', 'frameId', 'nodeName']) };
  const out = {
    kind: t.kind === 'screen' ? 'screen' : 'element',
    ...pick(t, ['url', 'route', 'pageTitle', 'selector', 'tag', 'role', 'label', 'name', 'path', 'section', 'textSnippet', 'rect', 'viewport', 'position', 'context']),
  };
  for (const k of ['label', 'section', 'textSnippet', 'pageTitle']) if (typeof out[k] === 'string') out[k] = out[k].slice(0, 200);
  cleanName(out);
  // More elements on the same page that the comment is about (Shift+click); the pin stays on the first.
  if (out.kind === 'element' && Array.isArray(t.also) && t.also.length) {
    out.also = t.also.filter((a) => a && typeof a === 'object' && a.selector).slice(0, 20).map((a) => {
      const o = pick(a, ['selector', 'tag', 'role', 'label', 'name', 'path', 'section', 'textSnippet', 'rect', 'position']);
      for (const k of ['label', 'section', 'textSnippet']) if (typeof o[k] === 'string') o[k] = o[k].slice(0, 200);
      return cleanName(o);
    });
    if (!out.also.length) delete out.also;
  }
  return out;
}

export function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}
