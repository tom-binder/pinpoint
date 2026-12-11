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
    open: 'Open', in_progress: 'In progress', implemented: 'Implemented – please check', resolved: 'Resolved',
    blocker: 'Blocker',
  },
  de: {
    design: 'Design', content: 'Inhalt', logic: 'Logik', decision: 'Entscheidung', question: 'Frage',
    bug: 'Fehler', a11y: 'Barrierefreiheit', idea: 'Idee', manual: 'Manuell geändert',
    open: 'Offen', in_progress: 'In Arbeit', implemented: 'Umgesetzt – bitte prüfen', resolved: 'Erledigt',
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

/** Resolve a status name or alias to its canonical value, or null. */
export function canonicalStatus(name) {
  if (!name) return null;
  const k = String(name).trim().toLowerCase();
  if (STATUSES.includes(k)) return k;
  return STATUS_ALIASES[k] || null;
}

/** Short code for exports (D, C, L, E, ?, B, A, I, M). */
export function typeCode(type) {
  return (TYPES[type] || ['?'])[0];
}

// Prefix forms at the start of a text:
//   "D: …", "d!: …", "design: …", "ux!: …", "?: …"      (designer)
//   "[AI-D] …", "[AI-L!] …", "[KI-C] …"                 (AI findings; KI = German alias)
//   "[D] …", "[D!] …"                                    (older bracket form)
// A word only counts if it is a known alias, so "E-Mail: …" or "Da: …" are plain text.
const BRACKET = /^\s*\[(?:(AI|KI)-)?([A-Za-z?]+)(!)?\]\s*/;
const COLON = /^\s*([A-Za-zÄÖÜäöü?][\wÄÖÜäöüß]*|\?)(!)?\s?:\s*/;

/**
 * Parse a prefix. Returns { type, blocker, origin, prefix, rest } – type null if no prefix.
 * origin is 'ai' for [AI-…]/[KI-…], otherwise 'human'.
 */
export function parsePrefix(text) {
  const s = String(text || '');
  let m = s.match(BRACKET);
  if (m) {
    const type = canonicalType(m[2]);
    if (type) return { type, blocker: !!m[3], origin: m[1] ? 'ai' : 'human', prefix: m[0].trim(), rest: s.slice(m[0].length) };
  }
  m = s.match(COLON);
  if (m) {
    const type = canonicalType(m[1]);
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
