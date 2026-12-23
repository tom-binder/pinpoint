# pinpoint comment schema – v1 (`pinpoint/1`)

One schema for design comments from every source: coded pages (pinpoint overlay) and Figma (read by design-ops `figma-comments.py`). Canonical names are English words; **every alias is accepted**, case-insensitive. Implementation: `src/schema.js` (JavaScript, browser + Node). Other implementations state which schema version they follow.

## Types

| Canonical | Aliases (first = short code) | Meaning |
|---|---|---|
| `design` | `D`, `ux`, `gestaltung` | Layout, visuals, interaction |
| `content` | `C`, `text`, `copy`, `inhalt` | Copy, data, imagery |
| `logic` | `L`, `logik` | Behaviour, rules, flow |
| `decision` | `E`, `dec`, `entscheidung` | A decision is needed |
| `question` | `?`, `Q`, `frage` | Question, no change requested |
| `bug` | `B`, `fehler` | Functional defect |
| `a11y` | `A`, `barrierefreiheit` | Accessibility |
| `idea` | `I`, `idee` | Idea for later |
| `manual` | `M`, `manuell` | Changed by hand – do not overwrite |

### Custom types

Besides the nine built-in types, `type` may be any short lowercase word: `^[a-zäöüß][a-z0-9äöüß-]{0,23}$` (spaces become `-`), e.g. `perf`, `seo`, `dark-mode`. A built-in name or alias always resolves to its built-in type, so `ux` stays `design`. A custom type's short code and label are the word itself (prefix `perf:`, AI form `[AI-perf]`). In comment text a custom word only counts as a prefix once that type is used in the store; until then `perf: …` stays plain text unless the type is given explicitly (overlay menu, API `type`, CLI `--type`). Readers that only know the built-in types should show unknown types as they are. Implementation: `customType`, `normalizeType` in `src/schema.js`.

## Writing a prefix (in comment text)

| Form | Example | Result |
|---|---|---|
| Alias + colon | `D: Team names larger` · `design: …` · `ux: …` | type `design` |
| Blocker | `D!: …` · `content!: …` | `blocker: true` |
| AI finding | `[AI-L] …` · `[AI-D!] …` (German alias `[KI-…]`) | `origin: "ai"` |
| Older bracket form | `[D] …` · `[D!] …` | type, blocker |

Only known aliases (and custom types in use) count: `E-Mail: …` or `Da: …` stay plain text. Without a prefix the overlay's type choice applies (default `design`).

## Status

| Status | Set by | Meaning |
|---|---|---|
| `open` | anyone | new or reopened |
| `question` | agent | waiting for the designer's reply (a human reply sets it back to `open`) |
| `in_progress` | agent | being worked on |
| `implemented` | agent | done, waiting for the designer's visual check |
| `resolved` | **human only** | checked and closed (UI button or CLI `--human`) |

Aliases: `offen`, `rückfrage`, `in arbeit`, `umgesetzt`/`done` → `implemented`, `erledigt`/`closed` → `resolved`.

**Drafts:** a comment with `"draft": true` is still being collected by the designer: agents and exports for agents leave it out. Sending (panel “Send round”, `pinpoint send`, API `POST /__pinpoint/api/round` or `PATCH {draft:false}`) removes the field and sets `sentAt`. Only `open` comments can be drafts: an agent's reply or any other status sends the comment as well. Additive field – still `pinpoint/1`.

**Agent status** is not part of the store: `<store>.agent.json` holds `{ state: idle|working|waiting, comment?, note?, name?, connected?, updatedAt, heartbeatAt }`, written by `pinpoint agent`, the channel, or `PUT /__pinpoint/api/agent`.

## Record

```jsonc
{
  "schema": "pinpoint/1", "updatedAt": "ISO", "nextNumber": 12,
  "comments": [{
    "id": "c-…", "number": 11,              // number: stable, shown as #11 everywhere
    "source": "web" | "figma",
    "origin": "human" | "ai",
    "type": "design" /* or a custom word */, "blocker": false, "status": "open",
    "text": "…", "author": "optional",
    "target": {                              // one of:
      "kind": "element", "url": "…", "route": "/pattern/badge", "pageTitle": "…",
      "selector": "#main > section:nth-of-type(2) > dl", "tag": "dl", "role": "Key figures",
      "label": "\"Total terms 360 …\"", "section": "Section \"…\"", "textSnippet": "first 90 chars",
      "name": "product-card__price", "path": ["product-grid", "product-card"], // optional, see "Element names"
      "rect": { "width": 1150, "height": 105 }, "viewport": { "width": 1440, "height": 900 },
      "position": { "xPct": 49.8, "yDoc": 436 }, "context": { "theme": "dark" },
      "also": [{ "selector": "…", "tag": "button", "role": "Button", "label": "…", "textSnippet": "…" }] // optional: more elements, same page
    } | { "kind": "screen", "route": "…", "viewport": {…}, "position": {…} }
      | { "kind": "figma", "fileKey": "…", "nodeId": "1:23", "frameId": "1:2", "nodeName": "…" },
    "createdAt": "ISO", "updatedAt": "ISO",
    "replies": [{ "id": "r-…", "origin": "human" | "ai", "author": "optional", "text": "…", "createdAt": "ISO" }]
  }]
}
```

**Route** = path plus hash route (`#/…`); the query string is ignored for matching, the full address stays in `url`.

**Opening a comment's page:** path + query + hash of `url` (host and port ignored, so a proxy and a dev server both work), else `route`. Deep link: add `pinpoint=<number>` or `pinpoint=<id>` to the query; the overlay removes the parameter, loads the comment's page if needed and selects it.

**Several elements** (Shift+click in the overlay): `target` is the first, `also` lists the others on the same page (up to 20, same fields as an element target without `url`/`route`/`viewport`/`context`). The pin sits on the first; lines lead to all.

**Element names** (optional, display only): `name` is what the element is called in its component, `path` the components around it, outermost first (up to 4). Source, first match wins: `data-ux`, `data-component`, `data-testid`, BEM class (`block__element`, modifier dropped). Both are recorded when the comment is written; the overlay shows the current name if it has changed. `also` entries can have them too. Elements are never looked up by name.

**Images** (optional): `attachments` on a comment or a reply, up to 10: `[{ "file": "pinpoint.assets/a-….webp", "w": 960, "h": 540, "kind": "upload" | "capture" }]`. `file` is relative to the store's folder; the files are local and may be missing in another checkout. `text` may be empty if there are images. Upload: `POST /__pinpoint/api/assets` with the image as body and its `image/…` content type → `{ file }`.

**Inside a text**, `#` + 3, 4, 6 or 8 hex digits is a colour (also `rgb()`, `hsl()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`), `#` + a word an element name (`#product-card__price`). Exception: `#123` means comment 123 if it exists. The text itself is stored unchanged.

**Finding an element again** after code changes: `selector` first, accepted only if the element's text still starts with `textSnippet`; otherwise the first element with the same `tag` whose text starts with the snippet; otherwise the stored `position` (pin shown dashed as "element not found").

## Markdown export

Same shape as design-ops' Figma export: a summary table (`#`, ID, prefix, type, status, element, author, date, replies, excerpt), then one section per comment with element, selector, text snippet, viewport/context, author/date, text and thread. Language `en` or `de`.

## Versioning
Additive changes (new alias, new optional field) keep `pinpoint/1`. Renaming or removing a canonical name or field → `pinpoint/2`.
