// pinpoint · Markdown export – same shape as design-ops' Figma comment export:
// summary table, then one section per comment with element, author, text and thread.
import { label, typeCode, OPEN_STATUSES } from './schema.js';

const T = {
  en: {
    title: 'Comments – export', comments: 'Comments', blockers: 'Blockers', byAi: 'by AI', open: 'open',
    cols: '| # | ID | Prefix | Type | Status | Element | Author | Date | Replies | Excerpt |',
    element: 'Element', screen: 'Screen (no element)', route: 'Route', section: 'Section', name: 'Name', within: 'in', selector: 'Selector', also: 'Also', more: (n) => `+ ${n} more`,
    snippet: 'Text', page: 'Page', viewport: 'Viewport', context: 'Context', authorDate: 'Author / date', agent: 'Agent', human: 'Designer',
    none: '_No comments._', figma: 'Figma node', comment: 'Comment', image: 'Image', draft: 'draft',
  },
  de: {
    title: 'Kommentare – Export', comments: 'Kommentare', blockers: 'Blocker', byAi: 'von KI', open: 'offen',
    cols: '| # | ID | Präfix | Typ | Status | Element | Autor | Datum | Antworten | Kurztext |',
    element: 'Element', screen: 'Screen (kein Element)', route: 'Route', section: 'Bereich', name: 'Name', within: 'in', selector: 'Selektor', also: 'Außerdem', more: (n) => `+ ${n} weitere`,
    snippet: 'Text', page: 'Seite', viewport: 'Viewport', context: 'Kontext', authorDate: 'Autor / Datum', agent: 'Agent', human: 'Designer',
    none: '_Keine Kommentare._', figma: 'Figma-Node', comment: 'Kommentar', image: 'Bild', draft: 'Entwurf',
  },
};

export function fmtDate(iso, lang = 'en') {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso || '';
  const p = (n) => String(n).padStart(2, '0');
  const date = lang === 'de' ? `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}` : `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  return `${date} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function prefixOf(c) {
  const code = typeCode(c.type) + (c.blocker ? '!' : '');
  return c.origin === 'ai' ? `[AI-${code}]` : `${code}:`;
}

export function elementOf(c, t) {
  const g = c.target;
  if (!g) return t.screen;
  if (g.kind === 'figma') return `${g.nodeName || t.figma} (\`${g.nodeId || '?'}\`)`;
  const where = g.route ? `\`${g.route}\`` : '';
  if (g.kind === 'screen') return `${t.screen} ${where}`.trim();
  return `${g.role || g.tag || ''} ${g.label || ''}${g.also?.length ? ` ${t.more(g.also.length)}` : ''} ${where}`.replace(/\s+/g, ' ').trim();
}

/** Link that opens the commented page with this comment selected (needs pinpoint running at that address). */
export function pageLink(g, c) {
  if (!g || !g.url) return null;
  try {
    const u = new URL(g.url);
    u.searchParams.set('pinpoint', String(c.number));
    return u.href;
  } catch { return null; }
}

/** Render the store (or a filtered list) as Markdown. base: folder of the store, for image paths that work from anywhere. */
export function renderMarkdown(store, { lang = 'en', comments, base } = {}) {
  const t = T[lang] || T.en;
  const list = comments || store.comments;
  const images = (x) => (x.attachments || []).map((a, i) => `![${t.image} ${i + 1}](<${base ? `${base}/` : ''}${a.file}>)`);
  const blockers = list.filter((c) => c.blocker).length;
  const ai = list.filter((c) => c.origin === 'ai').length;
  const open = list.filter((c) => OPEN_STATUSES.includes(c.status)).length;
  const out = [
    `# ${t.title} ${fmtDate(store.updatedAt, lang)}`,
    '',
    `${t.comments}: ${list.length} · ${t.open}: ${open} · ${t.blockers}: ${blockers} · ${t.byAi}: ${ai} · schema \`${store.schema}\``,
    '',
  ];
  if (!list.length) return out.concat(t.none, '').join('\n');
  out.push(t.cols, '|---|---|---|---|---|---|---|---|---|---|');
  for (const c of list) {
    const ex = c.text.replace(/\s+/g, ' ').replace(/\|/g, '/').slice(0, 80);
    out.push(`| #${c.number} | \`${c.id}\` | \`${prefixOf(c)}\` | ${label(c.type, lang)}${c.blocker ? ` · **${label('blocker', lang)}**` : ''} | ${label(c.status, lang, true)}${c.draft ? ` (${t.draft})` : ''} | ${elementOf(c, t).replace(/\|/g, '/')} | ${c.author || (c.origin === 'ai' ? t.agent : t.human)} | ${fmtDate(c.createdAt, lang)} | ${c.replies.length} | ${ex} |`);
  }
  out.push('');
  for (const c of list) {
    const g = c.target || {};
    out.push(`## #${c.number} \`${prefixOf(c)}\` ${label(c.type, lang)} – ${label(c.status, lang, true)}${c.draft ? ` (${t.draft})` : ''}`, '');
    out.push(`- **${t.element}:** ${elementOf(c, t)}`);
    const link = pageLink(g, c);
    if (link) out.push(`- **${t.page}:** [${String(g.pageTitle || g.route || link).replace(/[[\]]/g, '')}](${link})`);
    if (g.name || g.path) out.push(`- **${t.name}:** ${[g.name && `\`${g.name}\``, g.path && `${t.within} ${g.path.map((p) => `\`${p}\``).join(' › ')}`].filter(Boolean).join(' ')}`);
    if (g.section) out.push(`- **${t.section}:** ${g.section}`);
    if (g.selector) out.push(`- **${t.selector}:** \`${g.selector}\``);
    for (const a of g.also || []) out.push(`- **${t.also}:** ${`${a.role || a.tag || ''} ${a.label || ''}`.replace(/\s+/g, ' ').trim()} (\`${a.selector}\`)`);
    if (g.textSnippet) out.push(`- **${t.snippet}:** „${g.textSnippet}“`);
    if (g.viewport) out.push(`- **${t.viewport}:** ${g.viewport.width}×${g.viewport.height} px${g.context ? ` · ${t.context}: ${Object.entries(g.context).map(([k, v]) => `${k}=${v}`).join(', ')}` : ''}`);
    out.push(`- **${t.authorDate}:** ${c.author || (c.origin === 'ai' ? t.agent : t.human)} · ${fmtDate(c.createdAt, lang)}`, '');
    if (c.text) out.push(c.text, '');
    if (c.attachments) out.push(...images(c), '');
    for (const r of c.replies) {
      out.push(`> **${r.author || (r.origin === 'ai' ? t.agent : t.human)}** · ${fmtDate(r.createdAt, lang)} (\`${r.id}\`)`, '>');
      out.push(...[...(r.text ? r.text.split('\n') : []), ...images(r)].map((l) => `> ${l}`), '');
    }
  }
  return out.join('\n');
}
