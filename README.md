# WhatsApp Chat Viewer

Open, search and analyze exported WhatsApp chats — **100% in your browser**. No server, no accounts, no tracking: the page even blocks every outgoing connection with a strict Content Security Policy.

**Live demo:** https://PowerSuppply.github.io/WhatsApp-Chat-Viewer/ (add `?demo` to load a sample chat)

## Features

**Reads any export**
- iPhone and Android formats, 12h/24h clocks (`10:30 PM`, `10:30 p. m.`, `22:30`), D/M/Y, M/D/Y and Y-M-D dates (order detected automatically)
- `.txt` exports and `.zip` exports **with media**: photos, videos, voice notes, stickers and documents are shown inline (read straight from the ZIP, nothing is unpacked to disk)
- Multi-line messages, system messages, deleted and edited messages, polls, locations
- Media placeholders in Spanish, English, Portuguese, French, German and Italian

**Looks and feels like the app**
- Bubbles grouped by sender, coloured names in groups, day separators, floating date while scrolling
- WhatsApp formatting: `*bold*`, `_italic_`, `~strike~`, ```` ```monospace``` ````, `> quotes`, clickable links, big emoji-only messages
- "Who are you?" picker (remembered across chats), light/dark/automatic theme, Spanish/English UI
- Responsive, keyboard accessible, respects reduced motion

**Fast with huge chats**
- Parsing, statistics and search run in a Web Worker
- Virtualized list: only the visible messages exist in the DOM, so 300,000+ messages scroll at 60 fps

**Tools**
- Accent-insensitive search with highlighting, next/previous and a results list (`Ctrl+F`)
- Filters by person, type (text, media, links, deleted, polls) and date range; jump to any date
- Gallery of media, links and documents with a lightbox
- Statistics: messages per person, who starts conversations, median reply time, monthly timeline, weekday × hour heatmap, longest streak, busiest day, top emojis and words
- Export to PDF (print), standalone HTML, TXT, CSV or JSON — the whole chat or just the filtered messages
- Anonymize names and phone numbers for screenshots and exports
- Save chats on your device (IndexedDB), optionally encrypted with a password (AES-GCM + PBKDF2)

## How to export a chat

- **Android:** open the chat → ⋮ → More → Export chat → *Include media*.
- **iPhone:** open the chat → tap the name → Export Chat → *Attach Media*.

Then drop the `.zip` (or `.txt`) on the page.

## Development

No build step and no dependencies. Any static file server works (ES modules and workers need `http://`, not `file://`):

```bash
npm start            # python3 -m http.server 8080 → http://localhost:8080
npm test             # parser, formatting, ZIP and statistics tests (node --test)
```

```
index.html           app shell
css/app.css          styles, themes, print layout
js/parser.js         export parser (pure, tested)
js/format.js         WhatsApp formatting, search matching, anonymization
js/zip.js            streaming ZIP reader (native DecompressionStream, ZIP64)
js/stats.js          statistics (pure, tested)
js/parser.worker.js  worker running parse + stats + search
js/virtual-list.js   variable-height virtualized list
js/render.js         message DOM builders (no innerHTML with chat content)
js/main.js           UI controller
js/stats-view.js, gallery.js, export.js, storage.js, i18n.js, demo.js
tests/               node:test suites and sample exports
```

Performance check with a synthetic chat: open `/?stress=300000`.

## Contributing

Issues and pull requests are welcome. If an export of yours is not parsed correctly, please open an issue with a few **anonymized** lines showing the format.
