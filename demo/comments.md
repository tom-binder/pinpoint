# Comments – export 2026-12-11 18:50

Comments: 5 · open: 4 · Blockers: 1 · by AI: 1 · schema `pinpoint/1`

| # | ID | Prefix | Type | Status | Element | Author | Date | Replies | Excerpt |
|---|---|---|---|---|---|---|---|---|---|
| #1 | `c-mxja7yj0-6beb16` | `D:` | Design | Open | Filters `/` | Designer | 2026-12-11 18:50 | 0 | Filter chips need a count, e.g. "Floor 3 (4)" – otherwise people click into empt |
| #2 | `c-mxja7ynu-928c68` | `C:` | Content | Implemented – please check | "12 rooms free in Building B today" `/` | Designer | 2026-12-11 18:50 | 1 | "12 rooms free" – say for when. At 3 pm this is misleading. |
| #3 | `c-mxja7ys3-5faf20` | `[AI-L!]` | Logic · **Blocker** | Open | Button "Notify me" `/` | Agent | 2026-12-11 18:50 | 0 | R1-004 · "Notify me" has no confirmation state – after the click nothing changes |
| #4 | `c-mxja7ywj-20dec0` | `A:` | Accessibility | Resolved | Key figures `/` | Designer | 2026-12-11 18:50 | 1 | Muted labels in the stats are 4.1:1 – below AA for 13 px text |
| #5 | `c-mxja7z0v-13a596` | `?:` | Question | Waiting for reply | Navigation: Main `/` | Designer | 2026-12-11 18:50 | 1 | Do all roles need "Reports" in the main navigation? |

## #1 `D:` Design – Open

- **Element:** Filters `/`
- **Selector:** `.filters`
- **Author / date:** Designer · 2026-12-11 18:50

Filter chips need a count, e.g. "Floor 3 (4)" – otherwise people click into empty results

## #2 `C:` Content – Implemented – please check

- **Element:** "12 rooms free in Building B today" `/`
- **Selector:** `main section > p.sub`
- **Author / date:** Designer · 2026-12-11 18:50

"12 rooms free" – say for when. At 3 pm this is misleading.

> **Agent** · 2026-12-11 18:50 (`r-mxja7z55-955757`)
>
> Changed to "12 rooms free now · 9 after 14:00"; copy updated in 05-content.md.

## #3 `[AI-L!]` Logic – Open

- **Element:** Button "Notify me" `/`
- **Selector:** `[data-testid="room-birch"] .btn`
- **Author / date:** Agent · 2026-12-11 18:50

R1-004 · "Notify me" has no confirmation state – after the click nothing changes. Proposal: A) button turns into "We will notify you" (recommended) · B) toast. Ref: H1 · Z9 · severity 3

## #4 `A:` Accessibility – Resolved

- **Element:** Key figures `/`
- **Selector:** `.stats`
- **Author / date:** Designer · 2026-12-11 18:50

Muted labels in the stats are 4.1:1 – below AA for 13 px text

> **Agent** · 2026-12-11 18:50 (`r-mxja7z9h-b901cd`)
>
> Muted text token raised to #4f5a56 (5.2:1).

## #5 `?:` Question – Waiting for reply

- **Element:** Navigation: Main `/`
- **Selector:** `nav[aria-label="Main"]`
- **Author / date:** Designer · 2026-12-11 18:50

Do all roles need "Reports" in the main navigation?

> **Agent** · 2026-12-11 18:50 (`r-mxja7zia-20bc4c`)
>
> Only Admin and Facility have reports today (PRD role matrix). Hide it for Member?
