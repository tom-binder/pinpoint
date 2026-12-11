# pinpoint

Comment on coded designs right in the browser. Pins sit on the element; every comment is stored as JSON + Markdown in your repo, so designers, devs and AI agents work from the same list.

- **Works with any stack, no code change:** a local proxy in front of your dev server (Vite, Next, Astro, Storybook, Rails …) or a static folder injects the overlay. HMR/WebSockets pass through.
- **Rich context per comment:** route, CSS selector, role, label, section, text snippet, size, viewport, optional page context (theme, platform).
- **One schema for all comments** (`schema/SCHEMA.md`, `pinpoint/1`): types `design · content · logic · decision · question · bug · a11y · idea · manual` with aliases (`D:` `C!:` `ux:` `[AI-L]` …), statuses `open → question / in_progress → implemented → resolved`. Only a human resolves.
- **Agent-friendly CLI:** export as Markdown, reply in the thread, set status.
- No dependencies, Node ≥ 18.

## Use

```bash
npm install -g github:tom-binder/pinpoint

# in your project folder (store: reviews/pinpoint.json + reviews/pinpoint.md)
pinpoint serve --target 5173      # dev server on :5173 → open http://localhost:4400
pinpoint serve --dir screens/     # static HTML, e.g. key screens
```

In the browser: **Alt+C** or 💬 → click an element → type, optionally with a prefix (`D!: Quote größer`) → **⌘/Ctrl+Enter**. The panel lists open comments (filter: open · all · resolved, this page only), threads, status, "Show" (jumps to the page and element), "✓ Resolve".

### For agents

```bash
pinpoint list --out reviews/R3-comments.md          # open comments as Markdown (or --json)
pinpoint add "[AI-D] Spacing uneven" --route /checkout --selector "main form"   # finding on an element
pinpoint reply 7 "Done: 18 px, token num/odds" --status implemented
pinpoint reply 8 "A or B?" --status question
pinpoint status 9 in_progress
```

Agents never set `resolved` (the CLI refuses it without `--human`); the designer checks `implemented` comments and resolves them in the browser.

### Vite plugin (optional, in-project)

```js
import pinpoint from 'pinpoint/vite';
export default defineConfig({ plugins: [pinpoint({ store: 'reviews/pinpoint.json', lang: 'de' })] });
```

### Options

| Option | Default | |
|---|---|---|
| `--target <url\|port>` / `--dir <folder>` | – | exactly one |
| `--port` | 4400 | proxy port |
| `--store` | `reviews/pinpoint.json` | JSON source; Markdown log next to it |
| `--lang de\|en` | `PINPOINT_LANG`, `LANG` | Markdown log and overlay language (overlay otherwise follows the browser) |

Page context for exports: `<html data-pinpoint-context="theme=dark,platform=ios">`.

## Limits

- Local only (localhost). Comments from stakeholders on a hosted preview are a later stage.
- The proxy removes `Content-Security-Policy` from HTML responses so the overlay can load – dev use only.
- Elements are found again by selector + text snippet; after big restructures a pin may show dashed ("element not found") – the comment keeps route and position.

## Develop

```bash
npm test        # schema, store, Markdown, proxy, static server
```

Origin: rebuilt framework-free from a project review overlay; used by design-ops for code-first design reviews.
