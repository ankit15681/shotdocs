# Architecture and trade-offs

One Node process serves the API, the built web app and the PDF renderer. Data is one SQLite file plus a folder of image files. The design centres on three decisions, each explained below:

1. **Markdown is the stored document.** The rich editor is a view of it.
2. **A screenshot edit is data, not pixels.** Edits are saved as immutable image versions, and the markdown points at one version.
3. **There is one annotation renderer.** The editor, the document view and the PDF all draw from the same function, so positions cannot drift.

```
Browser (React + Tiptap)                          Server (Express, one process)
┌─────────────────────────────┐   REST + SSE     ┌──────────────────────────────────────────────┐
│ DocScreen  ── autosave ─────┼─────────────────▶│ routes ─▶ controllers ─▶ models              │
│  Tiptap ⇄ markdown          │                  │   (node:sqlite: documents, versions, images) │
│  Shot node ─▶ ShotPreview   │◀── /base?w= ─────┤          controllers ─▶ services:            │
│ ShotEditor (SVG)            │── POST revision ▶│   image-render (sharp) ─▶ data/cache         │
│ HistoryView · ExportsPanel  │◀── SSE events ───┤   export/queue ─▶ one headless Chrome        │
└─────────────────────────────┘                  │     print HTML ─▶ page.pdf ─▶ pdf-lib        │
                                                 └──────────────────────────────────────────────┘
packages/shared: types, geometry, annotation SVG (imported by both sides)
```

The server follows a routes → controllers → models / services layout: `routes/` maps URLs, `controllers/` are thin request handlers, `models/` is the only code that touches the database, and `services/` holds the heavier work (PDF export, image rendering and storage, import, live events). The README has a full code map.

## 1. Markdown as the source of truth

The database stores the markdown text, and only that. Tiptap (ProseMirror) parses it on load and serializes it on every save.

**Why:** the brief says the document is stored as markdown. Storing editor JSON would make markdown an export format, and the two would drift. With this choice, import, history, diffing and PDF all work from the same string.

**Costs:**
- **Round-tripping is not byte-exact.** Tiptap normalizes some things: `_x_` becomes `*x*`, table cell padding changes, and blank lines collapse. I checked that every sample document reaches a fixed point after one load and save (load → save → load → save gives identical text) and loses no content.
- **The stock serializer escaped too much.** `&` became `&amp;` and `<` became `&lt;` everywhere, which made the stored markdown unreadable. `ReadableMarkdownText` patches the encoder to escape only what would otherwise parse as HTML or a quote.
- **Raw HTML in markdown is shown as text, never rendered.** Doing this in both the editor and the PDF removes a whole class of injection issues.

## 2. Screenshots: immutable versions, edits as data

```
images              id, original file (content-addressed: data/images/<sha256>.png), width, height
image_revisions     image_id, rev, edits JSON  ← { annotations[], crop?, … } in ORIGINAL pixel coordinates
markdown            ![alt](/api/images/img_abc/r/3)
```

- **The original is never modified.** Saving in the screenshot editor writes a new revision row containing only the edit list.
- **Annotations are stored in original-image pixel coordinates.** Crop is a view window over the image, not a cut. So reopening the editor shows every shape still editable, and *Reset crop* always brings back the full image.
- **The markdown pins a revision** (`/r/3`). Because of this, three things come for free:
  - ⌘Z in the document reverts an image edit, because it is just an attribute change on the image node;
  - version history restores text and images together, consistently;
  - an exported PDF is fully determined by the markdown string.
- **Alternative considered:** a mutable "current edits" per image. Simpler, but document undo and history would no longer cover image edits, and two documents using the same image would affect each other.
- **Blur is baked into real pixels on the server** with sharp. The blur is applied to a padded window and then cropped, so edges look the same as the browser's SVG `feGaussianBlur` in the editor. The document view and the PDF only ever receive the blurred pixels, so a redaction cannot be undone by inspecting the page or the PDF. Shapes and labels stay as vectors (an SVG overlay), so they print sharp and label text stays selectable.
- **Baked images are cached on disk**, keyed by id, revision and width. The document view uses `srcset` with snapped widths (1000/1600/2400/full), so a 4K screenshot is not sent to a 700px column.

## 3. One renderer for annotations

`annotationSvgElements()` in `packages/shared` turns an edit list into SVG elements (rect, ellipse, arrow with a computed head, text box with a measured width). It is used:

- in the **screenshot editor**, as the live layer (with hit-testing and handles drawn on top);
- in the **document view**, as an overlay on the baked image;
- in the **PDF**, inlined in the print HTML over the full-resolution baked image, inside a frame of exact millimetre size.

Every surface uses the same function and the same coordinate system (original pixels, `viewBox` = the crop rectangle), so "annotations in exact positions" holds by construction and needs no tuning per surface. The one place that needed care was text width: the editor measures label width with a canvas and stores it on the annotation, so the PDF does not depend on the server's font metrics.

## 4. PDF export

Pipeline: markdown → print HTML (`marked` with custom renderers) → headless Chrome `page.pdf()` → normalization with `pdf-lib`.

**Pagination is done by CSS rules**, not by measuring layout and splitting by hand:

| Requirement | How |
| --- | --- |
| No split screenshots | `figure { break-inside: avoid }`. Figures are sized in mm and limited to 170 × 217 mm, so any figure fits on a page *with* the heading above it. A very tall capture (1920 × 3740) is scaled to fit a page rather than sliced. |
| No orphan headings | A heading and the block that follows it (paragraph, quote or figure) are wrapped in one `break-inside: avoid` group. Tables, lists and code can be longer than a page, so they use `break-after: avoid` on the heading and can still break between rows. |
| Sharp images | The full-resolution baked image is placed at its mm size, so the PDF keeps every source pixel. Nothing is resampled down. |
| Selectable text | It is real text. Geist is served locally and embedded, and the PDF is tagged (structure tree and outline). |
| Tables | `thead` repeats on each page; rows are never split; long cell content wraps by word. |

**Deterministic output.** Repeated exports must be identical, and Chrome does not do this by default.
- The PDF's dates, producer, `/ID` and XMP metadata are rewritten to fixed values.
- The renderer loads nothing from the network: a CSP on the print page allows only same-origin images and fonts. An image link that isn't stored in the app prints as a labelled placeholder rather than being fetched.
- **Concurrency bug found and fixed.** Under concurrent load the bytes still differed. Chrome names tagged-PDF structure elements after a process-wide DOM node counter (`/ID (node00000096)`), so the IDs depend on what else was rendering at the same time. `services/export/pdf-normalize.ts` now renumbers them in document order, rebuilds the ID tree, and rewrites the table-cell `/Headers` references that point at them. After the fix, 12 simultaneous exports match the single-export bytes.

**Concurrency and the async model.**
- `POST /exports` returns immediately with a job id. Progress and completion arrive over Server-Sent Events.
- One shared Chrome instance with a page pool of `EXPORT_CONCURRENCY` (3): this bounds memory, and throughput comes from the 3 parallel pages, not from extra browsers.
- **Deduplication:** a job is keyed by sha256(renderer version + title + markdown). Identical requests share one render, and a finished PDF is a cache hit.
- **Crash recovery:** if Chrome dies in the middle of a render, the job relaunches the browser once and retries. Parallel retries share a single relaunch. This was tested by killing Chrome during 12 exports: all 12 finished.
- **Measured:** 12 concurrent exports of the sample documents finish in about 2 s on an M-series laptop.

**Alternatives considered:** a PDF library that draws the page directly (pdfkit or pdf-lib alone). That gives total control, but it means writing a layout engine for text, tables and code. Chrome is heavy (about 150 MB and a process), but its pagination and font handling are hard to match, and the print page reuses the same HTML and CSS skills as the app.

## 5. Storage: SQLite plus files

SQLite comes from `node:sqlite`, built into Node 24, in WAL mode. Image files are content-addressed, so the same screenshot uploaded twice is stored once.

**Why not MongoDB or Postgres:** the data is small, relational (document → versions, image → revisions) and single-writer. SQLite gives transactions and zero setup, which keeps "starts with one command" honest.

**What changes for multi-user:** database access is confined to `models/` (with `db/` for the connection), so moving to Postgres plus object storage touches only that layer.

## 6. Saving, conflicts, history

- **Autosave** runs 700 ms after the last change, sending `baseRev`. If the server's revision has moved on, it returns 409 with the current document, and nothing is overwritten.
- **Local backup:** every unsaved change is also kept in `localStorage`. While the server is unreachable the status shows *Offline — saved on this device* and keeps retrying. A reload restores the draft.
- **Other tabs:** server events tell a tab that the document changed elsewhere.
  - If the tab has no unsaved edits, it reloads quietly.
  - If it does, a banner offers *Keep mine* or *Load the other version*. (A race here was found in testing and fixed: typing that happened while the other version was loading could be lost.)
- **Versions:**
  - Text saves join the latest version if they come within 90 s of it and the version spans less than 10 minutes. This gives "sessions" instead of one version per keystroke.
  - Image edits always create a version of their own.
  - Restoring writes a new version (text plus pinned image revisions), so it is reversible.

## 7. What I left out, and what I would do next

- **Accounts, sharing and real-time co-editing.** The app is single-user and listens on `127.0.0.1`. Co-editing would mean Yjs/CRDT on the Tiptap side; the image model already suits it, because image revisions are immutable.
- **Export jobs live in memory.** Finished PDFs persist on disk and are content-addressed, so a restart loses only the job list, not the files. A production version would put jobs in a table or a real queue, and run Chrome in a separate worker pool.
- **No garbage collection of images.** Old revisions are kept on purpose, because history needs them. Images no longer referenced by any version could be swept.
- **Tests.** There is an end-to-end PDF check (`npm run verify`) and the flows listed in the README were tested by hand. There is no unit-test suite or browser automation in CI. The next tests I'd add are markdown round-trip tests per block type, and Playwright tests for the screenshot editor.
- **Screenshot editor extras:** rotate, a freehand pen, numbered step markers, and keyboard access to crop handles. Mobile layout was not a target.
- **Markdown normalization** (see section 1) is acceptable for this app, but a writer who cares about exact source formatting would notice it.
