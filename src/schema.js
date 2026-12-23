// pinpoint · shared comment schema v1 (browser + Node, no dependencies).
// Spec: schema/SCHEMA.md. Canonical names are English words; every alias is accepted (case-insensitive).

export const SCHEMA_ID = 'pinpoint/1';

/** Comment types: canonical → aliases (first alias = short code shown in exports). */
export const TYPES = {
  design:   ['D', 'ux', 'gestaltung'],
  content:  ['C', 'text', 'copy', 'inhalt'],
  logic:    ['L', 'logik'],
  decision: ['E', 'dec', 'entscheidung'],
  question: ['?', 'Q', 'frage'],
  bug:      ['B', 'fehler'],
  a11y:     ['A', 'barrierefreiheit'],
  idea:     ['I', 'idee'],
  manual:   ['M', 'manuell'],
};

/** Status values in workflow order. Only a human sets `resolved`. */
export const STATUSES = ['open', 'question', 'in_progress', 'implemented', 'resolved'];
export const STATUS_ALIASES = {
  offen: 'open', rückfrage: 'question', rueckfrage: 'question', 'in arbeit': 'in_progress', progress: 'in_progress',
  umgesetzt: 'implemented', done: 'implemented', erledigt: 'resolved', closed: 'resolved',
};
export const OPEN_STATUSES = ['open', 'question', 'in_progress', 'implemented'];

export const LABELS = {
  en: {
    design: 'Design', content: 'Content', logic: 'Logic', decision: 'Decision', question: 'Question',
    bug: 'Bug', a11y: 'Accessibility', idea: 'Idea', manual: 'Manually changed',
    open: 'Open', in_progress: 'In progress', implemented: 'Please check', resolved: 'Resolved',
    blocker: 'Blocker',
  },
  de: {
    design: 'Design', content: 'Inhalt', logic: 'Logik', decision: 'Entscheidung', question: 'Frage',
    bug: 'Fehler', a11y: 'Barrierefreiheit', idea: 'Idee', manual: 'Manuell geändert',
    open: 'Offen', in_progress: 'In Arbeit', implemented: 'Bitte prüfen', resolved: 'Erledigt',
    blocker: 'Blocker',
  },
};
// "question" is both a type and a status; status label differs:
LABELS.en.status_question = 'Waiting for reply';
LABELS.de.status_question = 'Rückfrage';

const ALIAS_INDEX = (() => {
  const m = new Map();
  for (const [canon, aliases] of Object.entries(TYPES)) {
    m.set(canon, canon);
    for (const a of aliases) m.set(a.toLowerCase(), canon);
  }
  return m;
})();

/** Resolve any type name or alias to its canonical name, or null. */
export function canonicalType(name) {
  if (!name) return null;
  return ALIAS_INDEX.get(String(name).trim().toLowerCase()) || null;
}

// Custom types: any short lowercase word that is not a built-in alias (e.g. "perf", "seo", "brand").
// Stored as the word itself; its code and label are the word. Additive: still pinpoint/1.
const CUSTOM = /^[a-zäöüß][a-z0-9äöüß-]{0,23}$/;

/** A valid custom type name (lowercased), or null. Built-in names and aliases never become custom. */
export function customType(name) {
  if (!name) return null;
  const k = String(name).trim().toLowerCase().replace(/\s+/g, '-');
  return CUSTOM.test(k) && !ALIAS_INDEX.has(k) ? k : null;
}

/** Built-in type (any alias) or custom type, or null. */
export function normalizeType(name) {
  return canonicalType(name) || customType(name);
}

export const isCustomType = (type) => !!type && !TYPES[type];

/** Resolve a status name or alias to its canonical value, or null. */
export function canonicalStatus(name) {
  if (!name) return null;
  const k = String(name).trim().toLowerCase();
  if (STATUSES.includes(k)) return k;
  return STATUS_ALIASES[k] || null;
}

/** Short code for exports (D, C, L, E, ?, B, A, I, M). */
export function typeCode(type) {
  return TYPES[type] ? TYPES[type][0] : type || '?';
}

// Prefix forms at the start of a text:
//   "D: …", "d!: …", "design: …", "ux!: …", "?: …"      (designer)
//   "[AI-D] …", "[AI-L!] …", "[KI-C] …"                 (AI findings; KI = German alias)
//   "[D] …", "[D!] …"                                    (older bracket form)
// A word only counts if it is a known alias, so "E-Mail: …" or "Da: …" are plain text.
const BRACKET = /^\s*\[(?:(AI|KI)-)?([A-Za-zÄÖÜäöü?][\wÄÖÜäöüß-]*)(!)?\]\s*/;
const COLON = /^\s*([A-Za-zÄÖÜäöü?][\wÄÖÜäöüß-]*|\?)(!)?\s?:\s*/;

/**
 * Parse a prefix. Returns { type, blocker, origin, prefix, rest } – type null if no prefix.
 * origin is 'ai' for [AI-…]/[KI-…], otherwise 'human'.
 * custom: custom type names already in use (e.g. from the store); only these count as prefixes, so free text stays text.
 */
export function parsePrefix(text, custom = []) {
  const s = String(text || '');
  const known = (w) => canonicalType(w) || (custom.includes(String(w).toLowerCase()) ? String(w).toLowerCase() : null);
  let m = s.match(BRACKET);
  if (m) {
    const type = known(m[2]);
    if (type) return { type, blocker: !!m[3], origin: m[1] ? 'ai' : 'human', prefix: m[0].trim(), rest: s.slice(m[0].length) };
  }
  m = s.match(COLON);
  if (m) {
    const type = known(m[1]);
    if (type) return { type, blocker: !!m[2], origin: 'human', prefix: m[0].trim(), rest: s.slice(m[0].length) };
  }
  return { type: null, blocker: false, origin: 'human', prefix: '', rest: s };
}

/** Human label for a type or status in a language (en fallback). */
export function label(key, lang = 'en', asStatus = false) {
  const L = LABELS[lang] || LABELS.en;
  if (asStatus && key === 'question') return L.status_question;
  return L[key] || LABELS.en[key] || key;
}

/** Normalise a language tag to a supported UI language. */
export function uiLang(tag) {
  return String(tag || '').toLowerCase().startsWith('de') ? 'de' : 'en';
}

// ---------- element names ----------
// What an element is called in its component,
// instead of its text. Only a display name: elements are still found by selector and text (see SCHEMA.md).
// Order: data-ux, data-component, data-testid, BEM class (block__element). Without any of these there is no name.

const ATTRS = ['data-ux', 'data-component', 'data-testid'];
const WORD = '[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*';
const BEM_ELEMENT = new RegExp(`^(${WORD})__(${WORD})(?:--[\\w-]+)?$`);
const MAX_PATH = 4;
const SEP = ' › ';

const classesOf = (el) => (el.getAttribute('class') || '').split(/\s+/).filter(Boolean);
const attrName = (el) => { for (const a of ATTRS) { const v = el.getAttribute(a)?.trim(); if (v) return v.slice(0, 80); } return null; };

/** A BEM element class as { block, name } (modifier dropped), or null. Generated names (styled-components) do not count. */
export function parseBem(cls) {
  const m = /-sc-/.test(cls) ? null : cls.match(BEM_ELEMENT);
  return m ? { block: m[1], name: `${m[1]}__${m[2]}` } : null;
}

const bemElement = (el) => { for (const c of classesOf(el)) { const b = parseBem(c); if (b) return b; } return null; };

/** A plain class is a block only if the page has elements of it (blocks) or it carries its own modifier (card card--big). */
function bemBlock(el, blocks) {
  const cls = classesOf(el);
  return cls.find((c) => !c.includes('__') && !c.includes('--') && (blocks.has(c) || cls.some((o) => o.startsWith(`${c}--`)))) || null;
}

/** All BEM blocks that have at least one element on the page. */
export function pageBlocks(root) {
  const out = new Set();
  for (const el of root.querySelectorAll('[class*="__"]')) for (const c of classesOf(el)) { const b = parseBem(c); if (b) out.add(b.block); }
  return out;
}

/** { name, path }: the element's own name (if any) and the components around it, outermost first. Empty parts are left out. */
export function nameOf(el, blocks = new Set()) {
  const own = attrName(el);
  const bem = own ? null : bemElement(el);
  const name = own || bem?.name || bemBlock(el, blocks);
  const path = bem ? [bem.block] : [];
  for (let cur = el.parentElement; cur && path.length < MAX_PATH; cur = cur.parentElement) {
    const comp = attrName(cur) || bemBlock(cur, blocks) || bemElement(cur)?.block;
    if (comp && comp !== path[0] && comp !== name) path.unshift(comp);
  }
  return { ...(name ? { name } : {}), ...(path.length ? { path } : {}) };
}

/** "product-card › price"; full: with all components around it. Without a name: role and label, in their component if known. */
export function displayName(target, { full = false } = {}) {
  const path = Array.isArray(target?.path) ? target.path : [];
  const parent = path[path.length - 1];
  const name = target?.name;
  const own = name
    ? (parent && name.startsWith(`${parent}__`) ? name.slice(parent.length + 2) : name)
    : `${target?.role || target?.tag || ''} ${target?.label || ''}`.trim();
  return [...(full ? path : path.slice(-1)), own].filter(Boolean).join(SEP);
}

// ---------- colours and element names inside a text ----------
const TOKEN = /(^|[^\w&#/-])(#[A-Za-z0-9][\w-]*|(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\([\w\s.,%/+-]{3,60}\))/gi;
const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/**
 * Split a text into { t: 'text' | 'color' | 'ref', v }. '#' + 3, 4, 6 or 8 hex digits is a colour, '#' + a word an element name.
 * isNumber(n): is there a comment #n? Then "#123" means that comment, not a colour.
 */
export function textTokens(text, isNumber = () => false) {
  const s = String(text ?? ''), out = [];
  let last = 0;
  for (const m of s.matchAll(TOKEN)) {
    const v = m[2], at = m.index + m[1].length;
    const t = !v.startsWith('#') ? 'color' : HEX.test(v) ? (/^#\d+$/.test(v) && isNumber(Number(v.slice(1))) ? null : 'color') : /^#[a-z]/i.test(v) ? 'ref' : null;
    if (!t) continue;
    if (at > last) out.push({ t: 'text', v: s.slice(last, at) });
    out.push({ t, v });
    last = at + v.length;
  }
  if (last < s.length) out.push({ t: 'text', v: s.slice(last) });
  return out;
}

/** Element names used on the page that can be written as #name: components first by name, no generated ones. */
export function pageNames(root) {
  const out = new Set(pageBlocks(root));
  for (const el of root.querySelectorAll(`[class*="__"], ${ATTRS.map((a) => `[${a}]`).join(', ')}`)) {
    const own = attrName(el);
    if (own) out.add(own);
    for (const c of classesOf(el)) { const b = parseBem(c); if (b) out.add(b.name); }
  }
  return [...out].filter((n) => /^[A-Za-z][\w-]*$/.test(n)).sort((a, b) => a.localeCompare(b));
}
