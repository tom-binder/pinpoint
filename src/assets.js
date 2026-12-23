// pinpoint · images attached to comments and replies: files next to the store in <store>.assets/.
// They stay local: the folder ignores itself in git.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { httpError } from './store.js';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const NAME = /^a-[a-z0-9]+-[a-f0-9]+\.(png|jpg|webp|gif)$/;
const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

export const assetsDirFor = (store) => `${store.replace(/\.json$/i, '')}.assets`;

/** The type comes from the content, never from what the client says (no SVG: it can carry scripts). */
function typeOf(b) {
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (/^GIF8[79]a$/.test(b.toString('latin1', 0, 6))) return 'gif';
  return null;
}

/** Save an image; returns its path relative to the store's folder, as used in `attachments[].file`. */
export function saveAsset(store, buf) {
  if (buf.length > MAX_IMAGE_BYTES) throw httpError(413, 'Image is larger than 5 MB');
  const ext = typeOf(buf);
  if (!ext) throw httpError(415, 'Not a PNG, JPEG, WebP or GIF image');
  const dir = assetsDirFor(store);
  fs.mkdirSync(dir, { recursive: true });
  const ignore = path.join(dir, '.gitignore');
  if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, '# pinpoint images stay local\n*\n');
  const name = `a-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(dir, name), buf);
  return `${path.basename(dir)}/${name}`;
}

/** { file, type } of an image by its name, or null. */
export function findAsset(store, name) {
  const ext = String(name).match(NAME)?.[1];
  const file = ext && path.join(assetsDirFor(store), name);
  return file && fs.existsSync(file) ? { file, type: MIME[ext] } : null;
}

/** Delete the images of a comment and its replies. */
export function removeAssets(store, comment) {
  for (const a of [comment, ...comment.replies].flatMap((x) => x.attachments || [])) {
    const found = findAsset(store, path.basename(a.file));
    if (found) fs.rmSync(found.file, { force: true });
  }
}
