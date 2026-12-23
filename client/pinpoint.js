// pinpoint · browser overlay (Web Component, Shadow DOM, no framework).
// Loaded by the pinpoint server, the Vite plugin or a <script type="module" src="/__pinpoint/client.js"> tag.
// Optional page context for exports: <html data-pinpoint-context="theme=dark,platform=ios">.
import { TYPES, OPEN_STATUSES, STATUSES, parsePrefix, label, uiLang, typeCode, customType, isCustomType, nameOf, displayName, pageBlocks, pageNames, textTokens } from '/__pinpoint/schema.js';

const API = '/__pinpoint/api/comments';
const NOTES_API = '/__pinpoint/api/notes';
const ASSETS = '/__pinpoint/assets/';
const HEADERS = { 'Content-Type': 'application/json', 'x-pinpoint-human': '1' };
const TAG = 'pinpoint-overlay';
const JUMP_KEY = 'pinpoint:jump';
const LIST_END = 80; // px of free space below the last card
const FOLD_MS = 220; // opening and folding a card in the panel
const DOCK_AT = 8; // px the floating panel must be pushed past the window edge to offer docking
const PREFS_KEY = 'pinpoint:prefs'; // { dock: 'right'|'left', width, compact, collect, view: 'comments'|'notes', floating, rail: { x, y, h }, statusOpen, composer: { w, h } }
const FLOATS_KEY = 'pinpoint:floats'; // { [comment id]: { x, y, w, h, folded } } – comment boxes opened from their pin
const MAX_IMAGES = 10, MAX_EDGE = 2560; // images per comment or reply; longer edges are scaled down
const LINK_PARAM = 'pinpoint'; // deep link: ?pinpoint=12 (number) or ?pinpoint=c-… (id) opens that comment

const UI = {
  en: {
    comment: 'Comment', comments: 'Comments', mode: 'Comment mode (Alt+C) – click an element, Shift+click for several, Esc to leave',
    placeholder: 'What should change? Prefix optional: D: … · C!: … · ?: …', screen: 'Whole screen',
    save: 'Save', cancel: 'Cancel', reply: 'Reply', replyPh: 'Reply …', resolve: 'Resolve', reopen: 'Reopen',
    show: 'Go to element', wasNamed: (n) => `Named ${n} when commented`, open: 'Open page', others: (n) => `+ ${n} on other pages`, del: 'Delete', delConfirm: 'Really delete?',
    typeSearch: 'type to search or add', newType: (w) => `+ New type “${w}”`, compact: 'Compact', dock: 'Move panel to the other side', resize: 'Drag to resize', filterOpen: 'Open', filterAll: 'All', filterResolved: 'Resolved',
    filterHere: 'This page only', none: 'No comments.', notFound: 'element not found', ai: 'AI', you: 'Designer',
    offline: 'pinpoint server not reachable – comments are not saved.', blocker: 'Blocker', close: 'Close',
    pick: 'Pick a type', screenLabel: 'Screen',
    draft: 'Draft', collect: 'Collect, then send', collectHint: 'New comments stay drafts until you send the round – the agent does not see them yet',
    sendRound: (n) => `Send round (${n})`, sendOne: 'Send now', noDrafts: 'No drafts', statusMore: 'Show agent status', statusLess: 'Hide agent status', resizeComposer: 'Drag to resize',
    agentOff: 'Agent not connected live', agentOffHint: 'Sent comments are picked up on the agent’s next check',
    agentIdle: (a) => `${a} ready`, agentWorking: (a, n) => `${a} is working on #${n}`, agentBusy: (a) => `${a} is working`, agentWaiting: (a) => `${a} is waiting for you`,
    queue: (n) => `${n} waiting`, questions: (n) => `${n} question${n === 1 ? '' : 's'} for you`, review: (n) => `${n} to check`,
    older: (n) => `${n} earlier ${n === 1 ? 'entry' : 'entries'}`, fewer: 'Show fewer', edit: 'Edit', fold: 'Collapse', unfold: 'Expand', closeBox: 'Close box', moveBox: 'Drag to move',
    more: (n) => `+ ${n} more`, unlink: 'Detach from the group (or drag with Alt)', undock: 'Float the panel (or drag its header)', dockSide: 'Dock to the nearest side (or drag to a screen edge)',
    newComment: 'New comment (Alt+C)', newNote: 'New note', openRail: 'Open comments',
    color: 'Insert a colour (or type #color)', colorCode: 'Colour code (HEX, rgb(), hsl(), oklch() …)', colorPick: 'Pick from the screen', insert: 'Insert', colorFail: 'The colour picker could not be loaded – restart the pinpoint server.',
    image: 'Attach images (or paste, or drop them here)', capture: 'Capture the element (the browser asks for permission)', removeImage: 'Remove image', imageN: (n) => `Image ${n}`, imageBad: 'This image cannot be used (PNG, JPEG, WebP or GIF, up to 5 MB).', imageMax: `No more than ${MAX_IMAGES} images`, elements: 'Element names',
    notes: 'Notes', notesPh: 'Ideas, notes, things for later … – saved automatically to the file below; the agent reads them from there.',
    notesSaved: 'Saved', notesSaving: 'Saving …', notesUnsaved: 'Not saved yet', notesOffline: 'Not saved – server not reachable',
    notesConflict: 'The file was changed elsewhere (e.g. by the agent) while you were typing.', notesTake: 'Load theirs (drop my change)', notesKeep: 'Keep mine (overwrite)',
  },
  de: {
    comment: 'Kommentar', comments: 'Kommentare', mode: 'Kommentar-Modus (Alt+C) – Element anklicken, Shift+Klick für mehrere, Esc beendet',
    placeholder: 'Was soll sich ändern? Präfix optional: D: … · C!: … · ?: …', screen: 'Ganzer Screen',
    save: 'Speichern', cancel: 'Abbrechen', reply: 'Antworten', replyPh: 'Antwort …', resolve: 'Erledigt', reopen: 'Wieder öffnen',
    show: 'Zum Element', wasNamed: (n) => `Hieß beim Kommentieren ${n}`, open: 'Seite öffnen', others: (n) => `+ ${n} auf anderen Seiten`, del: 'Löschen', delConfirm: 'Wirklich löschen?',
    typeSearch: 'tippen zum Suchen oder Anlegen', newType: (w) => `+ Neuer Typ „${w}“`, compact: 'Kompakt', dock: 'Panel auf die andere Seite', resize: 'Ziehen für andere Breite', filterOpen: 'Offen', filterAll: 'Alle', filterResolved: 'Erledigt',
    filterHere: 'Nur diese Seite', none: 'Keine Kommentare.', notFound: 'Element nicht gefunden', ai: 'KI', you: 'Designer',
    offline: 'pinpoint-Server nicht erreichbar – Kommentare werden nicht gespeichert.', blocker: 'Blocker', close: 'Schließen',
    pick: 'Typ wählen', screenLabel: 'Screen',
    draft: 'Entwurf', collect: 'Sammeln, dann senden', collectHint: 'Neue Kommentare bleiben Entwürfe, bis du die Runde sendest – der Agent sieht sie noch nicht',
    sendRound: (n) => `Runde senden (${n})`, sendOne: 'Jetzt senden', noDrafts: 'Keine Entwürfe', statusMore: 'Agent-Status zeigen', statusLess: 'Agent-Status ausblenden', resizeComposer: 'Ziehen für andere Größe',
    agentOff: 'Agent nicht live verbunden', agentOffHint: 'Gesendete Kommentare holt der Agent bei seiner nächsten Abfrage',
    agentIdle: (a) => `${a} bereit`, agentWorking: (a, n) => `${a} arbeitet an #${n}`, agentBusy: (a) => `${a} arbeitet`, agentWaiting: (a) => `${a} wartet auf dich`,
    queue: (n) => `${n} in der Warteschlange`, questions: (n) => `${n} Rückfrage${n === 1 ? '' : 'n'} an dich`, review: (n) => `${n} zu prüfen`,
    older: (n) => `${n} frühere${n === 1 ? 'r Eintrag' : ' Einträge'}`, fewer: 'Weniger anzeigen', edit: 'Bearbeiten', fold: 'Einklappen', unfold: 'Aufklappen', closeBox: 'Box schließen', moveBox: 'Ziehen zum Verschieben',
    more: (n) => `+ ${n} weitere`, unlink: 'Aus der Gruppe lösen (oder mit Alt ziehen)', undock: 'Panel lösen, frei schwebend (oder am Kopf wegziehen)', dockSide: 'An den nächsten Rand andocken (oder an einen Bildschirmrand ziehen)',
    newComment: 'Neuer Kommentar (Alt+C)', newNote: 'Neue Notiz', openRail: 'Kommentare öffnen',
    color: 'Farbe einfügen (oder #farbe tippen)', colorCode: 'Farbcode (HEX, rgb(), hsl(), oklch() …)', colorPick: 'Vom Bildschirm aufnehmen', insert: 'Einfügen', colorFail: 'Der Color Picker ließ sich nicht laden – pinpoint-Server neu starten.',
    image: 'Bilder anhängen (oder einfügen bzw. hierher ziehen)', capture: 'Element aufnehmen (der Browser fragt um Erlaubnis)', removeImage: 'Bild entfernen', imageN: (n) => `Bild ${n}`, imageBad: 'Dieses Bild geht nicht (PNG, JPEG, WebP oder GIF, bis 5 MB).', imageMax: `Höchstens ${MAX_IMAGES} Bilder`, elements: 'Elementnamen',
    notes: 'Notizen', notesPh: 'Ideen, Notizen, Dinge für später … – wird automatisch in die Datei unten gespeichert; der Agent liest sie von dort.',
    notesSaved: 'Gespeichert', notesSaving: 'Speichert …', notesUnsaved: 'Noch nicht gespeichert', notesOffline: 'Nicht gespeichert – Server nicht erreichbar',
    notesConflict: 'Die Datei wurde woanders geändert (z. B. vom Agenten), während du getippt hast.', notesTake: 'Deren Fassung laden (meine verwerfen)', notesKeep: 'Meine behalten (überschreiben)',
  },
};

const TYPE_COLOR = {
  design: '#2563eb', content: '#7c3aed', logic: '#0d9488', decision: '#d97706', question: '#64748b',
  bug: '#dc2626', a11y: '#059669', idea: '#ca8a04', manual: '#475569',
};
const CUSTOM_COLORS = ['#be185d', '#4f46e5', '#0891b2', '#65a30d', '#c2410c', '#9333ea', '#0369a1', '#a16207'];
/** Built-in types have fixed colours; a custom type always gets the same colour from its name. */
function typeColor(type) {
  if (TYPE_COLOR[type]) return TYPE_COLOR[type];
  if (!type) return '#334155';
  let h = 0;
  for (const ch of type) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return CUSTOM_COLORS[h % CUSTOM_COLORS.length];
}
// Cursor in comment mode: "add_comment" from Google Material Symbols (Apache 2.0), white halo for any background; hotspot at the tail.
const ADD_COMMENT = 'M440-400h80v-120h120v-80H520v-120h-80v120H320v80h120v120ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H240L80-80Z'; // filled; the plus is a cut-out
const BLUE = '#2563eb';
// More Material Symbols (Apache 2.0): sparkle for the agent, note, panel.
const SPARKLE = 'm760-600-50-110-110-50 110-50 50-110 50 110 110 50-110 50-50 110Zm0 560-50-110-110-50 110-50 50-110 50 110 110 50-110 50-50 110ZM360-160 260-380 40-480l220-100 100-220 100 220 220 100-220 100-100 220Z';
const NOTE = 'M160-400v-80h280v80H160Zm0-160v-80h440v80H160Zm0-160v-80h440v80H160Zm360 560v-123l221-220q9-9 20-13t22-4q12 0 23 4.5t20 13.5l37 37q8 9 12.5 20t4.5 22q0 11-4 22.5T863-380L643-160H520Zm263-224 37-39-37-37-38 38 38 38Z';
const PANEL_RIGHT = 'M460-320v-320L300-480l160 160ZM200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm440-80h120v-560H640v560Zm-80 0v-560H200v560h360Zm80 0h120-120Z';
const PANEL_LEFT = 'M500-640v320l160-160-160-160ZM200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm120-80v-560H200v560h120Zm80 0h360v-560H400v560Zm-80 0H200h120Z';
const LINK_OFF = 'm770-302-60-62q40-11 65-42.5t25-73.5q0-50-35-85t-85-35H520v-80h160q83 0 141.5 58.5T880-480q0 57-29.5 105T770-302ZM634-440l-80-80h86v80h-6ZM792-56 56-792l56-56 736 736-56 56ZM440-280H280q-83 0-141.5-58.5T80-480q0-69 42-123t108-71l74 74h-24q-50 0-85 35t-35 85q0 50 35 85t85 35h160v80ZM320-440v-80h65l79 80H320Z';
const UNDOCK = 'M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-480H160v480Zm0 0v-480 480Zm280-40h320v-240H440v240Zm80-80v-80h160v80H520Z';
const SNAP = 12; // px: boxes and the panel stick together closer than this
// Material Symbols (Apache 2.0), outlined: the small icons in cards, panel and buttons.
const EDIT = 'M200-200h57l391-391-57-57-391 391v57Zm-80 80v-170l528-527q12-11 26.5-17t30.5-6q16 0 31 6t26 18l55 56q12 11 17.5 26t5.5 30q0 16-5.5 30.5T817-647L290-120H120Zm640-584-56-56 56 56Zm-141 85-28-29 57 57-29-28Z';
const DELETE = 'M280-120q-33 0-56.5-23.5T200-200v-520h-40v-80h200v-40h240v40h200v80h-40v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM360-280h80v-360h-80v360Zm160 0h80v-360h-80v360ZM280-720v520-520Z';
const ARROW_UP = 'M480-528 296-344l-56-56 240-240 240 240-56 56-184-184Z';
const CLOSE = 'm256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z';
const CHEVRON_RIGHT = 'M504-480 320-664l56-56 240 240-240 240-56-56 184-184Z';
const EXPAND_MORE = 'M480-345 240-585l56-56 184 184 184-184 56 56-240 240Z';
const CHECK = 'M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z';
const ADD = 'M440-440H200v-80h240v-240h80v240h240v80H520v240h-80v-240Z';
const PALETTE = 'M480-80q-82 0-155-31.5t-127.5-86Q143-252 111.5-325T80-480q0-85 32-158t87.5-127q55.5-54 130-84.5T489-880q79 0 150 26.5T763.5-780q53.5 47 85 111.5T880-527q0 108-63 170.5T650-294h-75q-18 0-31 14t-13 31q0 27 14.5 46t14.5 44q0 38-21 58.5T480-80Zm0-400Zm-233 26q20 0 35-15t15-35q0-20-15-35t-35-15q-20 0-35 15t-15 35q0 20 15 35t35 15Zm126-170q20 0 35-15t15-35q0-20-15-35t-35-15q-20 0-35 15t-15 35q0 20 15 35t35 15Zm214 0q20 0 35-15t15-35q0-20-15-35t-35-15q-20 0-35 15t-15 35q0 20 15 35t35 15Zm131 170q20 0 35-15t15-35q0-20-15-35t-35-15q-20 0-35 15t-15 35q0 20 15 35t35 15ZM480-140q11 0 15.5-4.5T500-159q0-14-14.5-26T471-238q0-46 30-81t76-35h73q76 0 123-44.5T820-527q0-132-100-212.5T489-820q-146 0-247.5 98.5T140-480q0 141 99.5 240.5T480-140Z';
const COLORIZE = 'M120-120v-168l377-377-72-72 41-41 92 92 142-142q5-5 11-8t12-3q6 0 12 3t12 8l81 81q5 6 8 12t3 12q0 6-3 12t-8 11L686-558l92 92-41 41-72-72-377 377H120Zm60-60h87l355-355-87-87-355 355v87Zm463-420 124-124-43-43-124 124 43 43Zm0 0-43-43 43 43Z';
const IMAGE = 'M180-120q-24 0-42-18t-18-42v-600q0-24 18-42t42-18h600q24 0 42 18t18 42v600q0 24-18 42t-42 18H180Zm0-60h600v-600H180v600Zm56-97h489L578-473 446-302l-93-127-117 152Zm-56 97v-600 600Z';
const CAPTURE = 'M700-60v-140H560v-60h140v-140h60v140h140v60H760v140h-60ZM200-200v-200h60v140h140v60H200Zm0-360v-200h200v60H260v140h-60Zm500 0v-140H560v-60h200v200h-60Z';
const icon = (d, size = 20) => `<svg viewBox="0 -960 960 960" width="${size}" height="${size}" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
/** A pin: the add-comment speech bubble (tail bottom left, pointing at the element), w × h body + tail. */
function bubble(w, h, tail = 6, r = 5) {
  return `M${r},0 H${w - r} Q${w},0 ${w},${r} V${h - r} Q${w},${h} ${w - r},${h} H${tail + 2} L0,${h + tail} V${r} Q0,0 ${r},0 Z`;
}
const ADD_COMMENT_ICON = `<svg viewBox="0 -960 960 960" width="20" height="20" aria-hidden="true"><path d="${ADD_COMMENT}" fill="currentColor"/></svg>`;
const BUBBLE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="-40 -1000 1040 1040"><path d="${ADD_COMMENT}" fill="#fff" stroke="#fff" stroke-width="90" stroke-linejoin="round"/><path d="${ADD_COMMENT}" fill="${BLUE}"/></svg>`)}") 3 25, crosshair`;
const THREAD_TAIL = 3; // entries shown per thread (comment + replies); older ones fold away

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
    this.newTypes = []; // custom types created in the composer, not yet saved with a comment
    this.typeMenu = null; // { q, i } while the type chip is being edited
    this.folded = new Set(); // cards collapsed one by one
    this.toggled = null; // { id, top }: card just opened or folded in the panel; it stays where it is on screen
    this.railPad = { top: 0, bottom: 0 }; // extra room in the list so that works at its very start and end, too
    this.railShown = null; // selected card the list has already scrolled to
    this.replies = new Map(); // typed, unsent replies in the panel (survive folding and re-rendering)
    this.expanded = new Set(); // threads showing all entries, not just the last THREAD_TAIL
    this.editing = null; // id of the comment whose text is being edited
    this.floats = new Map(); // comment boxes outside the panel, opened from their pin
    try { for (const [id, f] of Object.entries(JSON.parse(localStorage.getItem(FLOATS_KEY) || '{}'))) this.floats.set(id, f); } catch {}
    this.zTop = 1;
    this.picked = []; // elements collected with Shift+click before the composer opens
    let prefs = {};
    try { prefs = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'); } catch {}
    this.dockPref = prefs.dock === 'left' ? 'left' : 'right'; // chosen with the dock button
    this.dock = this.dockPref; // current side; may flip to keep a selected element visible
    this.width = Math.max(280, Math.min(Number(prefs.width) || 400, 720));
    this.floating = !!prefs.floating; // panel as a free window instead of docked
    this.rail = { x: 80, y: 60, h: Math.round(innerHeight * 0.7), ...(prefs.rail || {}) };
    this.compact = !!prefs.compact;
    this.collect = prefs.collect !== false; // new comments are drafts until the round is sent
    this.statusOpen = prefs.statusOpen !== false; // status area in the panel: agent line and counts shown
    this.composerSize = prefs.composer && Number(prefs.composer.w) ? { w: Number(prefs.composer.w), h: Number(prefs.composer.h) || 0 } : null; // resized by hand
    this.view = prefs.view === 'notes' ? 'notes' : 'comments'; // panel tab
    this.notes = { text: '', version: null, file: '', loaded: false, dirty: false, saving: false, offline: false, conflict: null };
    this.pics = new Map(); // images not sent yet: 'compose' or comment id (reply) → [{ blob, url, w, h, kind }]
    this.picker = null; // open colour picker: { ta, start, end, code }
    this.names = null; // open menu with element names: { ta, start, end, items, i }
    this.lastColor = '#2563eb';
    this.agent = null; // agent status from <store>.agent.json
    this.agentKey = '';
  }

  saveFloats() {
    try { localStorage.setItem(FLOATS_KEY, JSON.stringify(Object.fromEntries(this.floats))); } catch {}
  }

  savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ dock: this.dockPref, width: this.width, compact: this.compact, collect: this.collect, view: this.view, floating: this.floating, rail: this.rail, statusOpen: this.statusOpen, composer: this.composerSize })); } catch {}
  }

  connectedCallback() {
    const src = document.querySelector('script[src*="/__pinpoint/client.js"]');
    this.lang = uiLang(src?.dataset.lang || navigator.language);
    this.t = UI[this.lang];
    this.root = this.attachShadow({ mode: 'open' });
    this.root.innerHTML = `<style>${STYLES}</style>
      <div class="layer"><div class="hl" hidden></div><div class="hlname" hidden></div><svg class="marks" aria-hidden="true"></svg><div class="pins"></div></div><svg class="links" aria-hidden="true"></svg>
      <div class="banner" hidden></div>
      <div class="floats"></div>
      <div class="dockhint" hidden></div>
      <div class="composer" hidden></div>
      <aside class="panel" hidden></aside>
      <ul class="menu names" role="listbox" aria-label="${esc(this.t.elements)}" hidden></ul>
      <div class="picker" role="dialog" aria-label="${esc(this.t.color)}" hidden></div>
      <div class="fab" role="toolbar" aria-label="pinpoint">
        <button type="button" class="fb spark off" data-a="fab-status">${icon(SPARKLE, 18)}<span class="badge-n" hidden></span></button>
        <button type="button" class="fb main" data-a="fab-comment" title="${esc(this.t.newComment)}" aria-label="${esc(this.t.newComment)}">${ADD_COMMENT_ICON}<span class="count">0</span></button>
        <button type="button" class="fb note" data-a="fab-note" title="${esc(this.t.newNote)}" aria-label="${esc(this.t.newNote)}">${icon(NOTE)}<span class="count">0</span></button>
        <button type="button" class="fb rail" data-a="fab-rail" title="${esc(this.t.openRail)}" aria-label="${esc(this.t.openRail)}">${icon(PANEL_RIGHT)}</button>
      </div>`;
    this.$ = (s) => this.root.querySelector(s);
    this.root.addEventListener('click', (e) => this.onAction(e));
    this.root.addEventListener('mouseover', (e) => this.onPinHover(e));
    this.root.addEventListener('input', (e) => this.onInput(e));
    this.root.addEventListener('change', (e) => this.onChange(e));
    this.root.addEventListener('scroll', () => this.schedule(), true); // panel list (scroll does not leave the shadow root)
    this.$('.panel').addEventListener('pointerleave', () => this.releaseRail());
    this.$('.panel').addEventListener('wheel', (e) => this.onPanelWheel(e), { passive: false });
    this.root.addEventListener('paste', (e) => this.onFiles(e, e.clipboardData));
    this.root.addEventListener('dragover', (e) => { if (this.picsKey(e.target) && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    this.root.addEventListener('drop', (e) => this.onFiles(e, e.dataTransfer));
    addEventListener('pointerdown', (e) => {
      const inside = (el) => e.composedPath().includes(el);
      if (this.picker && !inside(this.$('.picker'))) this.closePicker();
      if (this.names && !inside(this.$('.names'))) this.closeNames();
    }, true);
    this.root.addEventListener('keydown', (e) => {
      if (this.names && this.onNamesKey(e)) return;
      if (this.picker && this.onPickerKey(e)) return;
      if (e.target.matches?.('.chip') && this.onChipKey(e)) return;
      if (e.target.matches?.('.notes textarea')) {
        if ((e.metaKey || e.ctrlKey) && (e.key === 'Enter' || e.key === 's')) { e.preventDefault(); this.saveNotes(); }
        return;
      }
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && e.target.matches?.('textarea.edit')) { e.preventDefault(); this.onAction({ target: e.target.closest('.card').querySelector('[data-a="edit-save"]') }); }
      else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.target.closest('.composer') ? this.save() : this.onAction({ target: e.target.closest('.card')?.querySelector('[data-a="reply"]') }); }
      else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.card.mini')) { e.preventDefault(); this.onAction({ target: e.target }); }
      if (e.key === 'Escape') { e.stopPropagation(); this.closeComposer(); }
    });
    this.root.addEventListener('focusin', (e) => { if (e.target.matches('.chip')) this.openTypeMenu(); });
    this.root.addEventListener('focusout', (e) => { if (e.target.matches('.chip')) this.closeTypeMenu(); });
    this.root.addEventListener('mousedown', (e) => { if (e.target.closest('.menu')) e.preventDefault(); }); // keep focus in the chip
    this.root.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.grip')) return this.startResize(e);
      if (e.target.closest('.composer .cgrip')) return this.dragComposer(e, true);
      if (e.target.closest('.composer .who')) return this.dragComposer(e, false);
      if (e.target.closest('.panel .rh')) return this.dragRail(e, e.target.closest('.rh').dataset.e);
      if (e.target.closest('.panel .head') && !e.target.closest('button, select, a, input, textarea, [role="tab"]')) return this.dragRail(e, 'move');
      const box = e.target.closest('.floats .float'); // not the floating panel: it has the class too and must keep its layer
      if (!box) return;
      box.style.zIndex = String(++this.zTop);
      if (e.target.closest('.rh')) this.dragFloat(e, box, e.target.closest('.rh').dataset.e);
      else if (e.target.closest('.float header, .float .mini') && !e.target.closest('button, select, a, input, textarea')) this.dragFloat(e, box, 'move', e.altKey);
    });
    // Double-click on a box's or card's header folds it (a folded box opens with one click).
    this.root.addEventListener('dblclick', (e) => {
      if (Date.now() - (this.unfoldedAt || 0) < 600) return;
      const head = e.target.closest('.card header');
      if (!head || e.target.closest('button, select, a, input, textarea')) return;
      this.onAction({ target: head.querySelector('[data-a="fold"]') });
    });
    addEventListener('keydown', (e) => this.onKey(e), true);
    addEventListener('mousemove', (e) => this.onMove(e), true);
    addEventListener('click', (e) => this.onPick(e), true);
    addEventListener('scroll', () => this.schedule(), true);
    addEventListener('resize', () => { this.placeRail(); this.placeFloats(); this.schedule(); });
    for (const fn of ['pushState', 'replaceState']) {
      const orig = history[fn];
      history[fn] = (...a) => { const r = orig.apply(history, a); setTimeout(() => this.onRoute(), 0); return r; };
    }
    addEventListener('popstate', () => this.onRoute());
    addEventListener('hashchange', () => this.onRoute());
    new MutationObserver(() => this.schedule()).observe(document.body, { childList: true, subtree: true });
    this.load().then(() => this.jumpAfterLoad());
    this.loadNotes();
    setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (!this.compose && !this.editing && !this.picker && !this.names) this.load();
      this.loadNotes(); // also with the panel closed: the button bar shows the count
    }, 4000);
    addEventListener('pagehide', () => this.saveNotes({ keepalive: true }));
  }

  // ---------- data ----------
  async load() {
    try {
      const r = await fetch(API, { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      const data = await r.json();
      this.setOffline(false);
      const { heartbeatAt, ...agent } = data.agent || {};
      const agentKey = JSON.stringify(agent);
      const agentChanged = agentKey !== this.agentKey;
      this.agent = data.agent || null;
      this.agentKey = agentKey;
      if (data.updatedAt === this.updatedAt) { if (agentChanged) { this.renderStatus(); this.renderFab(); } return; } // status only: keep typed replies
      this.updatedAt = data.updatedAt;
      this.comments = data.comments || [];
      for (const c of this.comments) if (c.draft && c.status !== 'open') delete c.draft; // answered before the round was sent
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

  /** Name of an element in its component (see src/schema.js); the page's BEM blocks are collected at most once a second. */
  nameOf(el) {
    if (!this.blocks || Date.now() - this.blocksAt > 1000) { this.blocks = pageBlocks(document); this.blocksAt = Date.now(); }
    return nameOf(el, this.blocks);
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
      label: lbl || `<${tag}>`, ...this.nameOf(el), section: this.section(el), textSnippet: snippet,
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
    if (e.key === 'Escape' && (this.typeMenu || this.picker || this.names)) return; // the type menu closes first (handled in the shadow root)
    if (e.altKey && (e.code === 'KeyC') && !e.composedPath()[0]?.matches?.('.notes textarea')) { e.preventDefault(); this.setMode(!this.mode); }
    else if (e.key === 'Escape' && (this.mode || this.compose)) { this.closeComposer(); this.setMode(false); }
  }

  setMode(on) {
    this.mode = on;
    if (on && this.view !== 'comments') { this.view = 'comments'; this.savePrefs(); this.renderPanel(); }
    if (!document.getElementById('pinpoint-cursor')) {
      const st = document.createElement('style');
      st.id = 'pinpoint-cursor';
      st.textContent = `html.pinpoint-mode, html.pinpoint-mode * { cursor: ${BUBBLE_CURSOR} !important; }`;
      document.head.appendChild(st);
    }
    document.documentElement.classList.toggle('pinpoint-mode', on);
    this.$('.fab .main').classList.toggle('on', on);
    if (!on) { this.highlight(null); if (this.picked.length) { this.picked = []; this.renderLinks(); } }
    if (on) this.banner(this.t.mode);
  }

  onMove(e) {
    if (!this.mode || (this.compose && !e.shiftKey)) return;
    this.highlight(this.pickAt(e.clientX, e.clientY), true);
  }

  onPick(e) {
    if (!this.mode || (this.compose && !e.shiftKey)) return;
    if (e.composedPath().includes(this)) return;
    e.preventDefault();
    e.stopPropagation();
    const el = this.pickAt(e.clientX, e.clientY);
    if (!el) return;
    const toggle = (list) => (list.includes(el) ? list.filter((x) => x !== el) : [...list, el]);
    if (this.compose) { // Shift+click while writing: add or remove an element
      if (el !== this.compose.el) { this.compose.also = toggle(this.compose.also); this.renderWho(); this.renderLinks(); }
      return;
    }
    if (e.shiftKey) { this.picked = toggle(this.picked); this.renderLinks(); return; }
    const all = [...this.picked.filter((x) => x !== el && x.isConnected), el];
    this.picked = [];
    const first = all[0];
    const r = first.getBoundingClientRect();
    this.openComposer(first, first === el ? e.clientX : r.left + r.width / 2, first === el ? e.clientY : r.top + r.height / 2, all.slice(1));
  }

  /** Composer header: the element, and how many more the comment is about. */
  renderWho() {
    const c = this.compose, who = this.$('.composer .who');
    if (!c || !who) return;
    who.title = `${displayName(c.target, { full: true })}\n${c.target.role} · ${c.target.label}`;
    who.textContent = `${c.target.name || c.target.path ? displayName(c.target) : `${c.target.role} · ${c.target.label}`}${c.also.length ? ` ${this.t.more(c.also.length)}` : ''}`;
  }

  /** The elements a comment is about: its target and any `also` (same page). */
  elementsOf(c) {
    const g = c?.target;
    if (!g || g.kind !== 'element') return [];
    return [g, ...(g.also || []).map((a) => ({ kind: 'element', route: g.route, ...a }))].map((t) => this.resolve(t)).filter(Boolean);
  }

  /** Frame around an element; named: with its name and the components around it (comment mode). */
  highlight(el, named = false) {
    const hl = this.$('.hl'), tip = this.$('.hlname');
    tip.hidden = !el || !named;
    if (!el) { hl.hidden = true; return; }
    const r = el.getBoundingClientRect();
    Object.assign(hl.style, { left: `${r.left - 2}px`, top: `${r.top - 2}px`, width: `${r.width + 4}px`, height: `${r.height + 4}px` });
    hl.hidden = false;
    if (!named) return;
    if (this.tipFor !== el) { this.tipFor = el; tip.textContent = displayName(this.targetFor(el, 0, 0), { full: true }); }
    // Above the frame; below it if there is no room; inside if the element fills the window.
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const top = r.top - h - 4 >= 0 ? r.top - h - 4 : r.bottom + 4 + h <= innerHeight ? r.bottom + 4 : Math.max(4, r.top + 4);
    Object.assign(tip.style, { left: `${Math.max(4, Math.min(r.left - 2, innerWidth - w - 4))}px`, top: `${top}px` });
  }

  openComposer(el, x, y, also = []) {
    this.compose = { el, target: this.targetFor(el, x, y), type: null, blocker: false, screen: false, also };
    this.highlight(el);
    const c = this.$('.composer');
    c.innerHTML = `
      <div class="who"></div>
      <div class="typepick"><input class="chip" role="combobox" aria-label="${esc(this.t.pick)}" aria-expanded="false" aria-controls="pp-types" autocomplete="off" spellcheck="false"><ul class="menu" id="pp-types" role="listbox" hidden></ul></div>
      <textarea rows="4" placeholder="${esc(this.t.placeholder)}"></textarea>
      <div class="foot">${this.picsHtml('compose')}<div class="checks"><label class="row"><input type="checkbox" data-f="blocker"> ${esc(this.t.blocker)}</label>
        <label class="row"><input type="checkbox" data-f="screen"> ${esc(this.t.screen)}</label>${this.toolsHtml()}</div></div>
      <div class="actions"><button type="button" data-a="cancel">${esc(this.t.cancel)}</button><button type="button" class="primary" data-a="save">${esc(this.t.save)}</button></div>
      <div class="cgrip" title="${esc(this.t.resizeComposer)}" aria-hidden="true"></div>`;
    this.renderWho();
    c.style.width = this.composerSize ? `${this.composerSize.w}px` : '';
    c.style.height = this.composerSize?.h ? `${this.composerSize.h}px` : '';
    c.hidden = false;
    this.placeComposer(x, y);
    this.setType('design');
    this.renderLinks();
    c.querySelector('textarea').focus();
  }

  /** Put the open composer next to its element, clear of the panel (x, y: where the element was clicked). */
  placeComposer(x, y) {
    const c = this.$('.composer'), el = this.compose?.el;
    if (!el || c.hidden) return;
    const r = el.getBoundingClientRect();
    const pos = this.besideRect(r, c.offsetWidth || 340, c.offsetHeight || 240, x ?? r.left + r.width / 2, y ?? r.top + r.height / 2);
    c.style.left = `${pos.left}px`;
    c.style.top = `${pos.top}px`;
  }

  /** Place a box of w×h next to rect r (right, left, below, above) so the element stays visible; else near the click. */
  besideRect(r, w, h, x, y) {
    const gap = 72, m = 8;
    // The open panel is off limits, so the composer never covers the thread list (nor the floating panel's header).
    const lo = this.panelOpen && !this.floating && this.dock === 'left' ? this.panelWidth() : 0;
    const hi = this.panelOpen && !this.floating && this.dock === 'right' ? innerWidth - this.panelWidth() : innerWidth;
    const rail = this.panelOpen && this.floating ? this.$('.panel').getBoundingClientRect() : null;
    const free = (p) => !rail || p.left + w <= rail.left || p.left >= rail.right || p.top + h <= rail.top || p.top >= rail.bottom;
    const clampTop = (t) => Math.min(Math.max(m, t), innerHeight - h - m);
    const clampLeft = (l) => Math.min(Math.max(lo + m, l), hi - w - m);
    const tries = [
      r.right + gap + w + m <= hi && { left: r.right + gap, top: clampTop(r.top - 40) },
      r.left - gap - w - m >= lo && { left: r.left - gap - w, top: clampTop(r.top - 40) },
      r.bottom + gap + h + m <= innerHeight && { left: clampLeft(r.left), top: r.bottom + gap },
      r.top - gap - h - m >= 0 && { left: clampLeft(r.left), top: r.top - gap - h },
      // beside the floating panel, still close to the element
      rail && rail.right + m + w + m <= hi && { left: rail.right + m, top: clampTop(r.top - 40) },
      rail && rail.left - m - w - m >= lo && { left: rail.left - m - w, top: clampTop(r.top - 40) },
    ].filter(Boolean);
    return tries.find(free) || tries[0] || { left: clampLeft(x + 12), top: clampTop(y + 12) };
  }

  /** Composer: drag it by its header, or resize it by the corner grip (the size is kept for the next comment). */
  dragComposer(e, resize) {
    e.preventDefault();
    const c = this.$('.composer'), r0 = c.getBoundingClientRect(), start = { x: e.clientX, y: e.clientY };
    const move = (ev) => {
      const dx = ev.clientX - start.x, dy = ev.clientY - start.y;
      if (resize) {
        c.style.width = `${Math.round(Math.max(280, Math.min(r0.width + dx, innerWidth - r0.left - 8)))}px`;
        c.style.height = `${Math.round(Math.max(220, Math.min(r0.height + dy, innerHeight - r0.top - 8)))}px`;
      } else {
        c.style.left = `${Math.round(Math.min(Math.max(8 - r0.width + 60, r0.left + dx), innerWidth - 60))}px`;
        c.style.top = `${Math.round(Math.min(Math.max(0, r0.top + dy), innerHeight - 40))}px`;
      }
      this.renderLinks();
    };
    const up = () => {
      removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true);
      if (resize) { this.composerSize = { w: c.offsetWidth, h: c.offsetHeight }; this.savePrefs(); }
      c.querySelector('textarea')?.focus();
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
  }

  setType(type) {
    if (!this.compose) return;
    this.compose.type = type;
    const chip = this.$('.composer .chip');
    if (chip) {
      chip.style.setProperty('--c', typeColor(type));
      if (!this.typeMenu) chip.value = this.typeName(type);
      chip.size = Math.max(6, chip.value.length + 2);
    }
    this.renderLinks();
  }

  typeName(type) { return isCustomType(type) ? type : `${typeCode(type)} ${label(type, this.lang)}`; }

  /** Custom types: the ones in the store, plus any created in the composer but not saved yet. */
  customTypes() {
    return [...new Set([...this.comments.map((c) => c.type).filter(isCustomType), ...this.newTypes])];
  }

  /** Menu entries for a query: built-in types (by code, name, alias, label in any language), custom types, then "+ New". */
  typeOptions(q) {
    const ql = q.trim().toLowerCase();
    const all = [
      ...Object.keys(TYPES).map((k) => ({ v: k, words: [k, ...TYPES[k], label(k, 'en'), label(k, 'de')] })),
      ...this.customTypes().map((k) => ({ v: k, words: [k] })),
    ];
    const opts = ql ? all.filter((o) => o.words.some((w) => w.toLowerCase().startsWith(ql))) : all;
    const word = customType(q);
    if (word && !all.some((o) => o.words.some((w) => w.toLowerCase() === word))) opts.push({ v: word, isNew: true });
    return opts;
  }

  openTypeMenu() {
    if (!this.compose) return;
    const chip = this.$('.composer .chip');
    this.typeMenu = { q: '', i: 0 };
    chip.placeholder = `${this.typeName(this.compose.type)} – ${this.t.typeSearch}`;
    chip.value = '';
    chip.size = Math.max(6, chip.placeholder.length);
    this.renderTypeMenu();
  }

  closeTypeMenu() {
    this.typeMenu = null;
    const menu = this.$('.composer .menu');
    if (menu) menu.hidden = true;
    this.$('.composer .chip')?.setAttribute('aria-expanded', 'false');
    if (this.compose) this.setType(this.compose.type);
  }

  renderTypeMenu() {
    const menu = this.$('.composer .menu');
    if (!menu || !this.typeMenu) return;
    const opts = this.typeOptions(this.typeMenu.q);
    this.typeMenu.i = Math.min(this.typeMenu.i, Math.max(0, opts.length - 1));
    menu.innerHTML = opts.map((o, i) => `<li role="option" id="pp-t-${i}" data-a="pick" data-v="${esc(o.v)}"${o.isNew ? ' data-new="1"' : ''} aria-selected="${i === this.typeMenu.i}" style="--c:${typeColor(o.v)}">${o.isNew
      ? `<span class="new">${esc(this.t.newType(o.v))}</span>`
      : `<b>${esc(typeCode(o.v))}</b> ${esc(isCustomType(o.v) ? '' : label(o.v, this.lang))}`}</li>`).join('');
    menu.hidden = !opts.length;
    const chip = this.$('.composer .chip');
    chip.setAttribute('aria-expanded', String(!!opts.length));
    chip.setAttribute('aria-activedescendant', opts.length ? `pp-t-${this.typeMenu.i}` : '');
    menu.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }

  pickType(v, isNew) {
    if (isNew && !this.newTypes.includes(v)) this.newTypes.push(v);
    this.typeMenu = null;
    this.setType(v);
    this.$('.composer textarea').focus(); // blur closes the menu
  }

  /** Keys in the type chip; true when handled. */
  onChipKey(e) {
    if (!this.typeMenu) return false;
    const opts = this.typeOptions(this.typeMenu.q);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = opts.length || 1;
      this.typeMenu.i = (this.typeMenu.i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
      this.renderTypeMenu();
      return true;
    }
    if ((e.key === 'Enter' || e.key === 'Tab') && !e.metaKey && !e.ctrlKey && opts[this.typeMenu.i]) {
      e.preventDefault();
      const o = opts[this.typeMenu.i];
      this.pickType(o.v, o.isNew);
      return true;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.$('.composer textarea').focus();
      return true;
    }
    return false;
  }

  closeComposer() {
    this.compose = null;
    this.dropPics('compose');
    this.closePicker();
    this.closeNames();
    this.picked = [];
    this.typeMenu = null;
    this.newTypes = [];
    this.$('.composer').hidden = true;
    this.highlight(null);
    this.renderLinks();
  }

  async save() {
    const c = this.compose;
    if (!c) return;
    const text = this.$('.composer textarea').value.trim();
    if ((!text && !this.pics.has('compose')) || this.uploading) return;
    const attachments = await this.uploadPics('compose');
    if (!attachments || this.compose !== c) return;
    const extra = (el) => { const r = el.getBoundingClientRect(); const { selector, tag, role, label: lbl, name, path, section, textSnippet, rect, position } = this.targetFor(el, r.left + r.width / 2, r.top + r.height / 2); return { selector, tag, role, label: lbl, name, path, section, textSnippet, rect, position }; };
    const also = c.also.filter((el) => el.isConnected).map(extra);
    const target = c.screen ? { ...c.target, kind: 'screen', selector: undefined, tag: undefined, role: undefined, label: undefined, name: undefined, path: undefined, textSnippet: undefined, rect: undefined } : { ...c.target, ...(also.length ? { also } : {}) };
    const created = await this.call('POST', API, { text, type: c.type, blocker: c.blocker, target, source: 'web', draft: this.collect, attachments });
    if (created) { this.closeComposer(); this.selected = created.id; this.renderAll(); }
  }

  // ---------- colours, images and element names in a text ----------
  /** Text with a swatch in front of every colour code and element names (#card__title) set apart. */
  rich(text) {
    return textTokens(text, (n) => this.comments.some((c) => c.number === n)).map(({ t, v }) => (t === 'ref' ? `<span class="ref">${esc(v)}</span>`
      : t === 'color' && CSS.supports('color', v) ? `<span class="col"><i class="sw" style="--sw:${esc(v)}"></i>${esc(v)}</span>` : esc(v))).join('');
  }

  attachedHtml(x) {
    if (!x.attachments?.length) return '';
    return `<div class="att">${x.attachments.map((a, i) => { const src = esc(ASSETS + a.file.split('/').pop()); return `<a href="${src}" target="_blank" rel="noopener"><img src="${src}" alt="${esc(this.t.imageN(i + 1))}" loading="lazy"></a>`; }).join('')}</div>`;
  }

  /** Buttons under a text field: colour, image, capture (only where the browser allows it: HTTPS or localhost). */
  toolsHtml() {
    const b = (a, title, d) => `<button type="button" class="icon tool" data-a="${a}" title="${esc(title)}" aria-label="${esc(title)}">${icon(d, 16)}</button>`;
    return `<span class="tools">${b('color', this.t.color, PALETTE)}${b('image', this.t.image, IMAGE)}${navigator.mediaDevices?.getDisplayMedia ? b('capture', this.t.capture, CAPTURE) : ''}</span>`;
  }

  /** The text field a button belongs to: the composer's, or the card's reply field. */
  fieldOf(el) { return el.closest('.composer')?.querySelector('textarea') || el.closest('.card')?.querySelector(':scope > textarea:not(.edit)'); }

  /** Replace a range of a text field as if typed. */
  insertText(ta, start, end, text) {
    const before = ta.value.slice(0, start), after = ta.value.slice(end);
    const v = `${before && !/[\s(]$/.test(before) ? ' ' : ''}${text}${after && !/^[\s).,;:!?]/.test(after) ? ' ' : ''}`;
    ta.focus();
    ta.setRangeText(v, start, end, 'end');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /** After typing: "#color" opens the picker, "#…" the menu with the page's element names. */
  onWord(ta) {
    const end = ta.selectionStart;
    const m = ta.value.slice(0, end).match(/(?:^|[\s(])#([A-Za-z][\w-]*)?$/);
    const word = m ? m[1] || '' : null, start = end - (word?.length ?? 0) - 1;
    if (word !== null && /^(color|colour|farbe)$/i.test(word)) { this.closeNames(); this.openPicker(ta, start, end, { word: true }); return; }
    if (this.picker?.word) this.closePicker();
    if (word === null) return this.closeNames();
    const q = word.toLowerCase();
    if (!this.names) this.pageNames = pageNames(document);
    const hits = this.pageNames.filter((n) => n.toLowerCase().includes(q)).sort((a, b) => b.toLowerCase().startsWith(q) - a.toLowerCase().startsWith(q)).slice(0, 30);
    const color = this.lang === 'de' ? 'farbe' : 'color';
    const items = [...(color.startsWith(q) ? [color] : []), ...hits];
    if (!items.length) return this.closeNames();
    this.names = { ta, start, end, items, i: q ? 0 : -1 }; // a lone "#": Enter still makes a new line
    this.renderNames();
  }

  renderNames() {
    const ul = this.$('.names'), n = this.names;
    ul.innerHTML = n.items.map((v, i) => `<li role="option" data-a="name" data-v="${esc(v)}" aria-selected="${i === n.i}">${v === 'color' || v === 'farbe' ? icon(PALETTE, 14) : ''}#${esc(v)}</li>`).join('');
    ul.hidden = false;
    this.placeNear(ul, n.ta.getBoundingClientRect());
    ul.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }

  closeNames() { this.names = null; const ul = this.$('.names'); if (ul) ul.hidden = true; }

  onNamesKey(e) {
    const n = this.names;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') n.i = (n.i + (e.key === 'ArrowDown' ? 1 : n.i < 0 ? 0 : -1) + n.items.length) % n.items.length;
    else if ((e.key === 'Enter' || e.key === 'Tab') && n.i >= 0 && !e.metaKey && !e.ctrlKey) { e.preventDefault(); this.pickName(n.items[n.i]); return true; }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.closeNames(); return true; }
    else return false;
    e.preventDefault();
    this.renderNames();
    return true;
  }

  pickName(v) {
    const n = this.names;
    if (!n) return;
    this.closeNames();
    if (v === 'color' || v === 'farbe') return this.openPicker(n.ta, n.start, n.end, { focus: true });
    this.insertText(n.ta, n.start, n.end, `#${v} `);
    this.closeNames();
  }

  /** Put a popup below a rect, or above it if there is no room. */
  placeNear(el, r) {
    const w = el.offsetWidth, h = el.offsetHeight;
    const top = r.bottom + 4 + h <= innerHeight ? r.bottom + 4 : Math.max(4, r.top - 4 - h);
    Object.assign(el.style, { left: `${Math.max(4, Math.min(r.left, innerWidth - w - 4))}px`, top: `${top}px` });
  }

  /** Any CSS colour as #rrggbb, or null (keywords that depend on the page do not count). */
  toHex(v) {
    if (!v || /^(inherit|initial|unset|revert|revert-layer|currentcolor|transparent)$/i.test(v) || /var\(/i.test(v) || !CSS.supports('color', v)) return null;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.fillStyle = v;
    g.fillRect(0, 0, 1, 1);
    return `#${[...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n.toString(16).padStart(2, '0')).join('')}`;
  }

  /** Colour picker for a text field; start–end is the text it replaces. word: opened by typing, the focus stays in the text. */
  async openPicker(ta, start, end, { focus = false, word = false, at = ta } = {}) {
    const state = this.picker = { ta, start, end, word, code: this.lastColor };
    try {
      if (!customElements.get('pinpoint-color')) {
        const { HexBase } = await import('/__pinpoint/color.js');
        if (!customElements.get('pinpoint-color')) customElements.define('pinpoint-color', class extends HexBase {});
      }
    } catch { if (this.picker === state) this.picker = null; return this.banner(this.t.colorFail); }
    if (this.picker !== state) return;
    const p = this.$('.picker'), t = this.t;
    p.innerHTML = `<pinpoint-color></pinpoint-color>
      <div class="prow"><i class="sw"></i><input type="text" aria-label="${esc(t.colorCode)}" title="${esc(t.colorCode)}" spellcheck="false" autocomplete="off">${window.EyeDropper ? `<button type="button" class="icon" data-a="color-screen" title="${esc(t.colorPick)}" aria-label="${esc(t.colorPick)}">${icon(COLORIZE, 16)}</button>` : ''}</div>
      <button type="button" class="primary" data-a="color-insert">${esc(t.insert)}</button>`;
    p.querySelector('pinpoint-color').addEventListener('color-changed', (e) => this.setPickerCode(e.detail.value, 'field'));
    p.hidden = false;
    this.setPickerCode(this.lastColor);
    this.placeNear(p, at.getBoundingClientRect());
    if (focus) p.querySelector('input').select();
  }

  /** from: 'input' (typed) or 'field' (dragged) – the part the value came from is left alone. */
  setPickerCode(code, from) {
    if (!this.picker) return;
    const p = this.$('.picker'), input = p.querySelector('input'), hex = this.toHex(code.trim());
    if (from !== 'input') input.value = code;
    input.setAttribute('aria-invalid', String(!hex));
    p.querySelector('[data-a="color-insert"]').disabled = !hex;
    if (!hex) return;
    this.picker.code = /^[a-z]+$/i.test(code.trim()) ? hex : code.trim(); // "red" → its code, everything else as typed
    if (from !== 'field') p.querySelector('pinpoint-color').color = hex;
    p.querySelector('.sw').style.setProperty('--sw', code.trim());
  }

  async pickFromScreen() {
    try { const { sRGBHex } = await new EyeDropper().open(); this.setPickerCode(sRGBHex); } catch {} // Esc
  }

  insertColor() {
    const p = this.picker;
    if (!p || this.$('.picker [data-a="color-insert"]').disabled) return;
    this.lastColor = p.code;
    this.closePicker();
    if (p.ta.isConnected) this.insertText(p.ta, p.start, p.end, p.code);
  }

  closePicker() { this.picker = null; const p = this.$('.picker'); if (p) { p.hidden = true; p.innerHTML = ''; } }

  onPickerKey(e) {
    const inside = !!e.target.closest?.('.picker');
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const { ta } = this.picker; this.closePicker(); ta.focus(); return true; }
    if (!inside && this.picker.word && e.key === 'ArrowDown') { e.preventDefault(); this.$('.picker input')?.select(); return true; }
    if (inside && e.key === 'Enter' && !e.target.matches('button')) { e.preventDefault(); this.insertColor(); return true; }
    return inside;
  }

  /** Whose images: 'compose', a comment's id (its reply), or null. */
  picsKey(el) { return el.closest?.('.composer') ? 'compose' : el.closest?.('.card:not(.mini)')?.dataset.id || null; }

  picsHtml(key) {
    const list = this.pics.get(key) || [];
    return `<div class="pics" data-for="${esc(key)}"${list.length ? '' : ' hidden'}>${list.map((p, i) => `<span class="pic"><img src="${esc(p.url)}" alt="${esc(this.t.imageN(i + 1))}"><button type="button" class="icon" data-a="pic-remove" data-i="${i}" title="${esc(this.t.removeImage)}" aria-label="${esc(this.t.removeImage)}">${icon(CLOSE, 12)}</button></span>`).join('')}</div>`;
  }

  /** Update the previews in place (panel and box may show the same thread); typed text is untouched. */
  renderPics(key) {
    for (const el of this.root.querySelectorAll('.pics')) {
      if (el.dataset.for !== key) continue;
      const card = el.closest('.card');
      el.outerHTML = this.picsHtml(key);
      card?.classList.toggle('typing', this.pics.has(key) || !!card.querySelector(':scope > textarea:not(.edit)')?.value.trim());
    }
    this.renderLinks();
  }

  addPic(key, pic) {
    if (key === 'compose' ? !this.compose : !this.comments.some((c) => c.id === key)) return URL.revokeObjectURL(pic.url); // closed meanwhile
    const list = this.pics.get(key) || [];
    if (list.length >= MAX_IMAGES) { URL.revokeObjectURL(pic.url); return this.banner(this.t.imageMax); }
    this.pics.set(key, [...list, pic]);
    this.renderPics(key);
  }

  removePic(key, i) {
    const list = [...(this.pics.get(key) || [])];
    for (const p of list.splice(i, 1)) URL.revokeObjectURL(p.url);
    list.length ? this.pics.set(key, list) : this.pics.delete(key);
    this.renderPics(key);
  }

  dropPics(key) {
    for (const p of this.pics.get(key) || []) URL.revokeObjectURL(p.url);
    this.pics.delete(key);
  }

  /** Paste or drop: only if there are images and a field to attach them to; pasted text stays text. */
  onFiles(e, data) {
    const key = this.picsKey(e.target), files = [...(data?.files || [])];
    if (!key || !files.length || (e.type === 'paste' && data.types.includes('text/plain'))) return;
    e.preventDefault();
    this.addFiles(key, files);
  }

  chooseImages(key) {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', multiple: true });
    input.onchange = () => this.addFiles(key, [...input.files]);
    input.click();
  }

  async addFiles(key, files) {
    for (const f of files) {
      try { this.addPic(key, await this.prepareImage(f, f.type)); } catch { this.banner(this.t.imageBad); }
    }
  }

  /** Small images stay as they are; large ones are scaled down and saved as WebP (PNG where the browser cannot). */
  async prepareImage(source, type, kind = 'upload') {
    const bmp = source instanceof Blob ? await createImageBitmap(source) : source;
    let { width: w, height: h } = bmp, blob = source;
    const max = 5 * 1024 * 1024, k = Math.min(1, MAX_EDGE / Math.max(w, h));
    if (!(source instanceof Blob) || !/^image\/(png|jpeg|webp|gif)$/.test(type) || k < 1 || source.size > max) {
      w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
      const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
      cv.getContext('2d').drawImage(bmp, 0, 0, w, h);
      blob = await new Promise((ok) => cv.toBlob(ok, 'image/webp', 0.9));
    }
    if (!blob || blob.size > max) throw new Error('image');
    return { blob, w, h, kind, url: URL.createObjectURL(blob) };
  }

  /** Screenshot of the comment's element (the visible page for a screen comment), without pinpoint on it. */
  async capture(key) {
    const c = key === 'compose' ? null : this.comments.find((x) => x.id === key);
    const el = c ? this.resolve(c.target) : this.compose?.screen ? null : this.compose?.el;
    let stream;
    try { stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'browser', cursor: 'never' }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include' }); } catch { return; } // refused
    const video = document.createElement('video');
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    try {
      this.style.visibility = 'hidden';
      this.classList.add('shot');
      const box = el?.getBoundingClientRect();
      if (box && (box.top < 0 || box.bottom > innerHeight)) el.scrollIntoView({ block: box.height > innerHeight ? 'start' : 'center', behavior: 'instant' });
      video.muted = true;
      video.srcObject = stream;
      await video.play();
      await wait(400); // until the stream shows the page without the overlay
      const W = video.videoWidth, H = video.videoHeight, k = W / innerWidth;
      // Crop only if it really is this tab: another window or screen has another shape.
      const sameTab = (stream.getVideoTracks()[0].getSettings().displaySurface || 'browser') === 'browser' && Math.abs(H / k - innerHeight) < 4;
      let x = 0, y = 0, w = W, h = H;
      if (el && sameTab) {
        const r = el.getBoundingClientRect(), pad = 8;
        const left = Math.max(0, r.left - pad), top = Math.max(0, r.top - pad), right = Math.min(innerWidth, r.right + pad), bottom = Math.min(innerHeight, r.bottom + pad);
        if (right - left > 1 && bottom - top > 1) { x = Math.round(left * k); y = Math.round(top * k); w = Math.round((right - left) * k); h = Math.round((bottom - top) * k); }
      }
      const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
      cv.getContext('2d').drawImage(video, x, y, w, h, 0, 0, w, h);
      this.addPic(key, await this.prepareImage(cv, '', 'capture'));
    } catch { this.banner(this.t.imageBad); } finally {
      for (const track of stream.getTracks()) track.stop();
      this.style.visibility = '';
      this.classList.remove('shot');
    }
  }

  /** Upload the images of a comment or reply: their `attachments`, or null if one failed (nothing is lost, try again). */
  async uploadPics(key) {
    this.uploading = true;
    try {
      for (const p of this.pics.get(key) || []) {
        if (p.file) continue; // already there from a try before
        const r = await fetch('/__pinpoint/api/assets', { method: 'POST', headers: { 'Content-Type': p.blob.type }, body: p.blob });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || r.status);
        p.file = d.file;
      }
      return (this.pics.get(key) || []).map(({ file, w, h, kind }) => ({ file, w, h, kind }));
    } catch (e) { this.banner(String(e.message || e)); return null; } finally { this.uploading = false; }
  }

  // ---------- UI events ----------
  onInput(e) {
    if (e.target.matches('.notes textarea')) {
      this.notes.dirty = e.target.value !== this.notes.text;
      clearTimeout(this.notesTimer);
      this.notesTimer = setTimeout(() => this.saveNotes(), 800);
      this.renderNotesState();
      return;
    }
    if (e.target.matches('.card > textarea:not(.edit)')) e.target.closest('.card').classList.toggle('typing', !!e.target.value.trim() || this.pics.has(e.target.closest('.card').dataset.id));
    if (e.target.matches('.card textarea')) grow(e.target);
    if (e.target.matches('.picker input')) return this.setPickerCode(e.target.value, 'input');
    if (e.target.matches('.card textarea, .composer textarea')) this.onWord(e.target);
    if (e.target.matches('.composer .chip') && this.typeMenu) {
      this.typeMenu = { q: e.target.value, i: 0 };
      this.renderTypeMenu();
    }
    if (e.target.matches('.composer textarea') && this.compose) {
      const p = parsePrefix(e.target.value, this.customTypes());
      if (p.type) { this.setType(p.type); this.compose.blocker = p.blocker; this.$('.composer [data-f="blocker"]').checked = p.blocker; }
    }
  }

  onChange(e) {
    const f = e.target.dataset.f;
    if (f === 'blocker' && this.compose) this.compose.blocker = e.target.checked;
    if (f === 'screen' && this.compose) { this.compose.screen = e.target.checked; this.renderLinks(); }
    if (f === 'filter') { this.filter = e.target.value; this.renderAll(); }
    if (f === 'here') { this.hereOnly = e.target.checked; this.renderAll(); }
    if (f === 'compact') { this.compact = e.target.checked; this.savePrefs(); this.renderAll(); }
    if (f === 'collect') { this.collect = e.target.checked; this.savePrefs(); this.renderStatus(); }
    if (f === 'status') this.call('PATCH', `${API}/${e.target.closest('[data-id]').dataset.id}`, { status: e.target.value });
  }

  onPinHover(e) {
    const pin = e.target.closest('.pin, .card');
    if (!pin) return;
    const c = this.comments.find((x) => x.id === pin.dataset.id);
    this.highlight(c && this.resolve(c.target));
  }

  async onAction(e) {
    if (this.dragged) return; // the click that ends dragging a box
    const btn = e.target?.closest?.('[data-a]');
    if (!btn) return;
    const id = btn.closest('[data-id]')?.dataset.id;
    const a = btn.dataset.a;
    if (btn.tagName === 'A') {
      // Element links are real links (copy, open in new tab); a plain click jumps in place.
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
    }
    if (a === 'pick') this.pickType(btn.dataset.v, !!btn.dataset.new);
    else if (a === 'name') this.pickName(btn.dataset.v);
    else if (a === 'color') { const ta = this.fieldOf(btn); if (ta) this.openPicker(ta, ta.selectionStart, ta.selectionEnd, { focus: true, at: btn }); }
    else if (a === 'color-screen') this.pickFromScreen();
    else if (a === 'color-insert') this.insertColor();
    else if (a === 'image') this.chooseImages(this.picsKey(btn));
    else if (a === 'capture') this.capture(this.picsKey(btn));
    else if (a === 'pic-remove') this.removePic(this.picsKey(btn), Number(btn.dataset.i));
    else if (a === 'cancel') this.closeComposer();
    else if (a === 'save') this.save();
    else if (a === 'close') this.togglePanel(false);
    else if (a === 'mode') this.setMode(!this.mode);
    else if (a === 'view') { this.setView(btn.dataset.v); }
    else if (a === 'fab-comment') this.setMode(!this.mode);
    else if (a === 'fab-note') this.openNote();
    else if (a === 'fab-rail' || a === 'fab-status') { this.view = 'comments'; this.savePrefs(); this.togglePanel(true); }
    else if (a === 'notes-take') { this.notes.conflict = null; this.notes.dirty = false; this.loadNotes({ force: true }); }
    else if (a === 'notes-keep') { const c = this.notes.conflict; this.notes.conflict = null; if (c) this.notes.version = c.version; this.saveNotes(); }
    else if (a === 'pin') { this.selected = id; if (this.floats.has(id)) this.closeFloat(id); else this.openFloat(id); }
    else if (a === 'float-close') this.closeFloat(id);
    else if (a === 'float-fold') { const f = this.floats.get(id); if (f) { f.folded = !f.folded; this.saveFloats(); this.renderFloats(); this.renderLinks(); } }
    else if (a === 'fold' && btn.closest('.floats .float')) { this.floats.get(id).folded = true; this.saveFloats(); this.renderFloats(); this.renderLinks(); }
    else if (a === 'fold') {
      this.holdCard(btn);
      if (!this.compact) this.folded.add(id); // compact: folded unless selected
      if (this.selected === id) this.selected = null;
      if (this.editing === id) this.editing = null;
      this.renderAll();
    }
    else if (a === 'older') { this.expanded.has(id) ? this.expanded.delete(id) : this.expanded.add(id); this.renderPanel(); }
    else if (a === 'edit') { this.editing = id; this.renderCards(); (this.root.querySelector(`.float[data-fid="${id}"] textarea.edit`) || this.$(`.card[data-id="${id}"] textarea.edit`))?.focus(); }
    else if (a === 'edit-cancel') { this.editing = null; this.renderCards(); }
    else if (a === 'edit-save') {
      const text = btn.closest('.card').querySelector('textarea.edit').value;
      if (!text.trim()) return;
      this.editing = null;
      await this.call('PATCH', `${API}/${id}`, { text });
    }
    else if (a === 'select' && btn.closest('.floats .float')) { this.unfoldedAt = Date.now(); this.floats.get(id).folded = false; this.saveFloats(); this.renderFloats(); this.renderLinks(); }
    else if (a === 'select') {
      this.holdCard(btn);
      this.unfoldedAt = Date.now(); // a double-click opens, it does not fold again
      this.folded.delete(id);
      this.selected = this.railShown = id; // compact: only the selected card is open
      this.renderAll();
      const c = this.comments.find((x) => x.id === id);
      if (c?.target?.route === currentRoute()) this.show(id);
    }
    else if (a === 'dock') { this.dock = this.dockPref = this.dock === 'right' ? 'left' : 'right'; this.savePrefs(); this.renderAll(); this.clearComposer(); }
    else if (a === 'float') {
      const r = this.$('.panel').getBoundingClientRect();
      if (this.floating) this.dockTo(r.left + r.width / 2 < innerWidth / 2 ? 'left' : 'right');
      else { this.rail = { x: Math.round(Math.max(8, r.left - 40)), y: 60, h: Math.round(Math.min(innerHeight - 120, innerHeight * 0.75)) }; this.floating = true; this.savePrefs(); this.renderAll(); this.clearComposer(); }
    }
    else if (a === 'float-unlink') { this.unlink(id); }
    else if (a === 'round') this.call('POST', '/__pinpoint/api/round');
    else if (a === 'status-toggle') { this.statusOpen = !this.statusOpen; this.savePrefs(); this.renderStatus(); this.$('.panel [data-a="status-toggle"]')?.focus(); }
    else if (a === 'sendone') this.call('PATCH', `${API}/${id}`, { draft: false });
    else if (a === 'resolve') this.call('PATCH', `${API}/${id}`, { status: 'resolved' });
    else if (a === 'reopen') this.call('PATCH', `${API}/${id}`, { status: 'open' });
    else if (a === 'show') { if (btn.closest('.panel')) this.railShown = id; this.show(id); }
    else if (a === 'others') { this.hereOnly = false; this.renderAll(); }
    else if (a === 'reply') {
      const ta = btn.closest('.card').querySelector('textarea');
      const text = ta.value;
      if ((text.trim() || this.pics.has(id)) && !this.uploading) {
        const attachments = await this.uploadPics(id);
        if (!attachments) return;
        const pics = this.pics.get(id);
        const fields = () => this.root.querySelectorAll(`.card[data-id="${id}"] > textarea:not(.edit)`);
        for (const x of fields()) if (x.value === text) x.value = ''; // sent: the re-render must not bring it back
        this.pics.delete(id);
        if (await this.call('POST', `${API}/${id}/replies`, { text, origin: 'human', attachments })) { for (const p of pics || []) URL.revokeObjectURL(p.url); }
        else { if (pics) this.pics.set(id, pics); this.renderPics(id); for (const x of fields()) if (!x.value) x.value = text; }
      }
    } else if (a === 'delete') {
      clearTimeout(this.deleteTimer);
      if (this.pendingDelete === id) { this.pendingDelete = null; this.call('DELETE', `${API}/${id}`); }
      else {
        this.pendingDelete = id;
        this.renderCards();
        this.deleteTimer = setTimeout(() => { this.pendingDelete = null; this.renderCards(); }, 4000);
      }
    }
  }

  togglePanel(force) {
    this.panelOpen = force ?? !this.panelOpen;
    this.renderAll();
    this.clearComposer();
  }

  show(id) {
    const c = this.comments.find((x) => x.id === id);
    if (!c) return;
    this.view = 'comments';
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
    setTimeout(() => { this.keepVisible(c, true); this.highlight(el); this.renderAll(); }, 350);
  }

  panelWidth() { return Math.min(this.width, innerWidth); }

  /** If the open panel covers the comment's element (or pin) and the other side is free, move the panel there. */
  keepVisible(c, quiet) {
    if (!this.panelOpen || this.floating || !c?.target || c.target.route !== currentRoute()) return;
    const el = this.resolve(c.target);
    let r = el && this.contentRect(el);
    if (!r && c.target.position) { const x = c.target.position.xPct / 100 * innerWidth; r = { left: x - 16, right: x + 16 }; }
    if (!r) return;
    const w = this.panelWidth();
    const overlap = (lo, hi) => Math.max(0, Math.min(r.right, hi) - Math.max(r.left, lo));
    const here = this.dock === 'right' ? overlap(innerWidth - w, innerWidth) : overlap(0, w);
    const there = this.dock === 'right' ? overlap(0, w) : overlap(innerWidth - w, innerWidth);
    if (here > Math.min(40, (r.right - r.left) / 2) && there === 0) {
      this.dock = this.dock === 'right' ? 'left' : 'right'; // for this view only; the dock button sets the default
      if (!quiet) this.renderAll();
    }
  }

  startResize(e) {
    e.preventDefault();
    const move = (ev) => {
      const w = this.dock === 'right' ? innerWidth - ev.clientX : ev.clientX;
      this.width = Math.round(Math.max(280, Math.min(w, 720, innerWidth - 120)));
      const p = this.$('.panel');
      p.style.width = `${this.width}px`;
      this.renderLinks();
    };
    const up = () => { removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); this.savePrefs(); };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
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
    this.renderPins();
    this.renderPanel();
    this.renderFloats();
    this.renderFab();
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
      const label = `${c.number}${c.blocker ? '!' : ''}`;
      const w = Math.max(22, 10 + label.length * 7.5), h = 20, color = typeColor(c.type);
      const fill = c.status === 'implemented' ? `url(#pp-done-${c.number})` : color;
      const done = c.status === 'implemented' ? `<defs><pattern id="pp-done-${c.number}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="${color}"/><rect width="4" height="8" fill="#16a34a"/></pattern></defs>` : '';
      const cls = `pin${c.id === this.selected ? ' sel' : ''}${el || c.target.kind === 'screen' ? '' : ' lost'}${c.status === 'implemented' ? ' done' : ''}${c.draft ? ' draft' : ''}${this.floats.has(c.id) ? ' open' : ''}`;
      pins.push(`<button class="${cls}" data-a="pin" data-id="${c.id}" style="left:${Math.max(4, Math.min(x, innerWidth - w - 8))}px;top:${Math.max(4, y)}px;width:${w + 4}px;--c:${color}" title="#${c.number} ${esc(c.text.slice(0, 80))}"><svg width="${w + 4}" height="${h + 10}" viewBox="-2 -2 ${w + 4} ${h + 10}" aria-hidden="true">${done}<path d="${bubble(w, h)}" fill="${fill}"/></svg><span>${esc(label)}</span></button>`);
    }
    this.$('.pins').innerHTML = pins.join('');
    this.markWorking();
    this.renderLinks();
  }

  /** The comments the agent is on right now: its pin and card pulse (status "in progress", or the one it reports). */
  markWorking() {
    const a = this.agent && !this.agent.stale ? this.agent : null;
    const ids = new Set(this.comments.filter((c) => !c.draft && (c.status === 'in_progress' || (a?.state === 'working' && a.comment === c.number))).map((c) => c.id));
    for (const el of this.root.querySelectorAll('.pin[data-id], .card[data-id]')) el.classList.toggle('working', ids.has(el.dataset.id));
  }

  /** Connector lines: composer → element being commented, selected thread in the panel → its element (or pin). */
  renderLinks() {
    const svg = this.$('.links');
    if (!svg) return;
    const out = [], marks = [];
    const box = (r, color) => marks.push(`<rect x="${r.left - 3}" y="${r.top - 3}" width="${r.width + 6}" height="${r.height + 6}" rx="5" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="5 4"/>`);
    for (const el of this.picked) if (el.isConnected) box(el.getBoundingClientRect(), BLUE);
    if (this.compose && !this.compose.screen && this.compose.el?.isConnected) {
      const color = typeColor(this.compose.type || 'design');
      const from = this.$('.composer').getBoundingClientRect();
      for (const el of [this.compose.el, ...this.compose.also.filter((x) => x.isConnected)]) {
        if (el !== this.compose.el) box(el.getBoundingClientRect(), color);
        const d = connector(from, this.contentRect(el));
        if (d) out.push(link(d, color));
      }
    } else if (this.panelOpen && this.selected) {
      const c = this.comments.find((x) => x.id === this.selected);
      const card = this.root.querySelector('.card.sel');
      const list = this.$('.list');
      if (c && card && list && c.target?.route === currentRoute()) {
        const color = typeColor(c.type);
        const cr = card.getBoundingClientRect(), lr = list.getBoundingClientRect();
        const top = Math.max(cr.top, lr.top), bottom = Math.min(cr.bottom, lr.bottom);
        const el = this.resolve(c.target);
        const er = el && this.contentRect(el);
        const target = er && er.bottom > 0 && er.top < innerHeight ? er : this.root.querySelector('.pin.sel')?.getBoundingClientRect();
        for (const ex of this.elementsOf(c).slice(1)) { // further elements of the same comment
          const xr = this.contentRect(ex);
          if (bottom - top <= 24 || xr.bottom < 0 || xr.top > innerHeight) continue;
          box(xr, color);
          const dx = connector({ left: cr.left, right: cr.right, top, bottom, width: cr.width, height: bottom - top }, xr);
          if (dx) out.push(link(dx, color));
        }
        if (bottom - top > 24 && target) {
          if (er && target === er) box(er, color);
          const from = { left: cr.left, right: cr.right, top, bottom, width: cr.width, height: bottom - top }; // visible part of the card
          const d = connector(from, target);
          if (d) out.push(link(d, color));
        }
      }
    }
    for (const b of this.root.querySelectorAll('.floats .float')) {
      const c = this.comments.find((x) => x.id === b.dataset.fid);
      this.elementsOf(c).forEach((el, i) => {
        const er = this.contentRect(el);
        if (er.bottom < 0 || er.top > innerHeight) return;
        if (i) box(er, typeColor(c.type));
        const d = connector(b.getBoundingClientRect(), er);
        if (d) out.push(link(d, typeColor(c.type)));
      });
    }
    svg.innerHTML = out.join('');
    this.$('.marks').innerHTML = marks.join(''); // element frames sit below panel and boxes, lines above
  }

  // ---------- floating boxes (a thread outside the panel, opened from its pin) ----------
  openFloat(id) {
    const c = this.comments.find((x) => x.id === id);
    if (!c) return;
    const el = this.resolve(c.target);
    const r = el ? el.getBoundingClientRect() : { left: innerWidth / 2, right: innerWidth / 2, top: 120, bottom: 120, width: 0, height: 0 };
    const pos = this.besideRect(r, 340, 300, r.right, r.top);
    this.floats.set(id, { x: Math.round(pos.left), y: Math.round(pos.top), w: 340, h: null, folded: false });
    this.saveFloats();
    this.renderFloats();
    this.renderLinks();
  }

  closeFloat(id) {
    this.floats.delete(id);
    this.saveFloats();
    this.renderFloats();
    this.renderLinks();
  }

  renderCards() { this.renderPanel(); this.renderFloats(); this.renderLinks(); }

  /** Boxes of the current page; typed replies survive the re-render. */
  renderFloats() {
    const wrap = this.$('.floats');
    if (!wrap) return;
    const typed = new Map([...wrap.querySelectorAll('.float')].map((b) => [b.dataset.fid, b.querySelector('.card > textarea:not(.edit)')?.value || '']));
    const scrolls = new Map([...wrap.querySelectorAll('.float')].map((b) => { const th = b.querySelector('.thread'); return [b.dataset.fid, th ? th.scrollHeight - th.scrollTop - th.clientHeight : 0]; }));
    const zs = new Map([...wrap.querySelectorAll('.float')].map((b) => [b.dataset.fid, b.style.zIndex]));
    const route = currentRoute();
    const out = [];
    for (const [id, f] of this.floats) {
      const c = this.comments.find((x) => x.id === id);
      if (!c) { if (this.comments.length) this.floats.delete(id); continue; }
      if (c.target?.route && c.target.route !== route) continue;
      const size = `left:${f.x}px;top:${f.y}px;width:${f.w}px;${f.h && !f.folded ? `height:${f.h}px;` : ''}`;
      const handles = f.folded ? '<i class="rh" data-e="e"></i><i class="rh" data-e="w"></i>' : ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((e) => `<i class="rh" data-e="${e}"></i>`).join('');
      out.push(`<div class="float${f.folded ? ' folded' : ''}${f.h ? ' sized' : ''}" data-fid="${id}" style="${size}--c:${typeColor(c.type)}">${this.cardHtml(c, route, f)}${handles}</div>`);
    }
    wrap.innerHTML = out.join('');
    this.placeFloats();
    for (const b of wrap.querySelectorAll('.float')) {
      const id = b.dataset.fid;
      b.querySelector('header')?.setAttribute('title', this.t.moveBox);
      if (zs.get(id)) b.style.zIndex = zs.get(id);
      const ta = b.querySelector('.card > textarea:not(.edit)');
      if (ta && typed.get(id)) { ta.value = typed.get(id); ta.closest('.card').classList.add('typing'); grow(ta); }
      const th = b.querySelector('.thread');
      if (th) th.scrollTop = th.scrollHeight - th.clientHeight - (scrolls.get(id) || 0); // stay at the newest entry
    }
  }

  /** Rects other boxes can stick to: boxes outside `skip` (a set of ids) and the panel. */
  snapTargets(skip) {
    const out = [];
    for (const b of this.root.querySelectorAll('.floats .float')) if (!skip.has(b.dataset.fid)) out.push({ id: b.dataset.fid, r: b.getBoundingClientRect() });
    if (this.panelOpen) out.push({ id: 'rail', r: this.$('.panel').getBoundingClientRect() });
    return out;
  }

  /** Shift a group's bounding rect B by (dx, dy) so it sticks to the nearest target edge; returns the corrected shift and the target. */
  snap(B, dx, dy, targets) {
    let hit = null, sx = 0, sy = 0, bx = SNAP, by = SNAP;
    const b = { left: B.left + dx, right: B.right + dx, top: B.top + dy, bottom: B.bottom + dy };
    for (const { id, r } of targets) {
      const vo = b.top < r.bottom + SNAP && b.bottom > r.top - SNAP; // side by side possible
      const ho = b.left < r.right + SNAP && b.right > r.left - SNAP; // stacked possible
      const cand = [];
      if (vo) cand.push(['x', r.right - b.left], ['x', r.left - b.right]);
      if (ho) cand.push(['y', r.bottom - b.top], ['y', r.top - b.bottom]);
      for (const [axis, d] of cand) {
        if (axis === 'x' && Math.abs(d) < bx) { bx = Math.abs(d); sx = d; hit = id; }
        if (axis === 'y' && Math.abs(d) < by) { by = Math.abs(d); sy = d; hit = id; }
      }
    }
    if (hit) { // side by side: line up the tops; stacked: line up the left edges
      const r = targets.find((x) => x.id === hit).r;
      if (sx && !sy && Math.abs(b.top - r.top) < SNAP) sy = r.top - b.top;
      if (sy && !sx && Math.abs(b.left - r.left) < SNAP) sx = r.left - b.left;
    }
    return { dx: dx + sx, dy: dy + sy, hit };
  }

  /** Ids of the boxes on this page that move together with this one. */
  groupOf(id) {
    const g = this.floats.get(id)?.group;
    const here = [...this.root.querySelectorAll('.floats .float')].map((b) => b.dataset.fid);
    return g ? here.filter((x) => this.floats.get(x)?.group === g) : [id];
  }

  unlink(id) {
    const f = this.floats.get(id);
    if (!f?.group) return;
    const g = f.group;
    f.group = null;
    const rest = [...this.floats.values()].filter((x) => x.group === g);
    if (rest.length === 1 && g !== 'rail') rest[0].group = null; // a group of one is no group
    this.saveFloats();
    this.renderFloats();
  }

  /** Move a box with its group (edge = 'move'; Alt = leave the group first) or resize it from an edge or corner (n, s, e, w, ne …). */
  dragFloat(e, box, edge, detach = false) {
    e.preventDefault();
    const id = box.dataset.fid;
    const f = this.floats.get(id);
    if (!f) return;
    if (edge === 'move' && detach && f.group) this.unlink(id);
    box = this.root.querySelector(`.float[data-fid="${id}"]`) || box;
    const r = box.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY, left: r.left, top: r.top, w: r.width, h: r.height };
    const ids = edge === 'move' ? this.groupOf(id) : [id];
    const starts = new Map(ids.map((x) => [x, this.root.querySelector(`.float[data-fid="${x}"]`).getBoundingClientRect()]));
    const B = [...starts.values()].reduce((a, q) => ({ left: Math.min(a.left, q.left), top: Math.min(a.top, q.top), right: Math.max(a.right, q.right), bottom: Math.max(a.bottom, q.bottom) }), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
    const targets = edge === 'move' ? this.snapTargets(new Set(ids)) : [];
    const minW = 240, minH = 120;
    let hit = null;
    const move = (ev) => {
      let dx = ev.clientX - start.x, dy = ev.clientY - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) this.dragged = true;
      if (edge === 'move') {
        dx = Math.min(Math.max(dx, 60 - B.right), innerWidth - 60 - B.left); // keep a grabbable part on screen
        dy = Math.min(Math.max(dy, -B.top), innerHeight - 30 - B.top);
        if (ev.altKey) hit = null; else ({ dx, dy, hit } = this.snap(B, dx, dy, targets));
        for (const [x, q] of starts) {
          const g = this.floats.get(x), el = this.root.querySelector(`.float[data-fid="${x}"]`);
          g.x = Math.round(q.left + dx); g.y = Math.round(q.top + dy);
          el.style.left = `${g.x}px`; el.style.top = `${g.y}px`;
        }
      } else {
        let { left, top, w, h } = start;
        if (edge.includes('e')) w = Math.max(minW, start.w + dx);
        if (edge.includes('w')) { w = Math.max(minW, start.w - dx); left = start.left + start.w - w; }
        if (edge.includes('s')) h = Math.max(minH, start.h + dy);
        if (edge.includes('n')) { h = Math.min(Math.max(minH, start.h - dy), start.top + start.h); top = start.top + start.h - h; }
        Object.assign(f, { x: Math.round(left), y: Math.round(top), w: Math.round(w) });
        box.style.left = `${f.x}px`; box.style.top = `${f.y}px`; box.style.width = `${f.w}px`;
        if (/[ns]/.test(edge) && !f.folded) { f.h = Math.round(h); box.style.height = `${f.h}px`; box.classList.add('sized'); }
      }
      this.renderLinks();
    };
    const up = () => {
      removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true);
      if (hit) { // stuck: join the target's group (the panel's group is 'rail')
        const tg = hit === 'rail' ? 'rail' : this.floats.get(hit).group || `g${Date.now().toString(36)}`;
        if (hit !== 'rail') this.floats.get(hit).group = tg;
        for (const x of ids) this.floats.get(x).group = tg;
        this.renderFloats();
      }
      this.saveFloats();
      setTimeout(() => { this.dragged = false; }, 0);
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
  }

  // ---------- floating panel ----------
  dockTo(side) {
    this.floating = false;
    this.dock = this.dockPref = side;
    this.savePrefs();
    this.$('.dockhint').hidden = true;
    this.renderAll();
    this.clearComposer();
  }

  /** The panel moved onto the open composer: move the composer next to its element again (the draft stays). */
  clearComposer() {
    const c = this.$('.composer');
    if (!this.compose || c.hidden || !this.panelOpen) return;
    const a = c.getBoundingClientRect(), b = this.$('.panel').getBoundingClientRect();
    if (a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom) return;
    this.placeComposer();
    this.renderLinks();
  }

  /** Drag the panel by its header (a docked panel comes loose after a short pull; at a screen edge it docks), or resize a floating one. */
  dragRail(e, edge) {
    if (edge !== 'move' && !this.floating) return;
    e.preventDefault();
    const p = this.$('.panel');
    const r0 = p.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY };
    const hint = this.$('.dockhint');
    let loose = this.floating, side = null, base = { ...this.rail, w: this.width };
    // boxes stuck to the panel ride along
    const riders = () => [...this.root.querySelectorAll('.floats .float')].filter((b) => this.floats.get(b.dataset.fid)?.group === 'rail').map((b) => [b, this.floats.get(b.dataset.fid), b.getBoundingClientRect()]);
    let ride = this.floating ? riders() : [];
    const move = (ev) => {
      const dx = ev.clientX - start.x, dy = ev.clientY - start.y;
      if (!loose) {
        if (Math.abs(dx) + Math.abs(dy) < 30) return;
        loose = true; this.floating = true;
        this.rail = { x: Math.round(r0.left), y: Math.round(r0.top + 40), h: Math.round(Math.min(innerHeight - 80, r0.height - 80)) };
        base = { ...this.rail, w: this.width };
        this.renderPanel();
        ride = riders();
      }
      if (edge === 'move') {
        this.rail.x = Math.round(Math.min(Math.max(base.x + dx, 40 - this.width), innerWidth - 40));
        this.rail.y = Math.round(Math.min(Math.max(base.y + dy, 0), innerHeight - 40));
        side = base.x + dx <= -DOCK_AT ? 'left' : base.x + dx + this.width >= innerWidth + DOCK_AT ? 'right' : null; // the panel's edge counts, not the pointer
        hint.hidden = !side;
        if (side) { hint.className = `dockhint ${side}`; hint.style.width = `${this.width}px`; }
        for (const [b, g, q] of ride) { g.x = Math.round(q.left + this.rail.x - base.x); g.y = Math.round(q.top + this.rail.y - base.y); b.style.left = `${g.x}px`; b.style.top = `${g.y}px`; }
      } else {
        if (edge.includes('e')) this.width = Math.round(Math.max(280, Math.min(720, base.w + dx)));
        if (edge.includes('w')) { this.width = Math.round(Math.max(280, Math.min(720, base.w - dx))); this.rail.x = base.x + base.w - this.width; }
        if (edge.includes('s')) this.rail.h = Math.round(Math.max(200, base.h + dy));
        if (edge.includes('n')) { this.rail.h = Math.round(Math.min(Math.max(200, base.h - dy), base.y + base.h)); this.rail.y = base.y + base.h - this.rail.h; }
      }
      Object.assign(p.style, { left: `${this.rail.x}px`, top: `${this.rail.y}px`, width: `${this.width}px`, height: `${this.rail.h}px` });
      this.renderLinks();
    };
    const up = () => {
      removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true);
      hint.hidden = true;
      if (side) return this.dockTo(side);
      this.savePrefs(); this.saveFloats();
      if (loose) this.renderPanel();
      this.clearComposer();
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
  }

  // ---------- notes (Notes tab: one Markdown file, autosaved) ----------
  setView(v) {
    if (v === this.view) return;
    if (this.view === 'notes') this.saveNotes();
    this.view = v === 'notes' ? 'notes' : 'comments';
    this.savePrefs();
    this.renderPanel();
    if (this.view === 'notes') this.loadNotes({ force: true }).then(() => this.$('.notes textarea')?.focus());
  }

  /** "New note" in the button bar: notes tab, a fresh "- " line at the end, caret there (saved once you type). */
  async openNote() {
    if (this.view !== 'notes') { this.view = 'notes'; this.savePrefs(); }
    this.panelOpen = true;
    this.renderAll();
    if (!this.notes.dirty) await this.loadNotes({ force: true });
    const ta = this.$('.notes textarea');
    if (!ta) return;
    const v = ta.value;
    if (!/(^|\n)- $/.test(v)) ta.value = v + (!v || v.endsWith('\n') ? '' : '\n') + '- ';
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
    ta.scrollTop = ta.scrollHeight;
  }

  async loadNotes({ force = false } = {}) {
    if (!force && (this.notes.dirty || this.notes.saving || this.notes.conflict)) return;
    try {
      const r = await fetch(NOTES_API, { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      const d = await r.json();
      if (!force && (this.notes.dirty || this.notes.saving)) return; // typed while loading
      const changed = !this.notes.loaded || d.version !== this.notes.version;
      Object.assign(this.notes, { text: d.text, version: d.version, file: d.file, loaded: true, dirty: false, offline: false });
      if (changed || force) this.fillNotes();
      this.renderNotesState();
    } catch { this.notes.offline = true; this.renderNotesState(); }
  }

  /** Put the file's text into the editor, keeping the caret where it was. */
  fillNotes() {
    const ta = this.$('.notes textarea');
    if (!ta || ta.value === this.notes.text) return;
    const [a, b] = [ta.selectionStart, ta.selectionEnd];
    ta.value = this.notes.text;
    if (this.root.activeElement === ta) ta.setSelectionRange(Math.min(a, ta.value.length), Math.min(b, ta.value.length));
  }

  async saveNotes({ keepalive = false } = {}) {
    clearTimeout(this.notesTimer);
    const n = this.notes;
    const ta = this.$('.notes textarea');
    const text = ta ? ta.value : n.text;
    if (!n.loaded || n.conflict || n.saving || text === n.text) { n.dirty = !!ta && text !== n.text; return; }
    n.saving = true;
    this.renderNotesState();
    try {
      const r = await fetch(NOTES_API, { method: 'PUT', headers: HEADERS, body: JSON.stringify({ text, base: n.version }), keepalive });
      const d = await r.json();
      if (r.status === 409) n.conflict = { text: d.text, version: d.version };
      else if (!r.ok) throw new Error(d.error || r.status);
      else Object.assign(n, { text: d.text, version: d.version, file: d.file || n.file, offline: false });
    } catch { n.offline = true; }
    n.saving = false;
    const now = this.$('.notes textarea');
    n.dirty = !!now && now.value !== n.text;
    if (n.dirty && !n.conflict && !n.offline) this.notesTimer = setTimeout(() => this.saveNotes(), 800); // typed during the save
    this.renderNotesState();
  }

  renderNotesState() {
    this.renderFab(); // note count
    const box = this.panelOpen && this.view === 'notes' && this.$('.panel .notes');
    if (!box) return;
    const n = this.notes, t = this.t;
    const state = n.conflict ? '' : n.saving ? t.notesSaving : n.offline ? t.notesOffline : n.dirty ? t.notesUnsaved : n.loaded ? t.notesSaved : '';
    box.querySelector('.nstate').textContent = state;
    box.querySelector('.nstate').className = `nstate${n.offline || n.dirty ? ' warn' : ''}`;
    const f = box.querySelector('.nfile'), parts = (n.file || '').split(/[\\/]/);
    f.textContent = parts.length > 2 ? `…/${parts.slice(-2).join('/')}` : n.file;
    f.title = n.file;
    const c = box.querySelector('.conflict');
    c.hidden = !n.conflict;
    if (n.conflict) c.innerHTML = `<p>${esc(t.notesConflict)}</p><div class="actions"><button type="button" data-a="notes-take">${esc(t.notesTake)}</button><button type="button" class="primary" data-a="notes-keep">${esc(t.notesKeep)}</button></div>`;
  }

  /** Remember where the clicked card is, so it stays under the pointer when it opens or folds. */
  holdCard(btn) {
    const card = btn.closest('.panel .card');
    if (card) this.toggled = { id: card.dataset.id, top: card.getBoundingClientRect().top };
  }

  /** Collect typed, unsent replies from the panel's open cards. */
  keepReplies() {
    for (const ta of this.root.querySelectorAll('.panel .card[data-id] > textarea:not(.edit)')) {
      const id = ta.parentElement.dataset.id;
      if (ta.value.trim()) this.replies.set(id, ta.value); else this.replies.delete(id);
    }
  }

  /** Replace the panel's content but keep the list's position, typed text and – for a card just opened or folded – animate. */
  swapPanel(p, html) {
    const hold = this.toggled;
    this.toggled = null;
    this.keepReplies();
    const edit = p.querySelector('textarea.edit');
    const editing = edit && { id: edit.closest('.card').dataset.id, text: edit.value };
    const was = p.querySelector('.list');
    const scroll = was ? was.scrollTop - this.railPad.top : 0;
    const before = new Map();
    if (hold && was) for (const el of was.querySelectorAll('.card[data-id]')) { const q = el.getBoundingClientRect(); before.set(el.dataset.id, { el, top: q.top, height: q.height }); }

    p.innerHTML = html;
    this.renderStatus(); // before measuring: its height moves the list
    const list = p.querySelector('.list');
    const cardOf = (id) => list.querySelector(`.card[data-id="${CSS.escape(id)}"]`);
    for (const [id, text] of this.replies) {
      const card = cardOf(id), ta = card?.querySelector(':scope > textarea:not(.edit)');
      if (ta) { ta.value = text; card.classList.add('typing'); grow(ta); }
    }
    if (editing) { const ta = cardOf(editing.id)?.querySelector('textarea.edit'); if (ta) { ta.value = editing.text; grow(ta); } }

    // Scroll position in list coordinates without extra room; negative = the list starts lower.
    const top0 = list.getBoundingClientRect().top, held = hold && cardOf(hold.id);
    let want = held ? held.getBoundingClientRect().top - hold.top : scroll;
    const room = list.lastElementChild.getBoundingClientRect().bottom - top0 + LIST_END - list.clientHeight; // furthest scroll position
    const bottom = Math.max(0, want - Math.max(0, room));
    if (!held) want = Math.min(want, Math.max(0, room) + Math.min(bottom, this.railPad.bottom));
    this.railPad = { top: Math.max(0, -want), bottom: held ? bottom : Math.min(bottom, this.railPad.bottom) };
    list.style.paddingTop = `${this.railPad.top}px`;
    // content shorter than the list: fill up first, then the extra room
    list.style.paddingBottom = `${LIST_END + (this.railPad.bottom ? this.railPad.bottom + Math.max(0, -room) : 0)}px`;
    list.scrollTop = Math.max(0, want);
    if (held) this.animateCards(list, before);
  }

  /** Cards slide from their old place to the new one; a card that opens or folds grows or shrinks, its old look fades out. */
  animateCards(list, before) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timing = { duration: FOLD_MS, easing: 'cubic-bezier(.2, 0, 0, 1)' };
    const clip = (own, h) => `inset(-4px -4px ${own - h}px -4px)`; // -4px: room for the selection ring
    const view = list.getBoundingClientRect();
    const now = [...list.querySelectorAll('.card[data-id]')].map((el) => ({ el, q: el.getBoundingClientRect(), old: before.get(el.dataset.id) }));
    for (const { el, q, old } of now) {
      if (!old || (Math.max(q.bottom, old.top + old.height) < view.top) || Math.min(q.top, old.top) > view.bottom) continue;
      const from = `translateY(${old.top - q.top}px)`;
      if (old.el.classList.contains('mini') === el.classList.contains('mini')) {
        if (Math.abs(old.top - q.top) > .5) el.animate([{ transform: from }, { transform: 'none' }], timing);
        continue;
      }
      el.animate([{ transform: from, clipPath: clip(q.height, old.height) }, { transform: 'none', clipPath: clip(q.height, q.height) }], timing);
      const ghost = old.el;
      ghost.removeAttribute('data-id'); ghost.classList.remove('sel'); ghost.classList.add('ghost'); ghost.inert = true;
      Object.assign(ghost.style, { top: `${q.top - view.top + list.scrollTop}px`, height: `${old.height}px` });
      list.append(ghost);
      ghost.animate([{ transform: from, clipPath: clip(old.height, old.height), opacity: 1 }, { transform: 'none', clipPath: clip(old.height, q.height), opacity: 0 }], timing)
        .finished.catch(() => {}).then(() => ghost.remove());
    }
  }

  /** The pointer has left the panel: give back the extra room above the first card. */
  releaseRail() {
    const list = this.$('.panel .list'), top = this.railPad.top;
    if (!list || !top) return;
    const rest = Math.max(0, top - list.scrollTop), scroll = Math.max(0, list.scrollTop - top);
    this.railPad.top = 0;
    list.style.paddingTop = '0px';
    list.scrollTop = scroll;
    if (rest && !matchMedia('(prefers-reduced-motion: reduce)').matches) list.animate([{ paddingTop: `${rest}px` }, { paddingTop: '0px' }], { duration: FOLD_MS, easing: 'ease-out' });
  }

  /** The wheel over the panel never scrolls the page: if nothing under the pointer can scroll that way, nothing happens. */
  onPanelWheel(e) {
    if (e.ctrlKey) return; // zoom
    const vertical = Math.abs(e.deltaY) >= Math.abs(e.deltaX), d = vertical ? e.deltaY : e.deltaX;
    for (let el = e.target; el && el !== e.currentTarget; el = el.parentElement) {
      if (!/auto|scroll/.test(getComputedStyle(el)[vertical ? 'overflowY' : 'overflowX'])) continue;
      const [pos, max] = vertical ? [el.scrollTop, el.scrollHeight - el.clientHeight] : [el.scrollLeft, el.scrollWidth - el.clientWidth];
      if (d < 0 ? pos > 0 : pos < max - 1) return;
    }
    e.preventDefault();
  }

  /** Position the floating panel; its head always stays inside the window (older saved positions, smaller windows). */
  placeRail() {
    const p = this.$('.panel');
    if (!this.floating) return void Object.assign(p.style, { left: '', top: '', height: '' });
    const r = this.rail;
    r.x = Math.min(Math.max(r.x, 40 - this.width), innerWidth - 40);
    r.y = Math.max(0, Math.min(r.y, innerHeight - 40));
    Object.assign(p.style, { left: `${r.x}px`, top: `${r.y}px`, height: `${Math.min(r.h, innerHeight)}px` });
  }

  /** Same for the comment boxes; only what is shown moves, the saved position stays. */
  placeFloats() {
    for (const b of this.root.querySelectorAll('.floats .float')) {
      const f = this.floats.get(b.dataset.fid);
      if (!f) continue;
      b.style.left = `${Math.min(Math.max(f.x, 60 - f.w), innerWidth - 60)}px`;
      b.style.top = `${Math.max(0, Math.min(f.y, innerHeight - 30))}px`;
    }
  }

  renderPanel() {
    const p = this.$('.panel');
    p.hidden = !this.panelOpen;
    this.$('.fab').hidden = this.panelOpen; // the panel has its own close button
    if (!this.panelOpen) { this.panelHtml = this.railShown = null; this.railPad = { top: 0, bottom: 0 }; return; }
    p.classList.toggle('left', !this.floating && this.dock === 'left');
    p.classList.toggle('float', this.floating);
    p.style.width = `${this.width}px`;
    this.placeRail();
    const t = this.t;
    const near = this.rail.x + this.width / 2 < innerWidth / 2 ? 'left' : 'right';
    const tabs = `<div class="tabs" role="tablist">${[['comments', t.comments], ['notes', t.notes]].map(([v, name]) => `<button type="button" role="tab" data-a="view" data-v="${v}" aria-selected="${this.view === v}">${esc(name)}</button>`).join('')}</div>`;
    const handles = this.floating ? ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((e) => `<i class="rh" data-e="${e}"></i>`).join('') : '';
    const floatBtn = `<button type="button" class="icon" data-a="float" title="${esc(this.floating ? t.dockSide : t.undock)}" aria-label="${esc(this.floating ? t.dockSide : t.undock)}">${icon(this.floating ? (near === 'left' ? PANEL_LEFT : PANEL_RIGHT) : UNDOCK, 16)}</button>`;
    const tools = `${floatBtn}
        <button type="button" class="icon" data-a="close" aria-label="${esc(t.close)}" title="${esc(t.close)}">${icon(CLOSE, 18)}</button>`;
    if (this.view === 'notes') {
      if (p.querySelector('.notes textarea') && !!p.querySelector('.rh') === this.floating) { p.querySelector('[data-a="float"]').outerHTML = floatBtn; return; } // keep the editor (focus, caret, undo)
      const typed = p.querySelector('.notes textarea')?.value;
      this.keepReplies();
      this.panelHtml = this.railShown = null; this.railPad = { top: 0, bottom: 0 };
      p.innerHTML = `${this.floating ? handles : `<div class="grip" title="${esc(t.resize)}"></div>`}
      <div class="head">${tabs}${tools}</div>
      <div class="notes"><div class="conflict" hidden></div>
        <textarea spellcheck="true" placeholder="${esc(t.notesPh)}" aria-label="${esc(t.notes)}"></textarea>
        <div class="nfoot"><span class="nstate"></span><code class="nfile"></code></div></div>`;
      this.$('.notes textarea').value = typed ?? this.notes.text;
      if (!this.notes.loaded) this.loadNotes({ force: true });
      this.renderNotesState();
      return;
    }
    const route = currentRoute();
    const list = this.visible().filter((c) => !this.hereOnly || c.target?.route === route);
    const elsewhere = this.hereOnly ? this.visible().length - list.length : 0;
    const card = (c) => this.cardHtml(c, route);
    const html = `${this.floating ? handles : `<div class="grip" title="${esc(t.resize)}"></div>`}
      <div class="head">${tabs}
        <select data-f="filter"><option value="open"${this.filter === 'open' ? ' selected' : ''}>${esc(t.filterOpen)}</option><option value="all"${this.filter === 'all' ? ' selected' : ''}>${esc(t.filterAll)}</option><option value="resolved"${this.filter === 'resolved' ? ' selected' : ''}>${esc(t.filterResolved)}</option></select>
        <button type="button" data-a="mode" class="${this.mode ? 'primary' : ''} withicon">${icon(ADD, 16)}${esc(t.comment)}</button>
        ${tools}</div>
      <div class="opts"><label class="row"><input type="checkbox" data-f="here"${this.hereOnly ? ' checked' : ''}> ${esc(t.filterHere)}</label>
        <label class="row"><input type="checkbox" data-f="compact"${this.compact ? ' checked' : ''}> ${esc(t.compact)}</label></div>
      <div class="status" aria-live="polite"></div>
      <div class="list${this.compact ? ' compact' : ''}">${list.length ? list.map(card).join('') : `<p class="empty">${esc(t.none)}</p>`}${elsewhere ? `<button type="button" class="more" data-a="others">${esc(t.others(elsewhere))}</button>` : ''}</div>`;
    if (html !== this.panelHtml) { // unchanged: keep the DOM (scroll position, focus, running animation)
      this.panelHtml = html;
      this.swapPanel(p, html);
    }
    this.renderStatus();
    if (this.selected && this.selected !== this.railShown) p.querySelector('.card.sel')?.scrollIntoView({ block: 'nearest' });
    this.railShown = this.selected;
  }

  /** One thread as a card: in the panel, or inside a floating box (box = its state). */
  cardHtml(c, route = currentRoute(), box = null) {
    const t = this.t;
    // The name as it is on the page now; a comment from before a rename keeps its old one in the tooltip.
    const found = c.target?.kind === 'element' && c.target.route === route ? this.resolve(c.target) : null;
    const named = found ? { ...c.target, name: undefined, path: undefined, ...this.nameOf(found) } : c.target;
    const where = (c) => (c.target?.kind === 'screen' ? `${t.screenLabel} ${c.target.route || ''}` : `${displayName(named)}${c.target?.also?.length ? ` ${t.more(c.target.also.length)}` : ''}`).trim();
    const badge = (c) => `#${c.number} ${typeCode(c.type)}${c.blocker ? '!' : ''}`;
    const mini = (c) => `<article class="card mini${c.draft ? ' draft' : ''}" data-id="${c.id}" data-a="select" tabindex="0" style="--c:${typeColor(c.type)}"${box ? ` title="${esc(t.unfold)}"` : ''}>
      <span class="badge">${esc(badge(c))}</span><span class="what">${esc(where(c))}</span><span class="snip">${c.text ? this.rich(c.text.replace(/\s+/g, ' ')) : esc(t.imageN(1))}</span>${c.replies.length ? `<span class="n">${c.replies.length}</span>` : ''}${box ? `<button type="button" class="icon del" data-a="float-close" title="${esc(t.closeBox)}" aria-label="${esc(t.closeBox)}">${icon(CLOSE, 16)}</button>` : ''}</article>`;
    const isFloat = !!box;
    if (isFloat ? box.folded : this.folded.has(c.id) || (this.compact && c.id !== this.selected && c.id !== this.editing)) return mini(c);
    const lost = c.target?.kind === 'element' && c.target.route === route && !found;
    const other = !!c.target?.route && c.target.route !== route;
    const href = commentHref(c);
    const was = c.target?.name && named.name !== c.target.name ? t.wasNamed(c.target.name) : '';
    const tip = [other ? t.open : t.show, named?.name || named?.path ? `${c.target.role || ''} ${c.target.label || ''}`.trim() : '', was].filter(Boolean).join('\n');
    const confirm = this.pendingDelete === c.id;
    // Editable until someone acted on it: the designer's own draft or open comment without an agent reply.
    const editable = c.origin !== 'ai' && (c.draft || (c.status === 'open' && !c.replies.some((r) => r.origin === 'ai')));
    const editing = editable && this.editing === c.id;
    const entries = [editing
      ? `<textarea class="edit" rows="3" aria-label="${esc(t.edit)}">${esc(c.text)}</textarea><div class="actions"><button type="button" data-a="edit-cancel">${esc(t.cancel)}</button><button type="button" class="primary" data-a="edit-save">${esc(t.save)}</button></div>`
      : `${c.text ? `<p class="text">${this.rich(c.text)}</p>` : ''}${this.attachedHtml(c)}`,
      ...c.replies.map((r) => `<div class="reply ${r.origin}"><b>${esc(r.author || (r.origin === 'ai' ? t.ai : t.you))}:</b> ${this.rich(r.text)}${this.attachedHtml(r)}</div>`)];
    // In a box the thread scrolls (newest at the bottom; a taller box shows more), in the panel older entries fold away.
    const hidden = isFloat || editing || this.expanded.has(c.id) ? 0 : Math.max(0, entries.length - THREAD_TAIL);
    const more = !isFloat && entries.length > THREAD_TAIL && !editing
      ? `<button type="button" class="older" data-a="older">${hidden ? `${icon(CHEVRON_RIGHT, 16)}${esc(t.older(hidden))}` : `${icon(EXPAND_MORE, 16)}${esc(t.fewer)}`}</button>` : '';
    return `<article class="card${this.pics.has(c.id) ? ' typing' : ''}${!isFloat && c.id === this.selected ? ' sel' : ''}${c.status === 'resolved' ? ' resolved' : ''}" data-id="${c.id}" style="--c:${typeColor(c.type)}">
      <header><span class="badge">${esc(badge(c))}${isCustomType(c.type) ? '' : ` ${esc(label(c.type, this.lang))}`}</span>
        ${c.draft ? `<span class="tag draft">${esc(t.draft)}</span>` : ''}${c.blocker ? `<span class="tag red">${esc(t.blocker)}</span>` : ''}${c.origin === 'ai' ? `<span class="tag">${esc(t.ai)}</span>` : ''}
        <select data-f="status" aria-label="Status">${STATUSES.map((s) => `<option value="${s}"${s === c.status ? ' selected' : ''}>${esc(label(s, this.lang, true))}</option>`).join('')}</select>
        ${editable && !editing ? `<button type="button" class="icon del" data-a="edit" title="${esc(t.edit)}" aria-label="${esc(t.edit)}">${icon(EDIT, 16)}</button>` : ''}
        <button type="button" class="icon del${confirm ? ' confirm' : ''}" data-a="delete" title="${esc(confirm ? t.delConfirm : t.del)}" aria-label="${esc(confirm ? t.delConfirm : t.del)}">${confirm ? esc(t.delConfirm) : icon(DELETE, 16)}</button>
        <button type="button" class="icon del" data-a="fold" title="${esc(t.fold)}" aria-label="${esc(t.fold)}">${icon(ARROW_UP, 16)}</button>${isFloat && box.group ? `<button type="button" class="icon del" data-a="float-unlink" title="${esc(t.unlink)}" aria-label="${esc(t.unlink)}">${icon(LINK_OFF, 14)}</button>` : ''}${isFloat ? `<button type="button" class="icon del" data-a="float-close" title="${esc(t.closeBox)}" aria-label="${esc(t.closeBox)}">${icon(CLOSE, 16)}</button>` : ''}</header>
      <div class="where"><a class="goto" href="${esc(href)}" data-a="show" title="${esc(tip)}">${esc(where(c))}</a>${other ? ` · <a class="goto" href="${esc(href)}" data-a="show" title="${esc(`${t.open}: ${c.target.pageTitle || pageHref(c.target)}`)}">↗ <code>${esc(c.target.route)}</code></a>` : ''}${lost ? ` · <em>${esc(t.notFound)}</em>` : ''}</div>
      ${isFloat ? `<div class="thread">${entries.join('')}</div>` : `${more}${entries.slice(hidden).join('')}`}
      <textarea rows="2" placeholder="${esc(t.replyPh)}"></textarea>
      ${this.picsHtml(c.id)}
      <div class="settle">${this.toolsHtml()}<button type="button" class="primary send" data-a="reply">${esc(t.reply)}</button>${c.draft ? `<button type="button" data-a="sendone">${esc(t.sendOne)}</button>` : c.status === 'resolved' ? `<button type="button" data-a="reopen">${esc(t.reopen)}</button>` : `<button type="button" class="ok" data-a="resolve">${icon(CHECK, 16)}${esc(t.resolve)}</button>`}</div></article>`;
  }

  /** Button bar: sparkle = agent state (working, ready, waiting for you, not connected); badge = questions + things to check. */
  renderFab() {
    const sp = this.$('.fab .spark');
    if (!sp) return;
    const { state, line, counts, questions, review } = this.agentInfo();
    const attention = questions + review;
    sp.className = `fb spark ${state === 'waiting' || (state !== 'working' && questions) ? 'waiting' : state}`;
    const tip = [line, counts].filter(Boolean).join(' · ');
    sp.title = tip; sp.setAttribute('aria-label', tip);
    const b = sp.querySelector('.badge-n');
    b.hidden = !attention; b.textContent = String(attention);
    this.$('.fab .main .count').textContent = String(this.comments.filter((c) => OPEN_STATUSES.includes(c.status)).length);
    this.$('.fab .note .count').textContent = String((this.notes.text.match(/^- +\S/gm) || []).length); // one list line = one note
    this.$('.fab .rail').innerHTML = icon(this.dock === 'left' ? PANEL_LEFT : PANEL_RIGHT);
    this.markWorking();
  }

  /** Agent line (live status from the agent), counts that need someone, and the round: collect toggle + send button. */
  /** What the agent is doing and what waits for whom – for the panel's status line and the sparkle in the button bar. */
  agentInfo() {
    const t = this.t;
    const a = this.agent && !this.agent.stale ? this.agent : null;
    const name = a?.name || 'Claude';
    const live = !!a?.connected;
    const sent = this.comments.filter((c) => !c.draft);
    const working = sent.filter((c) => c.status === 'in_progress');
    const drafts = this.comments.filter((c) => c.draft).length;
    const queue = sent.filter((c) => c.status === 'open' && c.origin !== 'ai').length;
    const questions = sent.filter((c) => c.status === 'question').length;
    const review = sent.filter((c) => c.status === 'implemented').length;
    let line, state;
    if (a?.state === 'working' || (a && working.length)) {
      const n = a.comment || working[0]?.number;
      line = n ? t.agentWorking(name, n) : t.agentBusy(name);
      state = 'working';
    } else if (a?.state === 'waiting') { line = t.agentWaiting(name); state = 'waiting'; }
    else if (a && live) { line = t.agentIdle(name); state = 'idle'; }
    else { line = t.agentOff; state = 'off'; }
    const note = a?.note && state !== 'off' ? ` · ${a.note}` : '';
    const counts = [queue && t.queue(queue), questions && t.questions(questions), review && t.review(review)].filter(Boolean).join(' · ');
    return { state, line: line + note, live, counts, drafts, questions, review };
  }

  renderStatus() {
    const el = this.panelOpen && this.$('.panel .status');
    if (!el) return;
    const t = this.t;
    const { state, line, live, counts, drafts, questions, review } = this.agentInfo();
    const dot = `<span class="dot${live ? ' live' : ''}"></span>`;
    const round = `<label class="row" title="${esc(t.collectHint)}"><input type="checkbox" data-f="collect"${this.collect ? ' checked' : ''}> ${esc(t.collect)}</label>
        <button type="button" class="primary" data-a="round"${drafts ? '' : ' disabled'}>${esc(drafts ? t.sendRound(drafts) : t.noDrafts)}</button>`;
    el.classList.toggle('shut', !this.statusOpen);
    if (!this.statusOpen) { // folded: the agent's dot and what waits for you stay visible on the unfold button
      const tip = [line, counts, t.statusMore].filter(Boolean).join(' · ');
      el.innerHTML = `<div class="round"><button type="button" class="icon sopen agent ${state}" data-a="status-toggle" aria-expanded="false" title="${esc(tip)}" aria-label="${esc(tip)}">${icon(CHEVRON_RIGHT, 16)}${dot}${questions + review ? `<span class="badge-n">${questions + review}</span>` : ''}</button>
        ${round}</div>`;
      return;
    }
    el.innerHTML = `<div class="agent ${state}"${state === 'off' ? ` title="${esc(t.agentOffHint)}"` : ''}>${dot}<span class="line">${esc(line)}</span>
        <button type="button" class="icon less" data-a="status-toggle" aria-expanded="true" title="${esc(t.statusLess)}" aria-label="${esc(t.statusLess)}">${icon(EXPAND_MORE, 16)}</button></div>
      ${counts ? `<div class="counts">${esc(counts)}</div>` : ''}
      <div class="round">${round}</div>`;
  }
}

/** A reply or edit field grows with its text (up to its CSS max-height), and shrinks back when text is removed. */
function grow(ta) {
  ta.style.height = 'auto';
  ta.style.height = `${ta.scrollHeight + ta.offsetHeight - ta.clientHeight}px`;
}

/** Path between two rects: leaves the side of `a` that faces `b`, enters `b` on the facing side; null if they overlap. */
function connector(a, b) {
  const inset = 7; // the box end sits inside the box, in its corner nearest the element
  const bx = (b.left + b.right) / 2, by = (b.top + b.bottom) / 2;
  if (a.right <= b.left || b.right <= a.left) {
    const toRight = b.left >= a.right;
    const x1 = toRight ? a.right - inset : a.left + inset, x2 = toRight ? b.left : b.right;
    const y1 = by < (a.top + a.bottom) / 2 ? a.top + inset : a.bottom - inset, y2 = by;
    const k = Math.max(30, Math.abs(x2 - x1) / 2) * (toRight ? 1 : -1);
    return { x1, y1, x2, y2, d: `M${x1},${y1} C${x1 + k},${y1} ${x2 - k},${y2} ${x2},${y2}` };
  }
  if (a.bottom <= b.top || b.bottom <= a.top) {
    const down = b.top >= a.bottom;
    const y1 = down ? a.bottom - inset : a.top + inset, y2 = down ? b.top : b.bottom;
    const x1 = bx < (a.left + a.right) / 2 ? a.left + inset : a.right - inset, x2 = bx;
    const k = Math.max(30, Math.abs(y2 - y1) / 2) * (down ? 1 : -1);
    return { x1, y1, x2, y2, d: `M${x1},${y1} C${x1},${y1 + k} ${x2},${y2 - k} ${x2},${y2}` };
  }
  return null;
}

function link({ x1, y1, x2, y2, d }, color) {
  return `<path d="${d}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".85"/>`
    + `<path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>`
    + `<circle cx="${x1}" cy="${y1}" r="4" fill="${color}" stroke="#fff" stroke-width="1.5"/><circle cx="${x2}" cy="${y2}" r="4.5" fill="#fff" stroke="${color}" stroke-width="2"/>`;
}

const STYLES = `
:host(.shot) * { visibility: hidden !important; }
:host { all: initial; font: 14px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; color: #0f172a; }
* { box-sizing: border-box; font: inherit; }
[hidden] { display: none !important; }
button, select { cursor: pointer; border: 1px solid #cbd5e1; background: #fff; color: #0f172a; border-radius: 6px; padding: 4px 8px; }
button:focus-visible, select:focus-visible, textarea:focus-visible { outline: 2px solid #2563eb; outline-offset: 1px; }
button.primary { background: #0f172a; color: #fff; border-color: #0f172a; }
.layer { position: fixed; inset: 0; pointer-events: none; z-index: 2147483000; }
.marks { position: fixed; inset: 0; width: 100vw; height: 100vh; overflow: visible; pointer-events: none; }
.links { position: fixed; inset: 0; width: 100vw; height: 100vh; overflow: visible; pointer-events: none; z-index: 2147483003; }
.hl { position: fixed; border: 2px solid #2563eb; background: rgba(37,99,235,.08); border-radius: 4px; pointer-events: none; }
.hlname { position: fixed; max-width: min(480px, calc(100vw - 8px)); padding: 2px 6px; border-radius: 4px; background: #2563eb; color: #fff; font-size: 12px; line-height: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none; }
.pin { position: fixed; pointer-events: auto; height: 30px; padding: 0; border: none; background: none; border-radius: 0; color: #fff; font-weight: 700; font-size: 12px; line-height: 1; }
.pin svg { position: absolute; left: 0; top: 0; overflow: visible; filter: drop-shadow(0 1px 2px rgba(0,0,0,.4)); }
.pin path { stroke: #fff; stroke-width: 2; stroke-linejoin: round; }
.pin span { position: absolute; left: 2px; top: 2px; height: 20px; width: calc(100% - 4px); display: flex; align-items: center; justify-content: center; }
.pin.sel path, .pin.open path { stroke: #0f172a; stroke-width: 2.5; }
.pin.draft path { stroke-dasharray: 4 3; }
.pin.draft svg { opacity: .8; }
.pin.lost svg { opacity: .55; }
.pin.lost path { stroke-dasharray: 2 2; }
.pin:focus-visible { outline: none; }
.pin:focus-visible path { stroke: #2563eb; stroke-width: 3; }
.fab { position: fixed; right: 16px; bottom: 16px; z-index: 2147483001; display: flex; align-items: center; gap: 2px; padding: 4px; border-radius: 26px; background: #2563eb; box-shadow: 0 2px 10px rgba(0,0,0,.3); }
.fb { display: flex; align-items: center; gap: 5px; height: 40px; min-width: 40px; justify-content: center; padding: 0 9px; border: none; border-radius: 20px; background: none; color: #fff; font-weight: 700; }
.fb:hover { background: #1d4ed8; }
.fb svg { display: block; flex: none; }
.fb.main.on { background: #1e40af; box-shadow: inset 0 0 0 2px #fff; }
.fb.spark { position: relative; min-width: 34px; width: 34px; height: 34px; padding: 0; margin: 0 2px; background: #fff; color: #94a3b8; }
.fb.spark:hover { background: #eff6ff; }
.fb.spark.idle { color: #16a34a; }
.fb.spark.working { color: #7c3aed; }
.fb.spark.working svg { animation: pp-pulse 1.2s ease-in-out infinite; }
.fb.spark.waiting { color: #d97706; }
.badge-n { position: absolute; top: -4px; right: -5px; min-width: 16px; height: 16px; padding: 0 3px; border-radius: 8px; background: #d97706; color: #fff; font-size: 10px; font-weight: 700; line-height: 1; border: 1.5px solid #f59e0b; display: flex; align-items: center; justify-content: center; font-variant-numeric: tabular-nums; } /* 16 px incl. border: centered in flex, not by line-height */
.banner { position: fixed; left: 50%; transform: translateX(-50%); top: 12px; z-index: 2147483002; background: #0f172a; color: #fff; padding: 8px 14px; border-radius: 8px; max-width: 90vw; }
.composer { position: fixed; z-index: 2147483002; width: 340px; min-width: 280px; min-height: 220px; background: #fff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px; box-shadow: 0 8px 30px rgba(0,0,0,.25); display: grid; grid-template-rows: auto auto minmax(60px, 1fr) auto auto; gap: 8px; }
.composer > textarea { resize: none; height: 100%; min-height: 60px; }
.composer .cgrip { position: absolute; right: 0; bottom: 0; width: 16px; height: 16px; cursor: nwse-resize; border-bottom-right-radius: 10px; background: linear-gradient(135deg, transparent 50%, #94a3b8 50%, #94a3b8 58%, transparent 58%, transparent 70%, #94a3b8 70%, #94a3b8 78%, transparent 78%); }
.who { font-size: 12px; color: #475569; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: move; user-select: none; }
.typepick { position: relative; justify-self: start; }
.chip { border: 1px solid var(--c); background: var(--c); color: #fff; border-radius: 12px; padding: 2px 10px; font-size: 12px; font-weight: 600; cursor: pointer; max-width: 300px; }
.chip::placeholder { color: rgba(255,255,255,.85); font-weight: 400; }
.chip:focus { background: #fff; color: #0f172a; cursor: text; outline: 2px solid var(--c); outline-offset: 0; }
.chip:focus::placeholder { color: #64748b; }
.menu { position: absolute; left: 0; top: calc(100% + 4px); z-index: 1; min-width: 200px; max-height: 240px; overflow: auto; margin: 0; padding: 4px; list-style: none; background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; box-shadow: 0 8px 24px rgba(0,0,0,.18); }
.menu li { padding: 4px 8px; border-radius: 5px; cursor: pointer; font-size: 13px; display: flex; gap: 8px; align-items: baseline; }
.menu li b { color: var(--c); min-width: 1.6em; }
.menu li[aria-selected="true"], .menu li:hover { background: #f1f5f9; }
.menu .new { color: var(--c); font-weight: 600; }
textarea { width: 100%; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px; resize: vertical; color: #0f172a; background: #fff; }
.row { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.foot { display: grid; gap: 8px; min-width: 0; }
.tools { display: inline-flex; gap: 2px; margin-right: auto; }
.checks .tools { margin: 0 0 0 auto; }
.tool { border-color: transparent; background: none; color: #64748b; }
.tool:hover { background: #f1f5f9; color: #0f172a; }
.pics, .att { display: flex; flex-wrap: wrap; gap: 6px; }
.att { margin-top: 4px; }
.pic { position: relative; }
.pic img, .att img { display: block; height: 56px; min-width: 28px; max-width: 140px; object-fit: cover; border: 1px solid #cbd5e1; border-radius: 6px; background: #fff; }
.att img { height: 84px; max-width: 220px; }
.att a { border-radius: 6px; }
.att a:focus-visible { outline: 2px solid #2563eb; outline-offset: 1px; }
.pic button { position: absolute; top: -5px; right: -5px; padding: 2px; border-radius: 50%; background: #0f172a; border-color: #fff; color: #fff; }
.sw { display: inline-block; flex: none; width: 12px; height: 12px; border: 1px solid rgba(15,23,42,.35); border-radius: 3px; vertical-align: -1px; background: linear-gradient(var(--sw), var(--sw)), repeating-conic-gradient(#cbd5e1 0 25%, #fff 0 50%) 0 0 / 6px 6px; }
.col { white-space: nowrap; }
.col .sw { margin-right: 3px; }
.ref { color: #1d4ed8; background: #eff6ff; border-radius: 4px; padding: 0 3px; }
.menu.names { position: fixed; top: 0; z-index: 2147483004; }
.names svg { align-self: center; }
.picker { position: fixed; z-index: 2147483004; width: 224px; padding: 10px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; background: #fff; border: 1px solid #cbd5e1; border-radius: 10px; box-shadow: 0 8px 30px rgba(0,0,0,.25); }
.picker pinpoint-color { width: 100%; height: 160px; }
.prow { display: flex; align-items: center; gap: 6px; }
.prow .sw { width: 22px; height: 22px; border-radius: 5px; }
.prow input { flex: 1; min-width: 0; border: 1px solid #cbd5e1; border-radius: 6px; padding: 4px 6px; color: #0f172a; background: #fff; font-size: 13px; }
.prow input:focus-visible { outline: 2px solid #2563eb; outline-offset: 1px; }
.prow input[aria-invalid="true"] { border-color: #dc2626; }
.actions { display: flex; gap: 6px; justify-content: flex-end; flex-wrap: wrap; }
.panel { position: fixed; top: 0; right: 0; bottom: 0; max-width: 100vw; z-index: 2147483001; background: #f8fafc; border-left: 1px solid #cbd5e1; box-shadow: -4px 0 20px rgba(0,0,0,.15); display: flex; flex-direction: column; }
.panel.left { right: auto; left: 0; border-left: none; border-right: 1px solid #cbd5e1; box-shadow: 4px 0 20px rgba(0,0,0,.15); }
.panel.float { right: auto; bottom: auto; border: 1px solid #cbd5e1; border-radius: 10px; box-shadow: 0 10px 40px rgba(0,0,0,.25); }
.panel .head { cursor: grab; }
.panel .head:active { cursor: grabbing; }
.dockhint { position: fixed; top: 0; bottom: 0; z-index: 2147483000; background: rgba(37,99,235,.12); border: 2px dashed #2563eb; pointer-events: none; }
.dockhint.left { left: 0; } .dockhint.right { right: 0; }
.grip { position: absolute; top: 0; bottom: 0; left: -3px; width: 7px; cursor: ew-resize; z-index: 1; }
.panel.left .grip { left: auto; right: -3px; }
.grip:hover { background: rgba(37,99,235,.25); }
.head { display: flex; gap: 6px; align-items: center; padding: 10px; border-bottom: 1px solid #e2e8f0; }
.head { flex-wrap: wrap; }
.tabs { flex: 1; display: flex; gap: 2px; min-width: max-content; }
.tabs button { border-color: transparent; background: none; color: #64748b; font-weight: 600; padding: 4px 6px; }
.tabs button[aria-selected="true"] { color: #0f172a; box-shadow: inset 0 -2px 0 #0f172a; border-radius: 6px 6px 0 0; }
.notes { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 6px; padding: 10px; }
.notes textarea { flex: 1; overscroll-behavior: contain; resize: none; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; line-height: 1.5; padding: 8px; }
.nfoot { display: flex; gap: 8px; justify-content: space-between; align-items: baseline; font-size: 12px; color: #64748b; min-width: 0; }
.nstate.warn { color: #b45309; }
.nfile { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.conflict { background: #fef3c7; border: 1px solid #f59e0b; border-radius: 8px; padding: 8px; font-size: 13px; display: grid; gap: 6px; }
.conflict p { margin: 0; }
button.icon { padding: 3px 5px; line-height: 1; display: inline-flex; align-items: center; justify-content: center; }
button.withicon, button.ok, .older { display: inline-flex; align-items: center; gap: 3px; }
button.withicon svg, button.ok svg, .older svg, button.icon svg { flex: none; display: block; }
.opts { display: flex; gap: 14px; padding: 6px 10px; }
.list { position: relative; flex: 1 1 auto; min-height: 0; overflow: auto; overflow-anchor: none; overscroll-behavior: contain; grid-auto-rows: max-content; padding: 0 10px ${LIST_END}px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; align-content: start; }
.card { min-width: 0; background: #fff; border: 1px solid #e2e8f0; border-left: 4px solid var(--c); border-radius: 8px; padding: 8px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
.card.sel { box-shadow: 0 0 0 2px #0f172a; }
.card.ghost { position: absolute; left: 10px; right: 10px; box-sizing: border-box; pointer-events: none; }
.card header { display: flex; gap: 6px; align-items: center; }
.card header .badge { white-space: nowrap; }
.card header .tag { flex: none; }
.card header select { margin-left: auto; font-size: 12px; min-width: 0; max-width: 50%; }
.card header .del { flex: none; }
.card .del { border-color: transparent; background: none; color: #94a3b8; padding: 3px 4px; }
.card .del:hover { color: #b91c1c; }
.card .del.confirm { color: #fff; background: #b91c1c; font-size: 12px; padding: 2px 6px; }
.floats { position: fixed; inset: 0; pointer-events: none; z-index: 2147483002; }
.float { position: fixed; pointer-events: auto; display: flex; flex-direction: column; border-radius: 9px; box-shadow: 0 8px 30px rgba(0,0,0,.25); }
.float > .card { flex: 1; min-height: 0; display: flex; flex-direction: column; border-color: #cbd5e1; }
.float > .card > * { flex: none; }
.float > .card.mini { flex-direction: row; align-items: baseline; }
.float > .card.mini .snip { flex: 1; }
.float > .card.mini .del { align-self: center; margin-left: auto; }
.float header { cursor: grab; }
.float header:active { cursor: grabbing; }
.float .mini { cursor: grab; }
.card textarea { max-height: 40vh; overflow-y: auto; } /* grows with its text up to here (grow()) */
.float .thread { flex: 1 1 auto; min-height: 0; max-height: 190px; overflow: auto; display: grid; gap: 6px; align-content: start; }
.float.sized .thread { max-height: none; }
.rh { position: absolute; z-index: 1; }
.rh[data-e="n"], .rh[data-e="s"] { left: 8px; right: 8px; height: 7px; cursor: ns-resize; }
.rh[data-e="n"] { top: -3px; } .rh[data-e="s"] { bottom: -3px; }
.rh[data-e="e"], .rh[data-e="w"] { top: 8px; bottom: 8px; width: 7px; cursor: ew-resize; }
.rh[data-e="e"] { right: -3px; } .rh[data-e="w"] { left: -3px; }
.rh[data-e$="e"][data-e^="n"], .rh[data-e$="w"][data-e^="s"] { width: 12px; height: 12px; cursor: nesw-resize; }
.rh[data-e$="w"][data-e^="n"], .rh[data-e$="e"][data-e^="s"] { width: 12px; height: 12px; cursor: nwse-resize; }
.rh[data-e="ne"] { top: -4px; right: -4px; } .rh[data-e="nw"] { top: -4px; left: -4px; }
.rh[data-e="se"] { bottom: -4px; right: -4px; } .rh[data-e="sw"] { bottom: -4px; left: -4px; }
.settle { display: flex; justify-content: flex-end; gap: 6px; }
.card .settle .send { display: none; }
.card.typing .settle .send { display: inline-block; }
.card.resolved:not(.typing) > textarea:not(.edit, :focus) { display: none; } /* done: no empty reply field */
.card.typing .settle > :not(.send, .tools) { display: none; }
.card.resolved:not(.typing) .settle .tools { display: none; }
.checks { display: flex; gap: 14px; flex-wrap: wrap; }
.older { justify-self: start; border: none; background: none; color: #2563eb; padding: 0; font-size: 12px; }
.older:hover { text-decoration: underline; }
button.ok { border-color: #16a34a; color: #15803d; font-weight: 600; }
button.ok:hover { background: #16a34a; color: #fff; }
.card.mini { display: flex; gap: 8px; align-items: baseline; padding: 5px 8px; cursor: pointer; white-space: nowrap; overflow: hidden; }
.card.mini:hover { background: #f1f5f9; }
.card.mini:focus-visible { outline: 2px solid #2563eb; outline-offset: 1px; }
.mini .what { font-size: 12px; color: #475569; flex: 0 1 auto; max-width: 40%; overflow: hidden; text-overflow: ellipsis; }
.mini .snip { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.mini .n { font-size: 11px; color: #64748b; background: #e2e8f0; border-radius: 8px; padding: 0 6px; }
.list.compact { gap: 4px; }
.badge { font-weight: 700; color: var(--c); }
.tag { font-size: 11px; background: #e2e8f0; border-radius: 4px; padding: 1px 5px; }
.tag.red { background: #fee2e2; color: #b91c1c; }
.tag.draft { background: #fef9c3; color: #854d0e; }
.card.mini.draft { border-style: dashed; border-left-style: solid; }
.status { margin: 0 10px 8px; padding: 8px; background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; display: grid; gap: 6px; font-size: 13px; }
.status .agent { display: flex; align-items: center; gap: 8px; min-width: 0; }
.status .line { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.status .agent.off { color: #64748b; }
.status .agent.waiting .line { color: #b45309; font-weight: 600; }
.status .dot { flex: none; width: 9px; height: 9px; border-radius: 50%; background: #cbd5e1; }
.status .dot.live { background: #16a34a; }
.status .agent.working .dot { background: #7c3aed; animation: pp-pulse 1.2s ease-in-out infinite; }
.status .agent .less { margin-left: auto; flex: none; border-color: transparent; background: none; color: #64748b; }
.status .agent .less svg { transform: rotate(180deg); }
.status.shut { padding: 6px 8px; }
.status .sopen { position: relative; flex: none; gap: 5px; padding: 4px 6px; border-color: transparent; background: none; color: #64748b; }
.status .sopen:hover, .status .less:hover { background: #f1f5f9; color: #0f172a; }
.status .sopen .badge-n { top: -5px; right: -7px; }
.status.shut .round { flex-wrap: nowrap; }
.status.shut .round label { margin-right: auto; min-width: 0; }
.pin.working svg { animation: pp-glow 1.4s ease-in-out infinite; }
.card.working { outline: 2px solid #7c3aed; outline-offset: 1px; animation: pp-ring 1.4s ease-in-out infinite; }
@keyframes pp-glow { 50% { filter: drop-shadow(0 0 3px #7c3aed) drop-shadow(0 0 7px #a78bfa); } }
@keyframes pp-ring { 50% { outline-color: rgba(124,58,237,.25); } }
@media (prefers-reduced-motion: reduce) { .pin.working svg, .card.working, .status .dot, .fb.spark.working svg { animation: none; } }
@keyframes pp-pulse { 50% { opacity: .35; } }
.status .counts { color: #475569; font-size: 12px; }
.status .round { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
button:disabled { opacity: .5; cursor: default; }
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
