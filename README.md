# ShotDocs: step-by-step docs built around screenshots

Write a document with live markdown formatting, drop screenshots in, and mark them up (boxes, arrows, labels, blur, crop) without leaving the page. Export to a PDF where no screenshot is split across pages and every annotation lands exactly where you drew it.

![The document editor](docs/screenshots/editor.png)

- **[ARCHITECTURE.md](ARCHITECTURE.md)**: the architecture and trade-offs note.
- **[docs/architecture.html](docs/architecture.html)**: the same system as diagrams (open it in a browser).

## Run it

Needs **Node 24 or newer**. Nothing else: no database server, no Docker.

```bash
npm start
```

This installs dependencies, builds the web app and starts the server at **http://localhost:5174**.

- The first install downloads a headless Chrome for PDF rendering (about 150 MB, kept in `~/.cache/puppeteer`).
- On first start the three sample documents from the assignment are imported, so there is something to look at straight away.
- All data lives in `./data`: an SQLite file, the original images, a cache of rendered images and the exported PDFs. Delete the folder to start fresh.

| Command | What it does |
| --- | --- |
| `npm start` | install, build, serve on :5174 |
| `npm run dev` | server with `--watch` + Vite dev server on :5173 (hot reload) |
| `npm run verify` | end-to-end PDF checks against the running server (see below) |
| `npm run typecheck` | TypeScript over all three packages |
| `npm run format` | Prettier over the server |

Settings are optional: copy `apps/server/.env.example` to `apps/server/.env` to change `PORT`, `HOST` (default `127.0.0.1`), `SHOTDOCS_DATA_DIR` or `EXPORT_CONCURRENCY` (default 3).

## The assignment, point by point

| Requirement | How | Where |
| --- | --- | --- |
| **Markdown editor** formats as you type | Tiptap with markdown input rules: `#`, `-`, `1.`, `[ ]`, `>`, `` ` ``, ```` ``` ````, `**`, `*`, links | `apps/web/src/editor/extensions.ts` |
| Headings, lists, links, quotes, inline code, code blocks, tables | All supported, plus checklists. A `/` menu inserts any block; selecting text or a table shows a toolbar | `editor/Menus.tsx`, `editor/SlashMenu.tsx` |
| Images by upload, drag and paste | All three; uploads are validated, EXIF-rotated and stored once per content hash | `editor/images.ts`, `server/services/image-storage.service.ts` |
| Stored as markdown | The database holds the markdown string only; the editor is a view of it | `server/models/document.model.ts` |
| A reload never loses work | Autosave after 700 ms; every unsaved change is also kept in the browser until the server has it; offline retries; conflicts between tabs are caught, never overwritten | `editor/useDocSync.ts`, `editor/drafts.ts` |
| **Screenshot editor** opens in place | A modal over the document: double-click an image or use *Edit image* | `apps/web/src/shots/` |
| Shapes, text, blur, crop, undo/redo | Rectangle, ellipse, arrow, text label, blur (3 strengths), crop with aspect presets and exact fields; undo/redo; keyboard shortcuts | `shots/useShotEditor.ts`, `shots/useEditHistory.ts` |
| Non-destructive | The original never changes. Each save is a new immutable revision of the edit list; the markdown points at one revision, so annotations stay editable and *Reset crop* always works | `server/models/image.model.ts` |
| **PDF export**: no split screenshots, no orphan headings | Figures sized in mm and never taller than a page under its heading; a heading is grouped with the block after it | `server/services/export/print-html.ts`, `print-css.ts`, `layout.ts` |
| Sharp images, selectable text | Full-resolution images placed at their print size; real text in an embedded font; tagged PDF with bookmarks | `export/pdf-renderer.ts` |
| Annotations in exact positions | One function draws annotations for the editor, the document and the PDF, in original-image pixels | `packages/shared/src/svg.ts` |
| Repeated exports identical | Content-hash cache; no network while printing; dates, file ID, XMP and structure IDs normalised | `export/queue.ts`, `export/pdf-normalize.ts` |
| Async, 10+ concurrent exports | Background queue (3 renders at a time in one shared Chrome), progress over Server-Sent Events, identical jobs share one render, a crashed Chrome is relaunched | `export/queue.ts`, `exports/ExportsPanel.tsx` |
| **Bonus**: version history | Text edits grouped into sessions; each image edit is its own version; restoring is itself a version, so it can be undone | `server/models/version.model.ts`, `history/HistoryView.tsx` |
| **Bonus**: Trupeer design language | Cream and olive palette, Geist type, rounded cards; one set of shared UI components | `apps/web/src/ui/`, `styles.css` |
| One command to start, architecture note | `npm start`; [ARCHITECTURE.md](ARCHITECTURE.md) | |

![The screenshot editor](docs/screenshots/screenshot-editor.png)

## Beyond the brief

- **Markdown import:** drop a `.md` file or a whole folder; image links are matched to the files by path, then by name. A missing image becomes a placeholder you can upload into later.
- **Undo across image edits:** ⌘Z in the document reverts a screenshot edit, because only the image's revision link changed.
- **Real redaction:** blur is baked into the pixels on the server, so it cannot be undone from the document or the PDF.
- **Tables in the PDF:** headers repeat on every page; every page has a footer with the title and page number.
- **Code blocks:** markdown code blocks are plain text, so bold and italic are disabled there; the code button turns a block back into normal text.
- **Accessibility:** semantic markup (lists, headings, named dialogs and toolbars, pressed states, labelled fields), keyboard access throughout, visible focus.
- **Verification script:** `npm run verify` checks the PDFs themselves (below).

## How it was checked

`npm run verify` (with the server running) exports each sample document and inspects the PDF with pdf.js:

- the same content rendered twice is byte-identical;
- every screenshot is drawn exactly once, whole and inside the page margins, at its full pixel resolution;
- every heading has content after it on the same page;
- the text is selectable;
- 12 exports started at the same moment all finish and match the single-export bytes.

Current result: all checks pass; 12 concurrent exports finish in about 2 seconds.

Tested by hand in the browser:

- every markdown shortcut, the slash menu, pasting an image;
- every annotation type, undo/redo, crop, reopening and resetting the crop;
- undoing an image edit from the document;
- stopping the server while typing, then checking the edits arrive when it comes back;
- a conflicting save from another tab;
- restoring an old version;
- importing with a missing image;
- killing the headless Chrome during 12 exports (all 12 still finish);
- contrast of every button in its normal and hover state, and layouts at 1280 and 900 px wide.

## Code map

Each file does one job and says so in its first lines.

```
packages/shared/src/          used by both the browser and the server
  types.ts                    documents, versions, images, annotations, export jobs
  style.ts                    colours, stroke widths, text box size, the visible window of an image
  svg.ts                      annotationSvgElements(): the ONE renderer for shapes, arrows and labels
  image-src.ts                /api/images/:id/r/:rev links
  sanitize.ts                 validation of edits sent by a client

apps/server/                  .env.example (copy to .env), .prettierrc
  src/
    index.ts                  starts the server, loads the samples on first run
    app.ts                    the Express app: /api, /internal, fonts, the web app
    constants.ts              paths, port, limits, version-history and export settings (.env overrides)
    routes/                   URL → controller, one file per resource (docs, images, imports, exports)
    controllers/              thin handlers: read the request, call a model or service, respond
    middlewares/              upload (multer), error-handler (errors → JSON), local-only
    models/                   SQLite access only: document, version (history grouping), image
    db/                       the connection, schema and transactions (node:sqlite)
    services/
      export/                 PDF pipeline: queue, print-html/print-css/layout, pdf-renderer, pdf-normalize
      image-storage.service   uploads: format check, EXIF rotation, originals by content hash
      image-render.service    sharp: bakes blur and crop into pixels, cached on disk
      import.service          a .md file + its images → a document; sample seeding
      events.service          Server-Sent Events to every open tab
    utils/                    errors (HttpError, NotFoundError, ConflictError), ids, markdown helpers

apps/web/src/
  App.tsx, Sidebar.tsx        the shell: document list, routing, toasts
  ui/                         shared components: Button, IconButton, Toggle/Chip/Swatch, Dialog, Banner, Tag…
  lib/                        api.ts (every server call), server-events.ts, icons.tsx, format.ts
  editor/                     the document: DocScreen, useDocSync (autosave, drafts, conflicts),
                              extensions.ts (Tiptap setup), images.ts, codeBlocks.ts, menus
  shots/                      the screenshot editor
    useShotEditor.ts          all its state and actions
    useEditHistory.ts         undo / redo
    drag.ts, geometry.ts      what a drag does; rectangle and handle maths
    annotations.ts            creating and changing annotations
    ShotCanvas.tsx …          the components that display it
  history/  exports/  import/ version history, the exports panel, markdown import

samples/                      the three sample documents, imported on first run
scripts/verify-pdf.ts         the end-to-end PDF checks
docs/                         architecture diagrams and screenshots
```

## Not done

Single user and local only (no accounts or real-time co-editing); export jobs are kept in memory (finished PDFs persist on disk); no unit-test suite beyond the end-to-end PDF checks. Details and next steps are in [ARCHITECTURE.md § 7](ARCHITECTURE.md#7-what-i-left-out-and-what-i-would-do-next).
