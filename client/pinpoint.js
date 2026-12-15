// pinpoint · browser overlay (Web Component, Shadow DOM, no framework).
// Loaded by the pinpoint server, the Vite plugin or a <script type="module" src="/__pinpoint/client.js"> tag.
// Optional page context for exports: <html data-pinpoint-context="theme=dark,platform=ios">.
import { TYPES, OPEN_STATUSES, STATUSES, parsePrefix, label, uiLang, typeCode } from '/__pinpoint/schema.js';

const API = '/__pinpoint/api/comments';
const HEADERS = { 'Content-Type': 'application/json', 'x-pinpoint-human': '1' };
const TAG = 'pinpoint-overlay';
const JUMP_KEY = 'pinpoint:jump';
const LINK_PARAM = 'pinpoint'; // deep link: ?pinpoint=12 (number) or ?pinpoint=c-… (id) opens that comment

const UI = {
  en: {
    comment: 'Comment', comments: 'Comments', mode: 'Comment mode (Alt+C) – click an element, Esc to leave',
    placeholder: 'What should change? Prefix optional: D: … · C!: … · ?: …', screen: 'Whole screen, no element',
    save: 'Save', cancel: 'Cancel', reply: 'Reply', replyPh: 'Reply …', resolve: '✓ Resolve', reopen: 'Reopen',
    show: 'Show', open: 'Open page', others: (n) => `+ ${n} on other pages`, del: 'Delete', delConfirm: 'Really delete?', filterOpen: 'Open', filterAll: 'All', filterResolved: 'Resolved',
    filterHere: 'This page only', none: 'No comments.', notFound: 'element not found', ai: 'AI', you: 'Designer',
    offline: 'pinpoint server not reachable – comments are not saved.', blocker: 'Blocker', close: 'Close',
    pick: 'Pick a type', screenLabel: 'Screen',
  },
  de: {
    comment: 'Kommentar', comments: 'Kommentare', mode: 'Kommentar-Modus (Alt+C) – Element anklicken, Esc beendet',
    placeholder: 'Was soll sich ändern? Präfix optional: D: … · C!: … · ?: …', screen: 'Ganzer Screen, kein Element',
    save: 'Speichern', cancel: 'Abbrechen', reply: 'Antworten', replyPh: 'Antwort …', resolve: '✓ Erledigt', reopen: 'Wieder öffnen',
    show: 'Zeigen', open: 'Seite öffnen', others: (n) => `+ ${n} auf anderen Seiten`, del: 'Löschen', delConfirm: 'Wirklich löschen?', filterOpen: 'Offen', filterAll: 'Alle', filterResolved: 'Erledigt',
    filterHere: 'Nur diese Seite', none: 'Keine Kommentare.', notFound: 'Element nicht gefunden', ai: 'KI', you: 'Designer',
    offline: 'pinpoint-Server nicht erreichbar – Kommentare werden nicht gespeichert.', blocker: 'Blocker', close: 'Schließen',
    pick: 'Typ wählen', screenLabel: 'Screen',
  },
};

const TYPE_COLOR = {
  design: '#2563eb', content: '#7c3aed', logic: '#0d9488', decision: '#d97706', question: '#64748b',
  bug: '#dc2626', a11y: '#059669', idea: '#ca8a04', manual: '#475569',
};

const ROLE = {
  en: { button: 'Button', a: 'Link', h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', h4: 'Heading 4', input: 'Input', textarea: 'Text area', select: 'Select', nav: 'Navigation', header: 'Header', footer: 'Footer', aside: 'Sidebar', section: 'Section', article: 'Card / article', table: 'Table', tr: 'Table row', th: 'Column header', td: 'Table cell', svg: 'Graphic', img: 'Image', p: 'Paragraph', li: 'List item', ul: 'List', ol: 'Numbered list', dl: 'Key figures', form: 'Form', fieldset: 'Field group', label: 'Label', dialog: 'Dialog', main: 'Main area' },
  de: { button: 'Button', a: 'Link', h1: 'Überschrift 1', h2: 'Überschrift 2', h3: 'Überschrift 3', h4: 'Überschrift 4', input: 'Eingabefeld', textarea: 'Textfeld', select: 'Auswahl', nav: 'Navigation', header: 'Kopfleiste', footer: 'Fußzeile', aside: 'Seitenleiste', section: 'Abschnitt', article: 'Karte / Artikel', table: 'Tabelle', tr: 'Tabellenzeile', th: 'Spaltenkopf', td: 'Tabellenzelle', svg: 'Grafik', img: 'Bild', p: 'Absatz', li: 'Listeneintrag', ul: 'Liste', ol: 'Nummerierte Liste', dl: 'Kennzahlen', form: 'Formular', fieldset: 'Feldgruppe', label: 'Beschriftung', dialog: 'Dialog', main: 'Hauptbereich' },
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Route = path (+ hash route). The query string is not part of it: filters/state in the URL must not hide pins; the full URL is stored as target.url.
const currentRoute = () => location.pathname + (location.hash.startsWith('#/') ? location.hash : '');
/** Where a comment was written: path + query + hash of target.url (same page state, any host/port), else its route. */
function pageHref(target) {
  if (!target) return null;
  try { if (target.url) { const u = new URL(target.url, location.href); return u.pathname + u.search + u.hash; } } catch {}
  return target.route || null;
}
/** Deep link to a comment: its page (as written) with ?pinpoint=<number>; opens the page, waits for the element, selects the thread. */
function commentHref(c) {
  const href = pageHref(c.target) || currentRoute();
  try {
    const u = new URL(href, location.href);
    u.searchParams.set(LINK_PARAM, String(c.number));
    return u.pathname + u.search + u.hash;
  } catch { return href; }
}
const textOf = (el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();

function pageContext() {
  const raw = document.documentElement.dataset.pinpointContext;
  const ctx = {};
  if (raw) for (const part of raw.split(',')) { const [k, v] = part.split('='); if (k && v) ctx[k.trim()] = v.trim(); }
  if (!ctx.theme && document.documentElement.classList.contains('dark')) ctx.theme = 'dark';
  return Object.keys(ctx).length ? ctx : undefined;
}

class PinpointOverlay extends HTMLElement {
  constructor() {
    super();
    this.comments = [];
    this.updatedAt = null;
    this.mode = false;
    this.panelOpen = false;
    this.filter = 'open';
    this.hereOnly = true;
    this.compose = null;
    this.selected = null;
    this.offline = false;
    this.pendingDelete = null;
    this.raf = 0;
  }

  connectedCallback() {
    const src = document.querySelector('script[src*="/__pinpoint/client.js"]');
    this.lang = uiLang(src?.dataset.lang || navigator.language);
    this.t = UI[this.lang];
    this.root = this.attachShadow({ mode: 'open' });
    this.root.innerHTML = `<style>${STYLES}</style>
      <div class="layer"><div class="hl" hidden></div><svg class="links" aria-hidden="true"></svg><div class="pins"></div></div>
      <div class="banner" hidden></div>
      <div class="composer" hidden></div>
      <aside class="panel" hidden></aside>
      <button class="fab" title="${esc(this.t.mode)}" aria-label="${esc(this.t.comments)}">💬 <span class="count">0</span></button>`;
    this.$ = (s) => this.root.querySelector(s);
    this.$('.fab').addEventListener('click', (e) => { e.stopPropagation(); this.togglePanel(); });
    this.root.addEventListener('click', (e) => this.onAction(e));
    this.root.addEventListener('mouseover', (e) => this.onPinHover(e));
    this.root.addEventListener('input', (e) => this.onInput(e));
    this.root.addEventListener('change', (e) => this.onChange(e));
    this.root.addEventListener('scroll', () => this.schedule(), true); // panel list (scroll does not leave the shadow root)
    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.target.closest('.composer') ? this.save() : this.onAction({ target: e.target.closest('.card')?.querySelector('[data-a="reply"]') }); }
      if (e.key === 'Escape') { e.stopPropagation(); this.closeComposer(); }
    });
    addEventListener('keydown', (e) => this.onKey(e), true);
    addEventListener('mousemove', (e) => this.onMove(e), true);
    addEventListener('click', (e) => this.onPick(e), true);
    addEventListener('scroll', () => this.schedule(), true);
    addEventListener('resize', () => this.schedule());
    for (const fn of ['pushState', 'replaceState']) {
      const orig = history[fn];
      history[fn] = (...a) => { const r = orig.apply(history, a); setTimeout(() => this.onRoute(), 0); return r; };
    }
    addEventListener('popstate', () => this.onRoute());
    addEventListener('hashchange', () => this.onRoute());
    new MutationObserver(() => this.schedule()).observe(document.body, { childList: true, subtree: true });
    this.load().then(() => this.jumpAfterLoad());
    setInterval(() => document.visibilityState === 'visible' && !this.compose && this.load(), 4000);
  }

  // ---------- data ----------
  async load() {
    try {
      const r = await fetch(API, { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      const data = await r.json();
      this.setOffline(false);
      if (data.updatedAt === this.updatedAt) return;
      this.updatedAt = data.updatedAt;
      this.comments = data.comments || [];
      this.renderAll();
    } catch { this.setOffline(true); }
  }

  async call(method, url, body) {
    try {
      const r = await fetch(url, { method, headers: HEADERS, body: body ? JSON.stringify(body) : undefined });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || r.status);
      this.setOffline(false);
      this.updatedAt = null;
      await this.load();
      return data;
    } catch (e) {
      this.banner(String(e.message || e));
      return null;
    }
  }

  setOffline(v) {
    if (v === this.offline) return;
    this.offline = v;
    v ? this.banner(this.t.offline, true) : this.banner('');
  }

  banner(msg, sticky) {
    const b = this.$('.banner');
    b.textContent = msg;
    b.hidden = !msg;
    clearTimeout(this.bannerTimer);
    if (msg && !sticky) this.bannerTimer = setTimeout(() => (b.hidden = true), 5000);
  }

  // ---------- element capture ----------
  q(text) { return this.lang === 'de' ? `„${text}“` : `“${text}”`; }

  pickAt(x, y) {
    for (const node of document.elementsFromPoint(x, y)) {
      if (!(node instanceof HTMLElement) && !(node instanceof SVGElement)) continue;
      if (node === this || node.closest(TAG)) continue;
      if (node === document.body || node === document.documentElement) continue;
      const r = node.getBoundingClientRect();
      if (r.width < 6 || r.height < 6) continue;
      const inter = node.closest('button, a, label, [role="button"], [role="tab"], [role="menuitem"], input, select, textarea');
      return inter || (node instanceof SVGElement ? node.closest('svg') || node : node);
    }
    return null;
  }

  selectorFor(el) {
    const seg = [];
    let cur = el;
    for (let depth = 0; cur && cur !== document.body && depth < 6; depth++) {
      const tag = cur.tagName.toLowerCase();
      if (cur.id && /^[A-Za-z][\w-]*$/.test(cur.id) && document.querySelectorAll('#' + CSS.escape(cur.id)).length === 1) { seg.unshift('#' + CSS.escape(cur.id)); break; }
      const testId = cur.getAttribute('data-testid');
      if (testId) { seg.unshift(`${tag}[data-testid="${CSS.escape(testId)}"]`); break; }
      const parent = cur.parentElement;
      if (!parent) { seg.unshift(tag); break; }
      const same = [...parent.children].filter((c) => c.tagName === cur.tagName);
      seg.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(cur) + 1})` : tag);
      cur = parent;
    }
    return seg.join(' > ');
  }

  section(el) {
    const R = ROLE[this.lang];
    for (const tag of ['header', 'footer', 'aside', 'nav', 'dialog']) {
      const c = el.closest(tag);
      if (c) return `${R[tag]}${c.getAttribute('aria-label') ? `: ${c.getAttribute('aria-label')}` : ''}`;
    }
    for (let sec = el.closest('section, article, [role="region"]'); sec; sec = sec.parentElement?.closest('section, article, [role="region"]')) {
      const h = sec !== el && sec.querySelector('h1, h2, h3, h4');
      if (h) return `${R.section} ${this.q(textOf(h).slice(0, 48))}`;
    }
    const h1 = document.querySelector('main h1, h1');
    return h1 ? `${R.main} ${this.q(textOf(h1).slice(0, 48))}` : undefined;
  }

  targetFor(el, x, y) {
    const R = ROLE[this.lang];
    const tag = el.tagName.toLowerCase();
    const roleAttr = el.getAttribute('role');
    const snippet = textOf(el).slice(0, 90) || undefined;
    let lbl = el.getAttribute('aria-label') || '';
    if (!lbl && el.id) lbl = textOf(document.querySelector(`label[for="${CSS.escape(el.id)}"]`) || document.createElement('i'));
    if (!lbl && snippet) lbl = this.q(`${snippet.slice(0, 48)}${snippet.length > 48 ? '…' : ''}`);
    if (!lbl && el.getAttribute('placeholder')) lbl = this.q(el.getAttribute('placeholder'));
    if (!lbl && el.getAttribute('alt')) lbl = this.q(el.getAttribute('alt'));
    const r = el.getBoundingClientRect();
    return {
      kind: 'element', url: location.href, route: currentRoute(), pageTitle: document.title,
      selector: this.selectorFor(el), tag, role: (roleAttr && (R[roleAttr] || roleAttr)) || R[tag] || tag,
      label: lbl || `<${tag}>`, section: this.section(el), textSnippet: snippet,
      rect: { width: Math.round(r.width), height: Math.round(r.height) },
      viewport: { width: innerWidth, height: innerHeight },
      position: { xPct: +(x / innerWidth * 100).toFixed(1), yDoc: Math.round(y + scrollY) },
      context: pageContext(),
    };
  }

  /** Find the element again: selector first, verified by text; else by tag + text snippet. */
  resolve(target) {
    if (!target || target.kind !== 'element') return null;
    const head = (target.textSnippet || '').slice(0, 30);
    let el = null;
    try { el = document.querySelector(target.selector); } catch {}
    if (el && (!head || textOf(el).startsWith(head))) return el;
    if (head) {
      for (const c of document.querySelectorAll(target.tag || '*')) {
        if (c.closest(TAG)) continue;
        if (textOf(c).startsWith(head)) return c;
      }
    }
    return el;
  }

  // ---------- comment mode ----------
  onKey(e) {
    if (e.altKey && (e.code === 'KeyC')) { e.preventDefault(); this.setMode(!this.mode); }
    else if (e.key === 'Escape' && (this.mode || this.compose)) { this.closeComposer(); this.setMode(false); }
  }

  setMode(on) {
    this.mode = on;
    document.documentElement.style.cursor = on ? 'crosshair' : '';
    this.$('.fab').classList.toggle('on', on);
    if (!on) this.highlight(null);
    if (on) this.banner(this.t.mode);
  }

  onMove(e) {
    if (!this.mode || this.compose) return;
    this.highlight(this.pickAt(e.clientX, e.clientY));
  }

  onPick(e) {
    if (!this.mode || this.compose) return;
    if (e.composedPath().includes(this)) return;
    e.preventDefault();
    e.stopPropagation();
    const el = this.pickAt(e.clientX, e.clientY);
    if (!el) return;
    this.openComposer(el, e.clientX, e.clientY);
  }

  highlight(el) {
    const hl = this.$('.hl');
    if (!el) { hl.hidden = true; return; }
    const r = el.getBoundingClientRect();
    Object.assign(hl.style, { left: `${r.left - 2}px`, top: `${r.top - 2}px`, width: `${r.width + 4}px`, height: `${r.height + 4}px` });
    hl.hidden = false;
  }

  openComposer(el, x, y) {
    this.compose = { el, target: this.targetFor(el, x, y), type: null, blocker: false, screen: false };
    this.highlight(el);
    const c = this.$('.composer');
    c.innerHTML = `
      <div class="who">${esc(this.compose.target.role)} · ${esc(this.compose.target.label)}</div>
      <div class="types" role="radiogroup" aria-label="${esc(this.t.pick)}">${Object.keys(TYPES).map((k) =>
        `<button type="button" data-a="type" data-v="${k}" style="--c:${TYPE_COLOR[k]}" title="${esc(label(k, this.lang))}">${esc(typeCode(k))} ${esc(label(k, this.lang))}</button>`).join('')}</div>
      <textarea rows="4" placeholder="${esc(this.t.placeholder)}"></textarea>
      <label class="row"><input type="checkbox" data-f="blocker"> ${esc(this.t.blocker)}</label>
      <label class="row"><input type="checkbox" data-f="screen"> ${esc(this.t.screen)}</label>
      <div class="actions"><button type="button" data-a="cancel">${esc(this.t.cancel)}</button><button type="button" class="primary" data-a="save">${esc(this.t.save)}</button></div>`;
    c.hidden = false;
    const pos = this.besideRect(el.getBoundingClientRect(), c.offsetWidth || 340, c.offsetHeight || 330, x, y);
    c.style.left = `${pos.left}px`;
    c.style.top = `${pos.top}px`;
    this.setType('design');
    this.renderLinks();
    c.querySelector('textarea').focus();
  }

  /** Place a box of w×h next to rect r (right, left, below, above) so the element stays visible; else near the click. */
  besideRect(r, w, h, x, y) {
    const gap = 72, m = 8;
    const clampTop = (t) => Math.min(Math.max(m, t), innerHeight - h - m);
    const clampLeft = (l) => Math.min(Math.max(m, l), innerWidth - w - m);
    if (r.right + gap + w + m <= innerWidth) return { left: r.right + gap, top: clampTop(r.top - 40) };
    if (r.left - gap - w - m >= 0) return { left: r.left - gap - w, top: clampTop(r.top - 40) };
    if (r.bottom + gap + h + m <= innerHeight) return { left: clampLeft(r.left), top: r.bottom + gap };
    if (r.top - gap - h - m >= 0) return { left: clampLeft(r.left), top: r.top - gap - h };
    return { left: clampLeft(x + 12), top: clampTop(y + 12) };
  }

  setType(type) {
    if (!this.compose) return;
    this.compose.type = type;
    for (const b of this.root.querySelectorAll('.composer [data-a="type"]')) b.setAttribute('aria-checked', String(b.dataset.v === type));
    this.renderLinks();
  }

  closeComposer() {
    this.compose = null;
    this.$('.composer').hidden = true;
    this.highlight(null);
    this.renderLinks();
  }

  async save() {
    const c = this.compose;
    if (!c) return;
    const text = this.$('.composer textarea').value.trim();
    if (!text) return;
    const target = c.screen ? { ...c.target, kind: 'screen', selector: undefined, tag: undefined, role: undefined, label: undefined, textSnippet: undefined, rect: undefined } : c.target;
    const created = await this.call('POST', API, { text, type: c.type, blocker: c.blocker, target, source: 'web' });
    if (created) { this.closeComposer(); this.selected = created.id; this.renderAll(); }
  }

  // ---------- UI events ----------
  onInput(e) {
    if (e.target.matches('.composer textarea') && this.compose) {
      const p = parsePrefix(e.target.value);
      if (p.type) { this.setType(p.type); this.compose.blocker = p.blocker; this.$('.composer [data-f="blocker"]').checked = p.blocker; }
    }
  }

  onChange(e) {
    const f = e.target.dataset.f;
    if (f === 'blocker' && this.compose) this.compose.blocker = e.target.checked;
    if (f === 'screen' && this.compose) { this.compose.screen = e.target.checked; this.renderLinks(); }
    if (f === 'filter') { this.filter = e.target.value; this.renderAll(); }
    if (f === 'here') { this.hereOnly = e.target.checked; this.renderAll(); }
    if (f === 'status') this.call('PATCH', `${API}/${e.target.closest('[data-id]').dataset.id}`, { status: e.target.value });
  }

  onPinHover(e) {
    const pin = e.target.closest('.pin, .card');
    if (!pin) return;
    const c = this.comments.find((x) => x.id === pin.dataset.id);
    this.highlight(c && this.resolve(c.target));
  }

  async onAction(e) {
    const btn = e.target?.closest?.('[data-a]');
    if (!btn) return;
    const id = btn.closest('[data-id]')?.dataset.id;
    const a = btn.dataset.a;
    if (btn.tagName === 'A') {
      // Element links are real links (copy, open in new tab); a plain click jumps in place.
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
    }
    if (a === 'type') this.setType(btn.dataset.v);
    else if (a === 'cancel') this.closeComposer();
    else if (a === 'save') this.save();
    else if (a === 'close') this.togglePanel(false);
    else if (a === 'mode') this.setMode(!this.mode);
    else if (a === 'pin') { this.selected = id; this.togglePanel(true); }
    else if (a === 'resolve') this.call('PATCH', `${API}/${id}`, { status: 'resolved' });
    else if (a === 'reopen') this.call('PATCH', `${API}/${id}`, { status: 'open' });
    else if (a === 'show') this.show(id);
    else if (a === 'others') { this.hereOnly = false; this.renderAll(); }
    else if (a === 'reply') {
      const ta = btn.closest('.card').querySelector('textarea');
      if (ta.value.trim()) await this.call('POST', `${API}/${id}/replies`, { text: ta.value, origin: 'human' });
    } else if (a === 'delete') {
      if (this.pendingDelete === id) { this.pendingDelete = null; this.call('DELETE', `${API}/${id}`); }
      else { this.pendingDelete = id; btn.textContent = this.t.delConfirm; }
    }
  }

  togglePanel(force) {
    this.panelOpen = force ?? !this.panelOpen;
    this.renderAll();
  }

  show(id) {
    const c = this.comments.find((x) => x.id === id);
    if (!c) return;
    this.selected = id;
    if (c.target?.route && c.target.route !== currentRoute()) {
      // Full load of the commented page, with the query string it had (platform, filters, tabs …); the jump finishes after load.
      sessionStorage.setItem(JUMP_KEY, id);
      location.assign(pageHref(c.target));
      return;
    }
    const el = this.resolve(c.target);
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    else if (c.target?.position) scrollTo({ top: c.target.position.yDoc - innerHeight / 2, behavior: 'smooth' });
    setTimeout(() => { this.highlight(el); this.renderAll(); }, 350);
  }

  /** After a page load: finish a jump from the panel, or open a deep link (?pinpoint=12). */
  jumpAfterLoad() {
    let id = sessionStorage.getItem(JUMP_KEY);
    const jumped = !!id; // already navigated once: never navigate again (avoids loops after redirects)
    sessionStorage.removeItem(JUMP_KEY);
    const params = new URLSearchParams(location.search);
    const ref = params.get(LINK_PARAM);
    if (ref) {
      params.delete(LINK_PARAM);
      const q = params.toString();
      history.replaceState(history.state, '', location.pathname + (q ? `?${q}` : '') + location.hash);
      id = this.comments.find((c) => c.id === ref || String(c.number) === ref.replace(/^#/, ''))?.id || id;
    }
    const c = id && this.comments.find((x) => x.id === id);
    if (!c) return;
    this.panelOpen = true;
    this.selected = id;
    this.renderAll();
    // Apps render late (lazy routes, data fetches): wait up to 5 s for the element, then show it (or its stored position).
    const started = Date.now();
    const tick = () => {
      if (c.target?.route && c.target.route !== currentRoute()) return jumped ? undefined : this.show(id); // deep link opened on another page
      if (this.resolve(c.target) || c.target?.kind !== 'element' || Date.now() - started > 5000) return this.show(id);
      setTimeout(tick, 200);
    };
    setTimeout(tick, 150);
  }

  onRoute() { this.renderAll(); }

  // ---------- rendering ----------
  visible() {
    const f = this.filter;
    return this.comments.filter((c) => (f === 'all' || (f === 'open' ? OPEN_STATUSES.includes(c.status) : c.status === 'resolved')));
  }

  schedule() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => { this.raf = 0; this.renderPins(); });
  }

  renderAll() {
    if (!this.compose) this.highlight(null);
    this.$('.count').textContent = String(this.comments.filter((c) => OPEN_STATUSES.includes(c.status)).length);
    this.renderPins();
    this.renderPanel();
    this.renderLinks();
  }

  /** Where a pin sits: the end of the visible content, not the edge of a full-width block. */
  anchorRect(el) {
    const r = el.getBoundingClientRect();
    try {
      const range = document.createRange();
      range.selectNodeContents(el);
      const c = range.getBoundingClientRect();
      if (c.width > 0 && c.height > 0 && c.right < r.right - 24) return { top: r.top, right: c.right + 8 };
    } catch {}
    return r;
  }

  /** The visible content box of an element: full-width text blocks shrink to their text. */
  contentRect(el) {
    const r = el.getBoundingClientRect();
    try {
      const range = document.createRange();
      range.selectNodeContents(el);
      const c = range.getBoundingClientRect();
      if (c.width > 0 && c.height > 0 && c.right < r.right - 24) return { left: r.left, top: r.top, right: c.right, bottom: r.bottom, width: c.right - r.left, height: r.height };
    } catch {}
    return r;
  }

  renderPins() {
    const route = currentRoute();
    const pins = [];
    for (const c of this.visible()) {
      if (!c.target || c.target.route !== route) continue;
      const el = this.resolve(c.target);
      let x, y;
      if (el) { const r = this.anchorRect(el); x = r.right - 4; y = r.top - 10; }
      else if (c.target.position) { x = c.target.position.xPct / 100 * innerWidth; y = c.target.position.yDoc - scrollY; }
      else continue;
      if (y < -30 || y > innerHeight + 30) continue;
      pins.push(`<button class="pin${c.id === this.selected ? ' sel' : ''}${el || c.target.kind === 'screen' ? '' : ' lost'}${c.status === 'implemented' ? ' done' : ''}" data-a="pin" data-id="${c.id}" style="left:${Math.max(4, Math.min(x, innerWidth - 32))}px;top:${Math.max(4, y)}px;--c:${TYPE_COLOR[c.type] || '#334155'}" title="#${c.number} ${esc(c.text.slice(0, 80))}">${c.number}${c.blocker ? '!' : ''}</button>`);
    }
    this.$('.pins').innerHTML = pins.join('');
    this.renderLinks();
  }

  /** Connector lines: composer → element being commented, selected thread in the panel → its element (or pin). */
  renderLinks() {
    const svg = this.$('.links');
    if (!svg) return;
    const out = [];
    const box = (r, color) => out.push(`<rect x="${r.left - 3}" y="${r.top - 3}" width="${r.width + 6}" height="${r.height + 6}" rx="5" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="5 4"/>`);
    if (this.compose && !this.compose.screen && this.compose.el?.isConnected) {
      const color = TYPE_COLOR[this.compose.type] || '#2563eb';
      const from = this.$('.composer').getBoundingClientRect();
      const to = this.contentRect(this.compose.el);
      const d = connector(from, to);
      if (d) out.push(link(d, color));
    } else if (this.panelOpen && this.selected) {
      const c = this.comments.find((x) => x.id === this.selected);
      const card = this.root.querySelector('.card.sel');
      const list = this.$('.list');
      if (c && card && list && c.target?.route === currentRoute()) {
        const color = TYPE_COLOR[c.type] || '#334155';
        const cr = card.getBoundingClientRect(), lr = list.getBoundingClientRect();
        const top = Math.max(cr.top, lr.top), bottom = Math.min(cr.bottom, lr.bottom);
        const el = this.resolve(c.target);
        const er = el && this.contentRect(el);
        const target = er && er.bottom > 0 && er.top < innerHeight ? er : this.root.querySelector('.pin.sel')?.getBoundingClientRect();
        if (bottom - top > 24 && target) {
          if (er && target === er) box(er, color);
          const from = { left: cr.left, right: cr.left, top, bottom, width: 0, height: bottom - top };
          const d = connector(from, target);
          if (d) out.push(link(d, color));
        }
      }
    }
    svg.innerHTML = out.join('');
  }

  renderPanel() {
    const p = this.$('.panel');
    p.hidden = !this.panelOpen;
    this.$('.fab').hidden = this.panelOpen; // the panel has its own close button
    if (!this.panelOpen) return;
    const t = this.t;
    const route = currentRoute();
    const list = this.visible().filter((c) => !this.hereOnly || c.target?.route === route);
    const elsewhere = this.hereOnly ? this.visible().length - list.length : 0;
    const card = (c) => {
      const lost = c.target?.kind === 'element' && c.target.route === route && !this.resolve(c.target);
      const other = !!c.target?.route && c.target.route !== route;
      const href = commentHref(c);
      return `<article class="card${c.id === this.selected ? ' sel' : ''}" data-id="${c.id}" style="--c:${TYPE_COLOR[c.type] || '#334155'}">
        <header><span class="badge">#${c.number} ${esc(typeCode(c.type))}${c.blocker ? '!' : ''} ${esc(label(c.type, this.lang))}</span>
          ${c.blocker ? `<span class="tag red">${esc(t.blocker)}</span>` : ''}${c.origin === 'ai' ? `<span class="tag">${esc(t.ai)}</span>` : ''}
          <select data-f="status" aria-label="Status">${STATUSES.map((s) => `<option value="${s}"${s === c.status ? ' selected' : ''}>${esc(label(s, this.lang, true))}</option>`).join('')}</select></header>
        <div class="where"><a class="goto" href="${esc(href)}" data-a="show" title="${esc(other ? t.open : t.show)}">${esc(c.target?.kind === 'screen' ? `${t.screenLabel} ${c.target.route || ''}` : `${c.target?.role || ''} ${c.target?.label || ''}`)}</a>${other ? ` · <a class="goto" href="${esc(href)}" data-a="show" title="${esc(c.target.pageTitle || pageHref(c.target))}">↗ <code>${esc(c.target.route)}</code></a>` : ''}${lost ? ` · <em>${esc(t.notFound)}</em>` : ''}</div>
        <p class="text">${esc(c.text)}</p>
        ${c.replies.map((r) => `<div class="reply ${r.origin}"><b>${esc(r.author || (r.origin === 'ai' ? t.ai : t.you))}</b> ${esc(r.text)}</div>`).join('')}
        <textarea rows="2" placeholder="${esc(t.replyPh)}"></textarea>
        <div class="actions">
          <button type="button" data-a="show">${esc(c.target?.route && c.target.route !== route ? t.open : t.show)}</button>
          <button type="button" data-a="reply">${esc(t.reply)}</button>
          ${c.status === 'resolved' ? `<button type="button" data-a="reopen">${esc(t.reopen)}</button>` : `<button type="button" class="primary" data-a="resolve">${esc(t.resolve)}</button>`}
          <button type="button" class="ghost" data-a="delete">${esc(t.del)}</button>
        </div></article>`;
    };
    p.innerHTML = `<div class="head"><strong>${esc(t.comments)}</strong>
        <select data-f="filter"><option value="open"${this.filter === 'open' ? ' selected' : ''}>${esc(t.filterOpen)}</option><option value="all"${this.filter === 'all' ? ' selected' : ''}>${esc(t.filterAll)}</option><option value="resolved"${this.filter === 'resolved' ? ' selected' : ''}>${esc(t.filterResolved)}</option></select>
        <button type="button" data-a="mode" class="${this.mode ? 'primary' : ''}">+ ${esc(t.comment)}</button>
        <button type="button" data-a="close" aria-label="${esc(t.close)}">✕</button></div>
      <label class="row here"><input type="checkbox" data-f="here"${this.hereOnly ? ' checked' : ''}> ${esc(t.filterHere)}</label>
      <div class="list">${list.length ? list.map(card).join('') : `<p class="empty">${esc(t.none)}</p>`}${elsewhere ? `<button type="button" class="more" data-a="others">${esc(t.others(elsewhere))}</button>` : ''}</div>`;
    p.querySelector('.card.sel')?.scrollIntoView({ block: 'nearest' });
  }
}

/** Path between two rects: leaves the side of `a` that faces `b`, enters `b` on the facing side; null if they overlap. */
function connector(a, b) {
  const pad = 16;
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  const bx = (b.left + b.right) / 2, by = (b.top + b.bottom) / 2;
  if (a.right <= b.left || b.right <= a.left) {
    const toRight = b.left >= a.right;
    const x1 = toRight ? a.right : a.left, x2 = toRight ? b.left : b.right;
    const y1 = clamp(by, a.top + pad, a.bottom - pad), y2 = by;
    const k = Math.max(30, Math.abs(x2 - x1) / 2) * (toRight ? 1 : -1);
    return { x1, y1, x2, y2, d: `M${x1},${y1} C${x1 + k},${y1} ${x2 - k},${y2} ${x2},${y2}` };
  }
  if (a.bottom <= b.top || b.bottom <= a.top) {
    const down = b.top >= a.bottom;
    const y1 = down ? a.bottom : a.top, y2 = down ? b.top : b.bottom;
    const x1 = clamp(bx, a.left + pad, a.right - pad), x2 = bx;
    const k = Math.max(30, Math.abs(y2 - y1) / 2) * (down ? 1 : -1);
    return { x1, y1, x2, y2, d: `M${x1},${y1} C${x1},${y1 + k} ${x2},${y2 - k} ${x2},${y2}` };
  }
  return null;
}

function link({ x1, y1, x2, y2, d }, color) {
  return `<path d="${d}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".85"/>`
    + `<path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>`
    + `<circle cx="${x1}" cy="${y1}" r="3.5" fill="${color}"/><circle cx="${x2}" cy="${y2}" r="4.5" fill="#fff" stroke="${color}" stroke-width="2"/>`;
}

const STYLES = `
:host { all: initial; font: 14px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; color: #0f172a; }
* { box-sizing: border-box; font: inherit; }
[hidden] { display: none !important; }
button, select { cursor: pointer; border: 1px solid #cbd5e1; background: #fff; color: #0f172a; border-radius: 6px; padding: 4px 8px; }
button:focus-visible, select:focus-visible, textarea:focus-visible { outline: 2px solid #2563eb; outline-offset: 1px; }
button.primary { background: #0f172a; color: #fff; border-color: #0f172a; }
button.ghost { border-color: transparent; color: #b91c1c; }
.layer { position: fixed; inset: 0; pointer-events: none; z-index: 2147483000; }
.links { position: fixed; inset: 0; width: 100vw; height: 100vh; overflow: visible; pointer-events: none; }
.hl { position: fixed; border: 2px solid #2563eb; background: rgba(37,99,235,.08); border-radius: 4px; pointer-events: none; }
.pin { position: fixed; pointer-events: auto; min-width: 26px; height: 26px; padding: 0 6px; border-radius: 13px 13px 13px 2px; background: var(--c); color: #fff; border: 2px solid #fff; font-weight: 700; font-size: 12px; box-shadow: 0 1px 4px rgba(0,0,0,.35); }
.pin.sel { outline: 3px solid #0f172a; }
.pin.lost { opacity: .6; border-style: dashed; }
.pin.done { background: repeating-linear-gradient(45deg, var(--c), var(--c) 4px, #16a34a 4px, #16a34a 8px); }
.fab { position: fixed; right: 16px; bottom: 16px; z-index: 2147483001; border-radius: 22px; padding: 10px 14px; background: #0f172a; color: #fff; border: none; box-shadow: 0 2px 10px rgba(0,0,0,.3); font-weight: 600; }
.fab.on { background: #2563eb; }
.banner { position: fixed; left: 50%; transform: translateX(-50%); top: 12px; z-index: 2147483002; background: #0f172a; color: #fff; padding: 8px 14px; border-radius: 8px; max-width: 90vw; }
.composer { position: fixed; z-index: 2147483002; width: 340px; background: #fff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px; box-shadow: 0 8px 30px rgba(0,0,0,.25); display: grid; gap: 8px; }
.who { font-size: 12px; color: #475569; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.types { display: flex; flex-wrap: wrap; gap: 4px; }
.types button { font-size: 12px; padding: 2px 6px; border-color: var(--c); color: var(--c); }
.types button[aria-checked="true"] { background: var(--c); color: #fff; }
textarea { width: 100%; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px; resize: vertical; color: #0f172a; background: #fff; }
.row { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.actions { display: flex; gap: 6px; justify-content: flex-end; flex-wrap: wrap; }
.panel { position: fixed; top: 0; right: 0; bottom: 0; width: min(400px, 100vw); z-index: 2147483001; background: #f8fafc; border-left: 1px solid #cbd5e1; box-shadow: -4px 0 20px rgba(0,0,0,.15); display: flex; flex-direction: column; }
.head { display: flex; gap: 6px; align-items: center; padding: 10px; border-bottom: 1px solid #e2e8f0; }
.head strong { flex: 1; }
.here { padding: 6px 10px; }
.list { overflow: auto; padding: 0 10px 80px; display: grid; gap: 8px; align-content: start; }
.card { background: #fff; border: 1px solid #e2e8f0; border-left: 4px solid var(--c); border-radius: 8px; padding: 8px; display: grid; gap: 6px; }
.card.sel { box-shadow: 0 0 0 2px #0f172a; }
.card header { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.card header select { margin-left: auto; font-size: 12px; }
.badge { font-weight: 700; color: var(--c); }
.tag { font-size: 11px; background: #e2e8f0; border-radius: 4px; padding: 1px 5px; }
.tag.red { background: #fee2e2; color: #b91c1c; }
.where { font-size: 12px; color: #475569; }
.more { display: block; width: 100%; margin-top: 4px; color: #2563eb; background: none; border: 1px dashed #cbd5e1; }
.goto { all: unset; cursor: pointer; color: #2563eb; border-radius: 4px; }
.goto:hover, .goto:focus-visible { text-decoration: underline; }
.goto:focus-visible { outline: 2px solid #2563eb; outline-offset: 1px; }
.text { margin: 0; white-space: pre-wrap; }
.reply { font-size: 13px; background: #f1f5f9; border-radius: 6px; padding: 4px 6px; white-space: pre-wrap; }
.reply.ai { background: #eef2ff; }
.empty { color: #64748b; }
code { font-family: ui-monospace, monospace; font-size: 12px; }
`;

if (!customElements.get(TAG)) customElements.define(TAG, PinpointOverlay);
if (!document.querySelector(TAG)) document.body.appendChild(document.createElement(TAG));
