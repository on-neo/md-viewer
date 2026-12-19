# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install && npm run prepare:assets   # setup; populates the gitignored standalone/public/

npm test                                # all Vitest suites (jsdom)
npx vitest run test/markdownCore.test.ts        # one file
npx vitest run -t "escapes a closing script tag"  # one test by name

npm run typecheck                       # extension + webview
npm run standalone:typecheck            # web app
npm run web:typecheck                   # reusable package

npm run standalone:dev                  # web app at http://localhost:5173
npm run compile && npm run compile:webview      # extension bundles into out/
npx vsce package --allow-missing-repository   # build the .vsix
```

Press `F5` in VS Code for an Extension Development Host opened on `examples/`. There is no linter. The esbuild and Vite builds do not type check, so run the typecheck scripts separately; a change in `web/` can affect all three.

## Architecture

One framework-free renderer in `web/` serves three consumers: the VS Code webview (`src/webview/webviewMain.ts`), the Vite/React app (`standalone/`), and the reusable package (`web/index.ts`). `web/` must not depend on `vscode`. Host differences are passed in through `RenderMarkdownOptions`: `resolveResourceUri`, `drawioFiles`, `drawio.scriptUri`/`nonce`, and the Active link callbacks.

### Render pipeline

1. `renderMarkdown` (`web/markdownCore.ts`) returns sanitized HTML, outline, stats, front matter and `diagrams`. It does no DOM work apart from DOMPurify.
2. `renderMarkdownInto` (`web/viewerDom.ts`) builds the header and dispatches to the Preview or Outline view. Every update, including a view toggle, is a full re-render of the container; the current view persists in `container.dataset.view`.
3. `renderPreviewInto` (`web/viewerDomPreview.ts`) post-processes the sanitized HTML: wraps tables, resolves image paths, hydrates diagrams, wires source links.

Constraints that span files:

- **Diagram sources never go into the HTML.** The fence rule emits a `data-diagram="<index>"` placeholder and the source travels in the `diagrams` array, because DOMPurify strips attribute values containing `-->` (Mermaid arrows). `diagramKind` decides which fences count as diagrams.
- **Source lines are zero-based and must match the real file.** `data-source-line` drives Active link in both directions, so `splitFrontMatter` replaces front matter with blank lines instead of removing it.
- **Without a DOM, sanitization cannot run**, so `createRenderer` disables raw HTML instead (`canSanitize`).
- **Diagram renderers are lazy and fail in place.** Mermaid is a dynamic import; draw.io is a script tag that defines a global `GraphViewer`. Errors become a card showing the source. Keep Mermaid's `securityLevel: 'strict'`.
- **`.mxgraph` must stay `display: block`.** With `inline-block`, GraphViewer measures zero width and silently renders nothing. jsdom does no layout, so `test/styles.test.ts` guards the CSS text instead; check layout changes in a real browser.

- **Folded content must not be `display: none`**, for the same reason; `.md-fold-hidden` collapses the height instead. Anything that scrolls to an element must call `revealFolded` first.

- **Preview edits must be verified before saving.** `viewerDomEdit.ts` maps an edited element (`data-edit` indexes `MarkdownDocument.blocks`) back to source. HTML-to-Markdown conversion in `inlineMarkdown.ts` only proposes candidates; `verify` re-renders the whole document and accepts one only if it shows what the user typed and leaves every other block unchanged. Updates arriving mid-edit are deferred (`renderPending` in `webviewMain.ts`).

### Styles

The stylesheet is a string returned by `getStyles()` in `web/styles/styles.ts`: inlined by the webview template, injected by `ensureStyles.ts` elsewhere. Tests require every selector to be scoped under `.md-viewer`, except `.source-highlight` and `.md-zoom-overlay`. The extension host imports `styles.ts`, and `tsconfig.json` has no DOM lib, so DOM code belongs in `ensureStyles.ts`.

### VS Code extension

There are two bundles: `out/extension.js` (Node, CJS) and `out/webview/webview.bundle.js` (browser, IIFE). The preview command reuses the most recently active panel; following a link to another `.md` file opens an additional one. Look panels up with `MarkdownViewerPanel.forFile`, since several can be open.

The first paint uses `window.__*__` globals inlined by `src/webview/template.ts`; later updates arrive as `updateMarkdown` messages. New data for the webview therefore has to be added to both paths, plus the handling in `webviewMain.ts`. Inlined values must go through `toScriptJson`, which escapes `<`.

The webview cannot read files, so `MarkdownLoader` reads referenced `.drawio` files up front, keyed by the exact path written in the document. Reference matching lives in `src/drawioReferences.ts`, kept free of `vscode` imports so it can be unit tested.

The CSP deliberately has no `connect-src` and no `unsafe-eval`, and `test/template.test.ts` enforces this. Features must work without network requests from the panel.

### Assets

- `vendor/drawio/viewer-static.min.js` is third-party and committed; do not edit it. `prepare:assets` downloads it only if missing, and `compile:webview` copies it to `out/vendor/`.
- Every build lists the licenses of the npm packages it bundled, through `scripts/bundled-licenses.js`.
- Files adapted from JSON Schema Viewer (Apache-2.0) say so at the top; keep those notes, and `THIRD_PARTY_NOTICES.md`.
- `standalone/public/` is generated. Edit sample assets in `examples/assets/` and rerun `prepare:assets`. The web app's built-in samples are the `examples/*.md` files.
- `tsconfig.webview.json` lists most `web/` files individually, so add new top-level `web/` modules there.

The UI intentionally mirrors a sibling `json-viewer` project (layout, header, stylesheet, outline tree).
