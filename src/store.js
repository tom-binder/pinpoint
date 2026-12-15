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
  if (!text) throw httpError(400, 'Comment text must not be empty');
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
    text: p.type ? p.rest.trim() || text : text,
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
  c.updatedAt = new Date().toISOString();
}

export function addReply(c, { text, origin = 'human', author, status }, opts = {}) {
  const t = String(text || '').trim();
  if (!t) throw httpError(400, 'Reply must not be empty');
  c.replies.push({ id: id('r'), origin: origin === 'ai' ? 'ai' : 'human', author: author || undefined, text: t, createdAt: new Date().toISOString() });
  if (status) setStatus(c, status, opts);
  else if (c.status === 'question' && origin !== 'ai') c.status = 'open'; // designer answered a question
  c.updatedAt = new Date().toISOString();
}

export function patchComment(c, patch, opts = {}) {
  if (typeof patch.text === 'string' && patch.text.trim()) c.text = patch.text.trim();
  if (patch.type) c.type = normalizeType(patch.type) || c.type;
  if (patch.blocker != null) c.blocker = !!patch.blocker;
  if (patch.target !== undefined) c.target = sanitizeTarget(patch.target);
  if (patch.status) setStatus(c, patch.status, opts);
  c.updatedAt = new Date().toISOString();
}

function sanitizeTarget(t) {
  if (!t || typeof t !== 'object') return undefined;
  const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] != null).map((k) => [k, o[k]]));
  if (t.kind === 'figma') return { kind: 'figma', ...pick(t, ['fileKey', 'nodeId', 'frameId', 'nodeName']) };
  const out = {
    kind: t.kind === 'screen' ? 'screen' : 'element',
    ...pick(t, ['url', 'route', 'pageTitle', 'selector', 'tag', 'role', 'label', 'section', 'textSnippet', 'rect', 'viewport', 'position', 'context']),
  };
  for (const k of ['label', 'section', 'textSnippet', 'pageTitle']) if (typeof out[k] === 'string') out[k] = out[k].slice(0, 200);
  return out;
}

export function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}
