// pinpoint · free-form notes: one Markdown file, edited in the panel's "Notes" tab.
// Default: <store>.notes.md next to the store; --notes FILE points it anywhere (e.g. an existing inbox.md).
// Every read returns a version (hash of the content); a write must name the version it was based on,
// so an edit in the panel never overwrites what someone else (an agent, an editor) wrote in between.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function notesPathFor(store) {
  return store.replace(/\.json$/i, '') + '.notes.md';
}

const versionOf = (text) => crypto.createHash('sha1').update(text).digest('hex').slice(0, 16);

export function readNotes(file) {
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  return { text, version: versionOf(text) };
}

/** Write if the file is still at `base`; otherwise throw 409 with the current state. */
export function writeNotes(file, { text, base } = {}) {
  if (typeof text !== 'string') throw Object.assign(new Error('text must be a string'), { status: 400 });
  const cur = readNotes(file);
  if (base !== cur.version && text !== cur.text) throw Object.assign(new Error('Notes changed elsewhere'), { status: 409, current: cur });
  if (text !== cur.text) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, text, 'utf8');
    fs.renameSync(tmp, file);
  }
  return { text, version: versionOf(text) };
}
