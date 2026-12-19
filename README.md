# Markdown Visual Viewer

View Markdown **visually** — images, tables, Mermaid and draw.io diagrams — in the browser and
inside VS Code.

**[Watch the 37-second demo on YouTube](https://youtube.com/shorts/F2thJaN9rjs)**: the same file in
VS Code's built-in preview and in this viewer.

The UI follows the sibling `json-viewer` project: the same layout, header, stylesheet and two-view
structure, but the content is a rendered Markdown document instead of a JSON tree.

This project was inspired by, and is based in part on, the
[JSON Schema Viewer](https://marketplace.visualstudio.com/items?itemName=Miman.json-schema-viewer)
extension for VS Code by Miman. See [License](#license).

## Views

Both views share one renderer and a toggle in the header.

- **Preview** — the rendered document: headings, lists, task lists, tables, images, footnotes,
  highlighted code, and both diagram kinds. Clicking a heading node in the outline scrolls here.
- **Outline** — the heading hierarchy as a left-to-right node graph with curved connectors and
  ⊕/⊖ expanders, reusing the JSON viewer's tree layout. A column is a level of heading nesting.
  The root and its top-level headings start open; deeper levels expand on click.

Both views follow the OS light/dark preference and, in VS Code, the editor font. Mermaid's theme
follows the colour scheme too.

## What it renders

| Element | Notes |
| --- | --- |
| **Images** | Relative paths resolve against the document's folder. A lone image becomes a figure with its alt text as the caption; click to zoom. A broken path shows a placeholder naming it. |
| **Tables** | GFM tables with column alignment, a sticky header and their own horizontal scrollbar. |
| **Mermaid** | ` ```mermaid ` fences. Flowcharts, sequence, state, class, ER, gantt, pie — anything bundled with Mermaid 13. |
| **draw.io** | ` ```drawio ` fences holding `mxfile` XML, `.drawio.svg`/`.drawio.png` images, and `.drawio` files referenced as an image (extension only — see Limits). |
| **Code** | A language badge and a copy button, with a built-in highlighter for ~30 languages. |
| **Front matter** | A leading `---` block is shown raw in a collapsed panel, not parsed as YAML. |
| **Raw HTML** | Sanitized with DOMPurify. Benign markup survives, script and event handlers do not. |

A diagram that fails to parse shows the error and keeps its source, instead of blanking the page.

## Install

```bash
npm install
npm run prepare:assets
```

`prepare:assets` downloads draw.io's Apache-2.0 `viewer-static.min.js` into `vendor/drawio/` once
(5.2 MB), copies it where the web app serves it, and copies `examples/assets/` into the app's
public directory. **It needs network access the first time**; after that the vendored file is
reused, and diagrams render fully offline.

## Web app

```bash
npm run standalone:dev     # http://localhost:5173
npm run standalone:build   # outputs standalone-dist/
```

Four ways to load a document:

| Input | How |
| --- | --- |
| Paste | **Paste Markdown** → paste text → **Render Markdown** |
| File | **Open file…**, or drop a `.md` file anywhere on the page |
| URL | **Fetch URL** → enter a URL, or open `?url=https://example.com/README.md` |
| Samples | **Kitchen sink**, **Tables**, **Diagrams**, **Images** (from `examples/`) |

Dropping or opening **several files at once** works: the `.md` file becomes the document, and any
images and `.drawio` files alongside it are used to resolve its relative references.

Fetch failures are reported in the status line under the toolbar; URLs must be served with CORS
enabled. Relative images in a fetched document resolve against that document's URL.

## VS Code extension

### Install

Build the `.vsix` package and install it:

```bash
npm install
npm run package:vsix   # bumps the patch version -> markdown-visual-viewer-<version>.vsix
npm run install:vsix   # installs or updates the extension from that file
```

The script raises the patch version in `package.json` and `package-lock.json` (no git commit or tag),
then runs `prepare:assets`, `compile` and `compile:webview` first, so no separate build
step is needed. Reload VS Code afterwards.

No `code` command? Open the **Extensions** panel → `…` menu → **Install from VSIX…** and pick the
file. (The `code` CLI is added by **Shell Command: Install 'code' command in PATH** from the command
palette.)

To uninstall: `code --uninstall-extension local.markdown-visual-viewer`.

### Use

Open a `.md` file and run **Preview Markdown (Visual Viewer)** from the editor title bar, the
right-click menu, or `Shift+Alt+M`.

- The panel re-renders as you edit the file.
- Images referenced relatively are loaded through `webview.asWebviewUri`, so they appear without
  copying anything.
- `.drawio` files the document references are read from disk and rendered inline.
- **Active link** (checkbox in the header): clicking a block moves the editor cursor to its line;
  moving the cursor highlights the matching block.
- Double-click text to edit it in place: paragraphs, headings, list items, table cells and code
  blocks. `Enter` or clicking away saves to the file (`Cmd/Ctrl+Enter` in code blocks), `Esc`
  cancels, `Cmd/Ctrl+B` and `Cmd/Ctrl+I` format. Only the part you changed is rewritten.
- The arrow beside a heading, table or list folds it. Folds last until the tab is closed.
- Clicking a link opens it in another VS Code tab: web pages in the built-in browser, Markdown files
  in this viewer, other files in their usual editor. `#heading` links scroll the preview.

### Security

The webview starts from `default-src 'none'` and adds only what the features need:

```
img-src  <webview> https: data: blob:
font-src <webview> data:
style-src 'unsafe-inline' <webview>
script-src 'nonce-…' <webview>
```

There is **no `connect-src`**, so neither Mermaid nor the draw.io viewer can make a network request
from inside the panel, and **no `unsafe-eval`**. Markdown HTML is sanitized with DOMPurify before it
is ever inserted.

### Develop

```bash
npm run compile && npm run compile:webview
```

Press `F5` to launch an Extension Development Host on the `examples/` folder — no install needed, and
it reloads on rebuild. `npm run watch` and `npm run watch:webview` rebuild on change.

GitHub Actions (`.github/workflows/build.yml`) type checks, tests and builds the `.vsix` on every
push to `main` and every pull request; download it from the run's **Artifacts**. To publish a
release with the `.vsix` attached, push a tag matching the version in `package.json`, such as
`v0.1.5`.

## Reusable package

`web/` is a standalone renderer with no VS Code dependency:

```tsx
import { MarkdownViewer } from './web/react';

<MarkdownViewer markdown={text} title="README.md" initialView="preview" />;
```

`renderMarkdownInto(container, { markdown, title })` is the framework-free entry point, and
`renderMarkdown(text)` returns `{ html, outline, stats, frontMatter, diagrams }` with the HTML
already sanitized. `npm run web:build` emits ESM + CJS bundles and type declarations into
`web/dist/`; Mermaid stays an external dependency there so consumers decide whether to ship it.

## Layout

| Path | Contents |
| --- | --- |
| `web/markdownCore.ts` | markdown-it setup, fence interception, outline, stats, sanitization |
| `web/codeHighlight.ts` | Per-language tokenizer for fenced code |
| `web/textUtils.ts` | `escapeHtml`, `truncate`, `collapseWhitespace` |
| `web/viewerDom.ts` | Header, Preview/Outline toggle, view dispatch |
| `web/viewerDomPreview.ts` | Rendered document and its DOM post-processing |
| `web/viewerDomOutline.ts` | Heading graph with SVG connectors |
| `web/diagrams/` | Mermaid and draw.io renderers |
| `web/styles/` | Stylesheet (scoped under `.md-viewer`) and its injector |
| `web/react/` | React wrapper |
| `src/` | VS Code extension: command, panel, loader, webview entry |
| `standalone/` | Vite web app with the four input modes |
| `vendor/drawio/` | Vendored draw.io viewer (Apache-2.0) |
| `examples/` | Sample documents and their assets |
| `test/` | Vitest suites (`npm test`) |

## Commands

| Command | Purpose |
| --- | --- |
| `npm test` | Unit tests (jsdom) |
| `npm run prepare:assets` | Vendor the draw.io viewer and sync example assets |
| `npm run typecheck` | Type check extension + webview |
| `npm run standalone:typecheck` / `web:typecheck` | Type check app / package |
| `npm run compile`, `compile:webview` | Build the extension bundles |
| `npm run watch`, `watch:webview` | Rebuild on change |
| `npm run package:vsix` | Bump the patch version and build the installable `.vsix` |
| `npm run install:vsix` | Install the `.vsix` matching the version in `package.json` into VS Code |

## Limits

- **Bundle size.** Mermaid is large: the webview bundle is about 2.7 MB and the vendored draw.io
  viewer another 5.2 MB, so the `.vsix` is far bigger than the JSON viewer's 24 KB. That is the
  price of rendering both diagram kinds with no network access. The web app loads Mermaid lazily,
  as a separate chunk, so documents without a diagram never download it.
- **`.drawio` files in the web app.** A browser page cannot read a file sitting next to a fetched
  document, so an image reference to a `.drawio` file shows a placeholder there unless you drop
  the `.drawio` file onto the
  page along with the document. The VS Code extension reads it from disk.
- **Front matter is not parsed.** It is displayed raw; there is no YAML dependency.
- **`data:image/svg+xml`** images are rejected by markdown-it on purpose, since an SVG can carry
  script. PNG, GIF, JPEG and WebP data URIs render.
- **The highlighter is approximate.** It is a few hundred lines of regex tokens, not a grammar
  engine; unknown languages fall back to plain monospace text.

## License

Copyright 2026 Changgyu Oh. Apache License 2.0; see `LICENSE`. Parts are adapted from
[JSON Schema Viewer](https://github.com/miman/json-schema-viewer), and the draw.io viewer is
bundled; both are also Apache 2.0. See `THIRD_PARTY_NOTICES.md`.
