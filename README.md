# pinpoint

**Comment on coded designs right in the browser.** Click an element, write a note, and a pin sits on it. Every comment lands as JSON + Markdown in your repo, so designers, developers and AI agents all work from one list.

![The pinpoint panel on a demo app: pins on the page, threads with an agent's reply and status](docs/images/overlay.png)

- **Any stack, no code change.** A local proxy in front of your dev server (Vite, Next, Astro, Storybook, Rails …) or a static folder injects the overlay. HMR and WebSockets pass through.
- **Context with every comment.** Route, CSS selector, role, label, section, text snippet, size, viewport and optional page context (theme, platform). An agent can find the element without asking.
- **One schema for all comments** ([`pinpoint/1`](schema/SCHEMA.md)). Nine types with short prefixes, five statuses, blockers, AI authorship. The same prefixes work in Figma comments.
- **Agents reply, humans resolve.** The CLI lists, adds and answers comments; only a person sets `resolved`.
- Zero dependencies, Node ≥ 18, MIT.

## Quick start

```bash
npm install -g github:tom-binder/pinpoint

# in your project folder
pinpoint serve --target 5173      # dev server on :5173 → open http://localhost:4400
pinpoint serve --dir screens/     # or a folder of static HTML
```

Comments go to `reviews/pinpoint.json`, with a readable log next to it in `reviews/pinpoint.md`. Commit both.

Try the demo from this repo: `pinpoint serve --dir demo --store demo/comments.json` → <http://localhost:4400>.

## Commenting

Press **Alt+C** (or 💬) and click any element. Type your note, optionally starting with a prefix, and save with **⌘/Ctrl+Enter**.

![Writing a comment: the composer on a button, type chips, a D!: prefix turns it into a design blocker](docs/images/composer.png)

| Prefix | Type | Prefix | Type |
|---|---|---|---|
| `D:` | design | `B:` | bug |
| `C:` | content | `A:` | a11y |
| `L:` | logic | `I:` | idea |
| `E:` | decision | `M:` | manually changed |
| `?:` | question | | |

Add `!` for a blocker (`D!:`). Agents write `[AI-L!]`. Words work as aliases too (`ux:`, `copy:`, `frage:` …).

The panel lists comments by status (open · all · resolved), optionally for the current page only. Each thread has replies, a status, **Show** (jumps to the page and the element) and **✓ Resolve**.

Statuses: `open` → `question` / `in_progress` → `implemented` → `resolved`. A person's reply to a `question` reopens it.

## For agents

![CLI session: export, add a finding, reply as implemented; the CLI refuses resolved without a human](docs/images/cli.png)

```bash
pinpoint list --out reviews/R3-comments.md      # open comments as Markdown (or --json, --status all)
pinpoint add "[AI-D] Spacing uneven" --route /checkout --selector "main form"
pinpoint reply 7 "Done: 18 px, token num/odds" --status implemented
pinpoint reply 8 "A or B?" --status question
pinpoint status 9 in_progress
```

The browser picks up changes within a few seconds. The designer checks `implemented` comments and resolves them there.

## Vite plugin (optional)

Inside a Vite project you can skip the proxy:

```js
// vite.config.js
import pinpoint from 'pinpoint/vite';
export default defineConfig({ plugins: [pinpoint({ store: 'reviews/pinpoint.json', lang: 'en' })] });
```

The overlay only loads in `vite dev`; production builds stay clean.

## Options

| Option | Default | |
|---|---|---|
| `--target <url\|port>` / `--dir <folder>` | – | exactly one |
| `--port` | 4400 | proxy port |
| `--store` | `reviews/pinpoint.json` | JSON source; Markdown log next to it |
| `--lang en\|de` | `PINPOINT_LANG`, `LANG` | log and overlay language (otherwise the overlay follows the browser) |

Page context for exports: `<html data-pinpoint-context="theme=dark,platform=ios">`.

## Limits

- Local only (localhost). Stakeholder comments on a hosted preview are not covered yet.
- The proxy strips `Content-Security-Policy` from HTML responses so the overlay can load. Use it for development only.
- Elements are found again by selector and text snippet. After a large restructure a pin may show dashed ("element not found"); the comment keeps its route and position.

## Develop

```bash
npm test                  # schema, store, Markdown, proxy, static server
scripts/screenshots.sh    # regenerates docs/images from the demo (local Chrome)
```

pinpoint is the comment tool of [design-ops](https://github.com/tom-binder/design-ops), an AI-assisted product design process, and works fine on its own.

## License

MIT
