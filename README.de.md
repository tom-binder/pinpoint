<h1><img src="docs/images/logo-wordmark.svg" alt="pinpoint" height="56"></h1>

[English](README.md) · Deutsch

**Kommentare auf gecodeten Designs, direkt im Browser.** Element anklicken, Notiz schreiben – und ein Pin sitzt darauf. Jeder Kommentar landet als JSON + Markdown in deinem Repo, so arbeiten Designer, Entwickler und KI-Agenten mit einer gemeinsamen Liste.

![Das pinpoint-Panel auf einer Demo-App: Pins auf der Seite, Threads mit Antwort eines Agenten und Status](docs/images/overlay.png)

- **Jeder Stack, keine Codeänderung.** Ein lokaler Proxy vor deinem Dev-Server (Vite, Next, Astro, Storybook, Rails …) oder ein statischer Ordner blendet das Overlay ein. HMR und WebSockets laufen durch.
- **Kontext zu jedem Kommentar.** Route, CSS-Selektor, Komponentenname (aus `data-ux`, `data-component`, `data-testid` oder BEM-Klassen), Rolle, Beschriftung, Abschnitt, Textanfang, Größe, Viewport und optional Seitenkontext (Theme, Plattform). Ein Agent findet das Element, ohne nachzufragen.
- **Ein Schema für alle Kommentare** ([`pinpoint/1`](schema/SCHEMA.md)). Neun Typen mit kurzen Präfixen (plus eigene), fünf Status, Blocker, KI-Urheberschaft. Dieselben Präfixe funktionieren in Figma-Kommentaren.
- **Agenten antworten, Menschen schließen ab.** Die CLI listet, ergänzt und beantwortet Kommentare; nur ein Mensch setzt `resolved`.
- Keine Abhängigkeiten, Node ≥ 18, MIT.

## Schnellstart

```bash
npm install -g github:tom-binder/pinpoint

# im Projektordner
pinpoint serve --target 5173      # Dev-Server auf :5173 → http://localhost:4400 öffnen
pinpoint serve --dir screens/     # oder ein Ordner mit statischem HTML
```

Kommentare landen in `reviews/pinpoint.json`, daneben ein lesbares Protokoll in `reviews/pinpoint.md`. Beides committen.

Demo aus diesem Repo: `pinpoint serve --dir demo --store demo/comments.json --lang de` → <http://localhost:4400>.

### Im Hintergrund: start, stop, status

```bash
pinpoint start --target 5173   # oder --dir screens/; nennt die Adresse und kehrt zurück
pinpoint status                # läuft es? wo?
pinpoint stop
pinpoint start                 # wie beim letzten Mal
```

Pro Projekt gibt es einen Server; ein zweites `start` nennt nur die Adresse des laufenden. Er läuft bis `stop`, unabhängig vom Terminal oder der Agent-Session, die ihn gestartet hat. Der Port wird aus dem Projekt abgeleitet (4400–4499, belegt: der nächste freie), die Adresse bleibt also gleich; `--port` überschreibt ihn.

**Welche Adresse?** `--host` hat Vorrang. Sonst:

1. `PINPOINT_PUBLIC_URL` ist gesetzt, z. B. `https://mein-server.ts.net:{port}/`: Davor steht ein HTTPS-Proxy (Caddy, `tailscale serve` …). pinpoint lauscht nur auf 127.0.0.1 und nennt diese Adresse; führt der Proxy nicht dorthin, warnt es. Einmal pro Rechner setzen, in der Umgebung oder als Zeile in `~/.config/pinpoint/env`.
2. Der Rechner ist in einem Tailscale-Netz: pinpoint lauscht auf der Tailscale-Adresse und ist von deinen Geräten dort erreichbar (nicht über `localhost`; dafür `--host 127.0.0.1`).
3. Sonst 127.0.0.1, mit dem SSH-Tunnel-Befehl für den Zugriff von anderswo.

Zustand und Log liegen neben dem Store in `pinpoint.server.json` und `pinpoint.server.log`. Nicht committen; `pinpoint.server.*` in `.gitignore` aufnehmen.

## Kommentieren

**Alt+C** drücken (oder den Kommentar-Knopf) und ein beliebiges Element anklicken. Notiz schreiben, optional mit einem Präfix am Anfang, und mit **⌘/Strg+Enter** speichern. Mit **Shift+Klick** sammelst du mehrere Elemente für einen Kommentar, vorher oder während du schreibst; der Pin sitzt am ersten, Linien führen zu allen.

**Die Knopfleiste** (unten rechts): Das Sparkle zeigt den Agenten – violett, während er arbeitet, grün, wenn er bereit ist, orange, wenn er auf dich wartet oder Rückfragen oder Prüfpunkte hat (mit Zahl), grau, wenn er nicht verbunden ist; ein Klick öffnet die Kommentare. Dann: neuer Kommentar mit der Zahl offener Kommentare, neue Notiz mit der Zahl der Notizen (öffnet den Notizen-Tab mit einer frischen Zeile; jede Zeile, die mit `- ` beginnt, zählt als eine Notiz) und das Kommentar-Panel. Pins haben die Form der Kommentar-Sprechblase in der Farbe ihres Typs; Entwürfe sind gestrichelt, umgesetzte grün gestreift.

![Kommentar schreiben: der Editor an einem Button, der Typ-Chip, das Präfix D!: macht daraus einen Design-Blocker](docs/images/composer.png)

| Präfix | Typ | Präfix | Typ |
|---|---|---|---|
| `D:` | Design | `B:` | Bug |
| `C:` | Inhalt (content) | `A:` | Barrierefreiheit (a11y) |
| `L:` | Logik | `I:` | Idee |
| `E:` | Entscheidung | `M:` | manuell geändert |
| `?:` | Frage | | |

Wörter gehen auch (`gestaltung:`, `inhalt:`, `logik:`, `frage:`, `fehler:`, `idee:` …; ebenso die englischen, siehe [Schema](schema/SCHEMA.md)). Agenten schreiben `[AI-D]` (älter: `[KI-D]`). Ohne Präfix gilt der im Editor gewählte Typ (Standard: Design).

**Typ wählen, eigene anlegen.** Der Editor zeigt einen Chip mit dem aktuellen Typ. Anklicken (oder per Tab hin) und tippen: Das Menü filtert nach Kürzel, Name oder Alias; ↑/↓ und Enter wählen. Passt nichts, legt Enter einen neuen Typ mit diesem Wort an, z. B. `perf` oder `seo`. Sobald ein eigener Typ benutzt wird, funktioniert er auch als Präfix (`perf: …`, `perf!: …`) und erscheint im Menü, im Export (`perf:`) und in der CLI (`--type perf`).

### Warum Präfixe?

Ein Präfix kostet einen Buchstaben und sagt allen, welche Art Arbeit ein Kommentar verlangt – bevor jemand den ganzen Text liest.

- **Verschiedene Typen brauchen verschiedene Behandlung.** `B:` ist ein Fehler zum Beheben, `E:` braucht jemanden, der entscheidet – nicht jemanden, der codet. `?:` fragt und verlangt keine Änderung, also antwortet ein Agent, statt zu editieren. `I:` ist für später geparkt und bleibt aus der aktuellen Runde heraus. `M:` markiert eine Handänderung, die ein Agent nicht überschreiben darf.
- **Agenten handeln danach.** Ein Agent kann die Liste sortieren und verteilen, ohne die Absicht zu raten: Fragen beantworten, für Entscheidungen Optionen vorbereiten, Bugs beheben, `M:` in Ruhe lassen.
- **Triage auf einen Blick.** Pins sind nach Typ eingefärbt, der Markdown-Export zeigt Typ und Präfix pro Zeile. „12 offen, davon 3 Inhalt" sagt dir, wer handeln muss.
- **Ein Vokabular überall.** Dieselben Präfixe funktionieren in pinpoint, in Figma-Kommentaren und in Commit- oder Chat-Nachrichten. Runden aus verschiedenen Quellen lassen sich gleich vergleichen und zählen.
- **Schnell.** `C:` zu tippen geht schneller als die Auswahl in einem Menü; der Typ-Chip im Editor springt beim Tippen automatisch mit.

### Blocker

Ein `!` vor dem Doppelpunkt (`D!:`, `C!:`, `[AI-L!]`) markiert einen **Blocker**: Das muss behoben sein, bevor das Design freigegeben oder ausgeliefert wird. Ein Blocker ist eine Schranke, kein Maß dafür, wie sehr dich etwas stört.

| Blocker für | Kein Blocker für |
|---|---|
| Die Aufgabe scheitert oder der Flow ist kaputt | Geschmack und Feinschliff („etwas mehr Luft") |
| Falsche Daten, Preise, Rechts- oder Sicherheitstexte | Ideen für später (`I:`) |
| Eine Barriere (Tastaturfalle, unlesbarer Kontrast) | Fragen aus reiner Neugier |
| Eine fehlende Entscheidung, ohne die es nicht weitergeht | Alles, was du akzeptieren würdest, wenn die Zeit knapp wird |

- **So setzt du ihn:** `!` im Präfix, die Checkbox **Blocker** im Editor oder `pinpoint add … --blocker`.
- **Das siehst du:** Der Pin zeigt `7!`, der Thread ein rotes **Blocker**-Tag, und der Markdown-Export zählt Blocker in seiner Zusammenfassung und markiert jede Zeile.
- **Unabhängig von Typ und Status.** Jeder Typ kann ein Blocker sein (`D!`, `C!`, `B!` …). Er bleibt ein Blocker, bis ein Mensch den Kommentar abschließt; `implemented` reicht nicht.
- **pinpoint erzwingt nichts.** Nichts wird gesperrt. Die Regel lebt in eurem Prozess: Blocker zuerst bearbeiten und eine Runde erst freigeben, wenn der Export unter den offenen Kommentaren `Blocker: 0` zeigt. Sparsam einsetzen – ist die halbe Liste rot, bedeutet die Markierung nichts mehr.

### Panel und Status

Das Panel listet Kommentare nach Status (offen · alle · erledigt), optional nur für die aktuelle Seite. Eine Linie verbindet den ausgewählten Thread mit seinem Element und den Editor mit dem angeklickten Element. Der Editor öffnet neben seinem Element und nicht über dem Panel; an seiner obersten Zeile ziehst du ihn weg, an der Ecke unten rechts änderst du seine Größe (das Textfeld wächst mit, die Größe wird gemerkt). Antwortfelder wachsen mit dem Text. Jeder Thread hat Antworten und einen Status; unter dem Antwortfeld steht **Erledigt** (mit Haken-Icon), das zu **Antworten** wird, sobald du tippst (im Status-Menü lässt sich trotzdem jeder Status setzen); bei erledigten Threads ist das leere Antwortfeld ausgeblendet, bis du sie wieder öffnest; Löschen steckt hinter dem Papierkorb-Symbol und fragt noch einmal nach. Das Element unter der Thread-Überschrift (sein Name in der Komponente, z. B. *product-card › price*, ohne Namen *Button „Notify me“*; im Kommentar-Modus steht der Name beim Überfahren daneben) ist ein Link: Ein Klick scrollt zum Element und wählt den Thread aus, auch auf einer anderen Seite; Cmd/Strg-Klick oder „Link kopieren“ liefert den Direktlink.

**Die Seite bleibt sichtbar.** Ziehst du das Panel am Kopf weg oder nimmst den Lösen-Knopf, wird es ein Fenster, das du frei verschiebst und in der Größe änderst; schiebst du es ein Stück (8 px) über den linken oder rechten Bildschirmrand (ein blauer Rahmen zeigt wo) und lässt los, dockt es dort an. Angedockt stellt seine Innenkante die Breite ein. Alles wird gemerkt. Wählst du einen Thread, dessen Element unter dem Panel liegt, wechselt das Panel für diese Ansicht auf die andere Seite. **Kompakt** zeigt eine Zeile pro Thread – Nummer, Typ, Element, Textanfang – und klappt nur den ausgewählten auf. Öffnest du einen, klappt der bisher offene zu, und die angeklickte Zeile bleibt unter dem Mauszeiger.

**Boxen auf der Seite.** Ein Klick auf einen Pin öffnet seinen Thread als Box neben dem Element, außerhalb des Panels; ein zweiter Klick schließt sie. Am Kopf ziehst du die Box herum, an jedem Rand und jeder Ecke änderst du ihre Größe, mit ▴ oder einem Doppelklick auf den Kopf klappst du sie auf eine Zeile ein (das geht auch mit Karten im Panel). In der Box scrollt der Thread, das Neueste unten: Eine höhere Box zeigt mehr davon. Mehrere Boxen können gleichzeitig offen sein, jede mit ihrer Linie zum Element, und sie bleiben auch nach dem Neuladen, wo du sie hingestellt hast. **Magnetisch:** Eine Box, die du bis auf 12 px an eine andere Box oder das Panel ziehst, rastet dort ein, Kanten bündig; zusammengesteckte Boxen bewegen sich gemeinsam, und Boxen am schwebenden Panel fahren mit ihm mit. Mit **Alt** ziehen oder das Trennen-Symbol klicken löst eine Box aus ihrer Gruppe.

**Vom Kommentar zur Seite.** Ein Thread von einer anderen Seite zeigt deren Route als Link („Seite öffnen“): pinpoint lädt die Seite mit dem Query-String, den sie beim Kommentieren hatte (Plattform, Filter, offener Tab …), wartet, bis das Element gerendert ist, scrollt hin und wählt den Thread aus. Ist „Nur diese Seite“ aktiv, endet die Liste mit „+ N auf anderen Seiten“ – ein Klick zeigt sie. Jeder Kommentar hat außerdem einen Direktlink, `?pinpoint=<Nummer>`, der die Seite mit ausgewähltem Thread öffnet; der Markdown-Export führt ihn bei jedem Kommentar als **Seite**.

Status: `open` → `question` / `in_progress` → `implemented` → `resolved`. Antwortet ein Mensch auf eine `question`, ist der Kommentar wieder offen.

### Farben, Elementnamen, Bilder

Im Composer und in jedem Antwortfeld gibt es drei kleine Knöpfe.

- **Farbe** (Paletten-Icon, oder `#farbe` tippen): im Farbfeld wählen, eine beliebige CSS-Farbe eingeben (HEX, `rgb()`, `hsl()`, `oklch()` …) oder vom Bildschirm aufnehmen (Chrome und Edge, über HTTPS oder auf localhost). Der Code landet im Text, Threads zeigen ihn mit Farbfeld. Der Text bleibt reiner Text, Agenten lesen den Code also unverändert.
- **Elementnamen:** `#` tippen und einen Namen der Seite wählen (`#product-card__title`), aus `data-ux`, `data-component`, `data-testid` und BEM-Klassen. `#` plus 3, 4, 6 oder 8 Hex-Zeichen ist immer eine Farbe, `#123` ist Kommentar 123, falls es ihn gibt.
- **Bilder:** einfügen, hineinziehen oder über den Bild-Knopf wählen (PNG, JPEG, WebP, GIF; bis 10 pro Kommentar oder Antwort, je 5 MB, längere Kanten werden auf 2560 px verkleinert). Der Aufnahme-Knopf macht einen Screenshot vom Element des Kommentars, ohne pinpoint darauf, bei Screen-Kommentaren von der sichtbaren Seite. Der Browser fragt jedes Mal um Erlaubnis und bietet das nur über HTTPS oder auf localhost an.

Bilder liegen neben dem Store in `<store>.assets/` und **bleiben lokal**: Der Ordner ignoriert sich in Git selbst, in einem anderen Checkout gibt es also den Kommentar, aber nicht das Bild. Exporte, `pinpoint list` und der Channel nennen Agenten die Dateipfade. Wird ein Kommentar gelöscht, verschwinden auch seine Bilder.

### Notizen

Der zweite Tab im Panel, **Notizen**, ist ein einfacher Texteditor für alles, was an keinem Element hängt: Ideen, Dinge für später, eine Liste für die nächste Session. Er speichert beim Tippen von selbst (Cmd/Strg+S oder Cmd/Strg+Enter sofort) in eine Markdown-Datei, `<store>.notes.md` neben dem Store, damit ein Agent sie lesen kann. Mit `--notes DATEI` bearbeitet er stattdessen eine beliebige andere Datei, z. B. eine Inbox, aus der dein Agent ohnehin arbeitet. Ändert sich die Datei woanders, während du tippst (etwa weil der Agent einen Punkt als erledigt markiert hat), überschreibt pinpoint sie nicht: Du wählst, ob du jene Fassung lädst oder deine behältst. Ohne eigene Änderungen übernimmt der Editor den neuen Text einfach.

## Für Agenten

![CLI-Sitzung: Export, Befund ergänzen, als umgesetzt beantworten; die CLI verweigert resolved ohne Menschen](docs/images/cli.png)

```bash
pinpoint list --out reviews/R3-comments.md      # offene Kommentare als Markdown (oder --json, --status all)
pinpoint add "[AI-D] Abstände uneinheitlich" --route /checkout --selector "main form"
pinpoint reply 7 "Erledigt: 18 px, Token num/odds" --status implemented
pinpoint reply 8 "A oder B?" --status question
pinpoint status 9 in_progress
```

Der Browser übernimmt Änderungen innerhalb weniger Sekunden. Die Designerin oder der Designer prüft `implemented`-Kommentare und schließt sie dort ab.

### Runden statt Einzelkommentare

Standardmäßig ist im Panel **„Sammeln, dann senden“** an: Neue Kommentare sind **Entwürfe** (gelb markiert, Pin gestrichelt). Agenten sehen sie nicht – weder `pinpoint list` noch der Channel. Erst **„Runde senden (n)“** gibt sie frei, auf einen Schlag; ein einzelner Entwurf geht mit **„Jetzt senden“**. Antworten im Thread gehen immer sofort raus. Ohne Haken wird jeder Kommentar direkt gesendet (wie bis 0.6). Im Terminal: `pinpoint send`.

### Was der Agent gerade tut

Oben im Panel steht eine Statuszeile: **„Claude arbeitet an #7 · Passe Abstände an“**, „Claude wartet auf dich“ oder „Claude bereit“, darunter, was in der Warteschlange liegt, wie viele Rückfragen an dich offen sind und was zu prüfen ist. Der grüne Punkt heißt: live verbunden (Channel, siehe unten); solange der Agent arbeitet, wird er violett und pulsiert, und Pin und Karte des Kommentars, an dem er sitzt, pulsieren mit. Der Pfeil klappt den Statusbereich auf die Runden-Bedienung zusammen; Punkt und Zahl der Rückfragen und zu prüfenden Kommentare bleiben am Aufklapp-Knopf sichtbar (wird gemerkt). Agenten ohne Channel melden sich per CLI:

```bash
pinpoint agent working 7 "Passe Abstände an"   # oder: idle, waiting
```

Der Status liegt in `reviews/pinpoint.agent.json` neben dem Store – nicht committen (`*.agent.json` in `.gitignore`). Nach 10 Minuten ohne Lebenszeichen gilt er als veraltet.

## Live mit Claude Code (Channel)

`pinpoint channel` ist ein MCP-Channel für Claude Code: Sendest du eine Runde oder antwortest in einem Thread, landet das **sofort** in der laufenden Claude-Session – kein Polling. Claude antwortet über Werkzeuge im selben Thread (`pinpoint_reply`, `pinpoint_status`, `pinpoint_agent`, `pinpoint_list`) und setzt dabei den Status: `in_progress` beim Start, `question` bei einer Rückfrage, `implemented` wenn fertig. So wird der Thread zum Chat mit Claude, direkt am Element.

Im Projektordner eine `.mcp.json` anlegen (oder ergänzen):

```json
{ "mcpServers": { "pinpoint": { "command": "pinpoint", "args": ["channel", "--lang", "de"] } } }
```

Dann Claude Code mit dem Channel starten – eigene Channels laufen derzeit nur als Entwicklungs-Channel in einer interaktiven Session:

```bash
claude --dangerously-load-development-channels server:pinpoint
# zusätzlich vom Handy/Browser steuerbar:
claude --dangerously-load-development-channels server:pinpoint --remote-control "mein-projekt"
```

Beim ersten Start fragt Claude Code, ob es den MCP-Server nutzen soll und ob du den Entwicklungs-Channel wirklich willst. Grenzen: Channels sind eine Research Preview (Protokoll kann sich ändern), brauchen einen claude.ai-Login oder Console-Key, und Sessions, die `claude remote-control` im Server-Modus selbst startet, laden keinen Channel. Freigaben (Permission Relay) leitet pinpoint bewusst nicht weiter, weil jeder, der den Port erreicht, sie erteilen könnte.

**pinpoint aus der Session starten.** Der Channel kann immer geladen sein: Solange kein Server läuft, wartet er still. Bitte Claude, pinpoint zu starten, zu stoppen oder nachzusehen, dann nutzt es `pinpoint_start`, `pinpoint_stop` und `pinpoint_server`, dasselbe wie die Befehle oben.

**Zwei Sessions, ein Projekt:** Nur die erste bekommt die Kommentare. Die zweite meldet das einmal, bleibt passiv und übernimmt innerhalb von Sekunden, wenn die erste endet. Die Sperre ist `pinpoint.channel.lock` neben dem Store (`pinpoint.channel.lock` in `.gitignore`).

## Vite-Plugin (optional)

In einem Vite-Projekt geht es auch ohne Proxy:

```js
// vite.config.js
import pinpoint from 'pinpoint/vite';
export default defineConfig({ plugins: [pinpoint({ store: 'reviews/pinpoint.json', lang: 'de' })] }); // notes: 'NOTIZEN.md' optional
```

Das Overlay lädt nur in `vite dev`; Produktions-Builds bleiben sauber.

## Optionen

| Option | Standard | |
|---|---|---|
| `--target <url\|port>` / `--dir <ordner>` | – | genau eins davon |
| `--host` | alle Schnittstellen (`start`: siehe oben) | Adresse zum Lauschen; mit `127.0.0.1` erreicht es nur dieser Rechner (oder ein SSH-Tunnel) |
| `--port` | 4400 (`start`: aus dem Projekt abgeleitet) | Proxy-Port |
| `--store` | `reviews/pinpoint.json` | JSON-Quelle; Markdown-Protokoll daneben |
| `--notes` | `<store>.notes.md` | Markdown-Datei hinter dem Tab „Notizen“ im Panel |
| `--lang en\|de` | `PINPOINT_LANG`, `LANG` | Sprache von Protokoll und Overlay (sonst folgt das Overlay dem Browser) |

Seitenkontext für Exporte: `<html data-pinpoint-context="theme=dark,platform=ios">`.

## Grenzen

- Nur lokal (localhost). Kommentare von Stakeholdern auf einer gehosteten Vorschau sind noch nicht abgedeckt.
- Der Proxy entfernt `Content-Security-Policy` aus HTML-Antworten, damit das Overlay laden kann. Nur für die Entwicklung verwenden.
- Elemente werden über Selektor und Textanfang wiedergefunden. Nach einem großen Umbau kann ein Pin gestrichelt erscheinen („Element nicht gefunden"); der Kommentar behält Route und Position.

## Entwickeln

```bash
npm test                  # Schema, Store, Markdown, Proxy, statischer Server
scripts/screenshots.sh    # erzeugt docs/images aus der Demo neu (lokales Chrome)
```

pinpoint ist das Kommentarwerkzeug von [design-ops](https://github.com/tom-binder/design-ops), einem KI-gestützten Produktdesign-Prozess, und funktioniert auch eigenständig.

## Lizenz

MIT
