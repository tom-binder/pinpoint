<h1><img src="docs/images/logo-wordmark.svg" alt="pinpoint" height="56"></h1>

English · [Deutsch](README.de.md)

**Comment on coded designs right in the browser.** Click an element, write a note, and a pin sits on it. Every comment lands as JSON + Markdown in your repo, so designers, developers and AI agents all work from one list.

![The pinpoint panel on a demo app: pins on the page, threads with an agent's reply and status](docs/images/overlay.png)

- **Any stack, no code change.** A local proxy in front of your dev server (Vite, Next, Astro, Storybook, Rails …) or a static folder injects the overlay. HMR and WebSockets pass through.
- **Context with every comment.** Route, CSS selector, component name (from `data-ux`, `data-component`, `data-testid` or BEM classes), role, label, section, text snippet, size, viewport and optional page context (theme, platform). An agent can find the element without asking.
- **One schema for all comments** ([`pinpoint/1`](schema/SCHEMA.md)). Nine types with short prefixes (plus your own), five statuses, blockers, AI authorship. The same prefixes work in Figma comments.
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

### In the background: start, stop, status

```bash
pinpoint start --target 5173   # or --dir screens/; prints the address and returns
pinpoint status                # running? where?
pinpoint stop
pinpoint start                 # same as last time
```

There is one server per project; a second `start` just names the address of the running one. It keeps running until `stop`, independent of the terminal or agent session that started it. The port is derived from the project (4400–4499, next free one if taken), so the address stays the same; `--port` overrides it.

**Which address?** `--host` wins. Otherwise:

1. `PINPOINT_PUBLIC_URL` is set, e.g. `https://my-server.ts.net:{port}/`: an HTTPS proxy (Caddy, `tailscale serve` …) stands in front. pinpoint listens on 127.0.0.1 only and names this address; it warns if the proxy does not lead to it. Set it once per machine, in the environment or as a line in `~/.config/pinpoint/env`.
2. The machine is in a Tailscale network: pinpoint listens on the Tailscale address, reachable from your devices there (and not on `localhost`; use `--host 127.0.0.1` for that).
3. Otherwise 127.0.0.1, with the SSH tunnel command for access from elsewhere.

State and log live next to the store in `pinpoint.server.json` and `pinpoint.server.log`. Don't commit them; put `pinpoint.server.*` in `.gitignore`.

## Commenting

Press **Alt+C** (or the add-comment button) and click any element. Type your note, optionally starting with a prefix, and save with **⌘/Ctrl+Enter**. **Shift+click** collects several elements for one comment, before or while you write; the pin sits on the first, lines lead to all.

**The button bar** (bottom right): the sparkle shows the agent – violet while it works, green when ready, amber when it waits for you or has questions or things to check (with a count), grey when not connected; a click opens the comments. Then: new comment with the number of open comments, new note with the number of notes (opens the Notes tab with a fresh line; each line starting with `- ` counts as one note), and the comment panel. Pins have the shape of the add-comment bubble in their type's colour; drafts are dashed, implemented ones striped green.

![Writing a comment: the composer on a button, the type chip, a D!: prefix turns it into a design blocker](docs/images/composer.png)

| Prefix | Type | Prefix | Type |
|---|---|---|---|
| `D:` | design | `B:` | bug |
| `C:` | content | `A:` | a11y |
| `L:` | logic | `I:` | idea |
| `E:` | decision | `M:` | manually changed |
| `?:` | question | | |

Words work as aliases too (`design:`, `ux:`, `copy:`, `question:` …; German words as well, see the [schema](schema/SCHEMA.md)). Agents write `[AI-D]`. Without a prefix the type chosen in the composer applies (default: design).

**Choosing a type, adding your own.** The composer shows one chip with the current type. Click it (or Tab to it) and type: the menu filters by code, name or alias; ↑/↓ and Enter pick. If nothing matches, Enter creates a new type with that word, e.g. `perf` or `seo`. Once a custom type is in use, it works as a prefix too (`perf: …`, `perf!: …`) and appears in the menu, the export (`perf:`) and the CLI (`--type perf`).

### Why prefixes?

A prefix costs one letter and tells everyone what kind of work a comment asks for – before anyone reads the whole text.

- **Different types need different handling.** `B:` is a defect to fix, `E:` needs someone to decide, not someone to code. `?:` asks and requests no change, so an agent answers instead of editing. `I:` is parked for later and stays out of the current round. `M:` marks a hand-made change that an agent must not overwrite.
- **Agents act on it.** An agent reading the list can sort and route without guessing intent: answer questions, prepare options for decisions, fix bugs, leave `M:` alone.
- **Triage at a glance.** Pins are coloured by type, and the Markdown export shows type and prefix per row. "12 open, 3 of them content" tells you who has to act.
- **One vocabulary everywhere.** The same prefixes work in pinpoint, in Figma comments and in commit or chat messages. Rounds from different sources can be compared and counted the same way.
- **Fast.** Typing `C:` is quicker than picking from a menu; the type chip in the composer switches automatically as you type.

### Blockers

A `!` before the colon (`D!:`, `C!:`, `[AI-L!]`) marks a **blocker**: this must be fixed before the design is approved or shipped. It is a gate, not a measure of how much you dislike something.

| Use a blocker for | Not for |
|---|---|
| The task fails or the flow is broken | Taste and polish ("a bit more air") |
| Wrong data, prices, legal or safety text | Ideas for later (`I:`) |
| An accessibility barrier (keyboard trap, unreadable contrast) | Questions you are merely curious about |
| A missing decision that stops further work | Anything you would accept if time runs out |

- **How to set it:** `!` in the prefix, the **Blocker** checkbox in the composer, or `pinpoint add … --blocker`.
- **What you see:** the pin shows `7!`, the thread a red **Blocker** tag, and the Markdown export counts blockers in its summary line and marks each row.
- **Independent of type and status.** Any type can be a blocker (`D!`, `C!`, `B!` …). It stays a blocker until a person resolves the comment; `implemented` is not enough.
- **pinpoint does not enforce it.** Nothing is locked. The rule lives in your process: work blockers first, and approve a round only when the export shows `Blockers: 0` among open comments. Use blockers sparingly – if half the list is red, the marker stops meaning anything.

### Panel and statuses

The panel lists comments by status (open · all · resolved), optionally for the current page only. A line connects the selected thread to its element, and the composer to the element you clicked. The composer opens beside its element and clear of the panel; drag it by its top line, resize it from its bottom-right corner (the text field grows with it; the size is remembered). Reply fields grow with what you type. Each thread has replies and a status; under the reply field sits **Resolve** (with a check icon), which turns into **Reply** as soon as you type (the status menu still sets any status); on a resolved thread the empty reply field is hidden until you reopen it; delete hides behind the trash icon and asks once more. The element under the thread's heading (its name in the component, e.g. *product-card › price*, or without one *Button "Notify me"*; comment mode shows the name while you hover) is a link: a click scrolls to the element and selects the thread, even on another page; Cmd/Ctrl-click or "Copy link" gives you its deep link.

**Keeping the page visible.** Pull the panel away by its header, or use the float button, and it becomes a window you move and resize freely; push it a little (8 px) past the left or right screen edge – a blue frame shows where – and drop it, and it docks there. Docked, its inner edge sets the width. All of this is remembered. When you select a thread whose element sits under the panel, the panel moves to the other side for that view. **Compact** shows one line per thread – number, type, element, start of the text – and expands only the selected one. Opening one folds the one that was open, and the line you clicked stays under the pointer.

**Boxes on the page.** A click on a pin opens its thread as a box beside the element, outside the panel; a second click closes it. Drag a box by its header, resize it from any edge or corner, and collapse it to one line with ▴ or a double-click on its header (the same works for cards in the panel). In a box the thread scrolls, newest at the bottom: a taller box shows more of it. Several boxes can be open at once, each with its line to its element, and they stay where you left them across reloads. **Magnetic:** a box dragged within 12 px of another box or the panel sticks to it, edges lined up; stuck boxes move together, and boxes stuck to the floating panel move with it. Drag with **Alt** or click the unlink icon to take a box out of its group.

**From comment to page.** A thread written on another page shows its route as a link ("Open page"): pinpoint loads that page with the query string it had when the comment was written (platform, filters, open tab …), waits for the element to render, scrolls to it and selects the thread. With "This page only" on, the list ends with "+ N on other pages" – one click shows them. Every comment also has a deep link, `?pinpoint=<number>`, which opens the page with that thread selected; the Markdown export adds it to each comment as **Page**.

Statuses: `open` → `question` / `in_progress` → `implemented` → `resolved`. A person's reply to a `question` reopens it.

### Colours, element names, images

The composer and every reply field have three small buttons.

- **Colour** (palette icon, or type `#color`): pick with the field and hue slider, type any CSS colour (HEX, `rgb()`, `hsl()`, `oklch()` …), or take one from the screen (Chrome and Edge, over HTTPS or on localhost). The code goes into the text; threads show it with a swatch. The text stays plain text, so agents read the code as it is.
- **Element names:** type `#` and choose from the names on the page (`#product-card__title`), taken from `data-ux`, `data-component`, `data-testid` and BEM classes. `#` plus 3, 4, 6 or 8 hex digits is always a colour, `#123` is comment 123 if there is one.
- **Images:** paste, drop, or use the image button (PNG, JPEG, WebP, GIF; up to 10 per comment or reply, 5 MB each, longer edges scaled down to 2560 px). The capture button takes a screenshot of the comment's element without pinpoint on it, or of the visible page for a screen comment; the browser asks for permission each time, and offers it only over HTTPS or on localhost.

Images are saved next to the store in `<store>.assets/` and **stay local**: the folder ignores itself in git, so someone else's checkout has the comment but not the image. Exports, `pinpoint list` and the channel give agents the file paths. Deleting a comment deletes its images.

### Notes

The panel's second tab, **Notes**, is a plain text editor for everything that is not tied to an element: ideas, things for later, a list for the next session. It saves itself as you type (Cmd/Ctrl+S or Cmd/Ctrl+Enter saves at once) into one Markdown file, `<store>.notes.md` next to the store, so an agent can read it. With `--notes FILE` it edits any other file instead, e.g. an inbox your agent already works from. If the file changes elsewhere while you type (say, the agent marked an item done), pinpoint does not overwrite it: you choose between loading that version and keeping yours. Without your own changes, the editor simply picks up the new text.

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

### Rounds instead of single comments

By default the panel has **“Collect, then send”** on: new comments are **drafts** (yellow tag, dashed pin). Agents don't see them – neither `pinpoint list` nor the channel. **“Send round (n)”** releases them all at once; a single draft goes with **“Send now”**. Thread replies are always sent right away. Untick it to send every comment immediately (the behaviour up to 0.6). From the terminal: `pinpoint send`.

### What the agent is doing

A status line at the top of the panel shows **“Claude is working on #7 · Adjusting spacing”**, “Claude is waiting for you” or “Claude ready”, plus what is queued, how many questions wait for you and what is ready to check. The green dot means connected live (channel, below); it turns violet and pulses while the agent works, and the pin and card of the comment it is on pulse along. The chevron folds the status area down to the round controls, keeping the dot and the count of questions and things to check on the unfold button (remembered). Agents without the channel report through the CLI:

```bash
pinpoint agent working 7 "Adjusting spacing"   # or: idle, waiting
```

The status lives in `reviews/pinpoint.agent.json` next to the store – don't commit it (`*.agent.json` in `.gitignore`). After 10 minutes without a sign of life it counts as stale.

## Live with Claude Code (channel)

`pinpoint channel` is an MCP channel for Claude Code: when you send a round or reply in a thread, it lands in the running Claude session **at once** – no polling. Claude answers through tools in the same thread (`pinpoint_reply`, `pinpoint_status`, `pinpoint_agent`, `pinpoint_list`) and sets the status as it goes: `in_progress` when it starts, `question` when it needs you, `implemented` when done. The thread becomes a chat with Claude, right at the element.

Add a `.mcp.json` to the project folder (or extend it):

```json
{ "mcpServers": { "pinpoint": { "command": "pinpoint", "args": ["channel"] } } }
```

Then start Claude Code with the channel – custom channels currently run only as a development channel in an interactive session:

```bash
claude --dangerously-load-development-channels server:pinpoint
# also controllable from phone/browser:
claude --dangerously-load-development-channels server:pinpoint --remote-control "my-project"
```

On first start Claude Code asks whether to use the MCP server and whether you really want the development channel. Limits: channels are a research preview (the protocol may change), need a claude.ai login or Console key, and sessions that `claude remote-control` starts itself in server mode don't load a channel. pinpoint deliberately does not relay permission prompts, because anyone who can reach its port could approve them.

**Start pinpoint from the session.** The channel can stay loaded all the time: it waits quietly while no server runs. Ask Claude to start, stop or check pinpoint and it uses `pinpoint_start`, `pinpoint_stop` and `pinpoint_server`, the same as the commands above.

**Two sessions on one project:** only the first gets the comments pushed. The second says so once, stays passive and takes over within seconds when the first ends. The lock is `pinpoint.channel.lock` next to the store (`pinpoint.channel.lock` in `.gitignore`).

## Vite plugin (optional)

Inside a Vite project you can skip the proxy:

```js
// vite.config.js
import pinpoint from 'pinpoint/vite';
export default defineConfig({ plugins: [pinpoint({ store: 'reviews/pinpoint.json', lang: 'en' })] }); // notes: 'NOTES.md' optional
```

The overlay only loads in `vite dev`; production builds stay clean.

## Options

| Option | Default | |
|---|---|---|
| `--target <url\|port>` / `--dir <folder>` | – | exactly one |
| `--host` | all interfaces (`start`: see above) | address to listen on; `127.0.0.1` lets only this machine (or an SSH tunnel) reach it |
| `--port` | 4400 (`start`: derived from the project) | proxy port |
| `--store` | `reviews/pinpoint.json` | JSON source; Markdown log next to it |
| `--notes` | `<store>.notes.md` | Markdown file behind the panel's Notes tab |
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
