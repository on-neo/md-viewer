// Adapted from JSON Schema Viewer (https://github.com/miman/json-schema-viewer), Apache-2.0.
// Modified to display Markdown; see THIRD_PARTY_NOTICES.md.
/**
 * Stylesheet for the Markdown viewer, returned as a string so it can be
 * injected into a VS Code webview (CSP-safe inline <style>) or a normal page.
 *
 * Every rule is scoped under `.md-viewer` so the component can be dropped into
 * a host application without leaking styles. The header, view switch and tree
 * blocks follow the sibling `json-viewer` project so the two look alike.
 */
export function getStyles(): string {
  return `
        .md-viewer {
            --bg-color: #1e1e1e;
            --text-color: #d4d4d4;
            --border-color: #3c3c3c;
            --header-bg: #252526;
            --code-bg: #1a1a1a;
            --quote-bg: #26262a;
            --accent: #4ec9b0;
            --link-color: #569cd6;
            --muted-color: #808080;
            --hover-bg: #2a2d2e;
            --table-stripe: #242428;
            --tok-comment: #6a9955;
            --tok-string: #ce9178;
            --tok-number: #b5cea8;
            --tok-keyword: #c586c0;
            --tok-literal: #569cd6;
            --tok-type: #4ec9b0;
            --tok-function: #dcdcaa;
            --tok-variable: #9cdcfe;
            --tok-property: #9cdcfe;
            --tok-tag: #569cd6;
            --tok-attr: #9cdcfe;
            --tok-meta: #808080;
            --tok-addition: #4ec9b0;
            --tok-deletion: #f48771;
        }

        @media (prefers-color-scheme: light) {
            .md-viewer {
                --bg-color: #ffffff;
                --text-color: #24292f;
                --border-color: #d8dee4;
                --header-bg: #f5f5f5;
                --code-bg: #f6f8fa;
                --quote-bg: #f6f8fa;
                --accent: #267f99;
                --link-color: #0969da;
                --muted-color: #656d76;
                --hover-bg: #f0f0f0;
                --table-stripe: #f6f8fa;
                --tok-comment: #008000;
                --tok-string: #a31515;
                --tok-number: #098658;
                --tok-keyword: #af00db;
                --tok-literal: #0000ff;
                --tok-type: #267f99;
                --tok-function: #795e26;
                --tok-variable: #001080;
                --tok-property: #001080;
                --tok-tag: #22863a;
                --tok-attr: #6f42c1;
                --tok-meta: #656d76;
                --tok-addition: #116329;
                --tok-deletion: #b31d28;
            }
        }

        .md-viewer {
            width: 100%;
            margin: 0 auto;
            font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif);
            font-size: 14px;
            line-height: 1.6;
            color: var(--text-color);
            background-color: var(--bg-color);
            padding: 16px;
            box-sizing: border-box;
            text-align: left;
        }

        .md-viewer * {
            box-sizing: border-box;
        }

        .md-viewer .loading,
        .md-viewer .md-empty {
            color: var(--muted-color);
            font-style: italic;
            padding: 8px;
        }

        /* ---------- Header ---------- */

        .md-viewer .md-header {
            background: var(--header-bg);
            padding: 16px;
            border-radius: 8px;
            margin-bottom: 16px;
            border: 1px solid var(--border-color);
        }

        .md-viewer .md-header-top {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 16px;
        }

        .md-viewer .md-title {
            font-size: 24px;
            font-weight: 600;
            color: var(--accent);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .md-viewer .view-selector {
            display: flex;
            flex-direction: column;
            align-items: flex-end;
            gap: 8px;
            font-size: 12px;
            color: var(--muted-color);
        }

        .md-viewer .view-switch {
            display: inline-flex;
            align-items: center;
            gap: 8px;
        }

        .md-viewer .view-switch-label {
            font-size: 12px;
            color: var(--muted-color);
            user-select: none;
        }

        .md-viewer .view-switch-checkbox {
            appearance: none;
            width: 33px;
            height: 18px;
            border-radius: 18px;
            background: var(--border-color);
            position: relative;
            cursor: pointer;
            outline: none;
            display: inline-block;
            vertical-align: middle;
            transition: background 0.15s ease;
            flex-shrink: 0;
        }

        .md-viewer .view-switch-checkbox::after {
            content: '';
            position: absolute;
            top: 3px;
            left: 3px;
            width: 12px;
            height: 12px;
            border-radius: 50%;
            background: var(--bg-color);
            box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
            transition: transform 0.15s ease;
        }

        .md-viewer .view-switch-checkbox:checked::after {
            transform: translateX(15px);
        }

        .md-viewer .view-switch-left { margin-right: 6px; }
        .md-viewer .view-switch-right { margin-left: 6px; }

        .md-viewer .md-meta {
            display: flex;
            flex-wrap: wrap;
            gap: 16px;
            margin-top: 12px;
            font-size: 12px;
        }

        .md-viewer .md-meta-item {
            display: flex;
            align-items: center;
            gap: 4px;
        }

        .md-viewer .md-meta-label { color: var(--muted-color); }
        .md-viewer .md-meta-value { color: var(--tok-string); }

        .md-viewer .active-link-bottom-row {
            margin-top: 8px;
        }

        .md-viewer .active-link-label {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            font-size: 12px;
            color: var(--muted-color);
            cursor: pointer;
            user-select: none;
            white-space: nowrap;
        }

        .md-viewer .active-link-checkbox {
            appearance: none;
            width: 16px;
            height: 16px;
            border: 1px solid var(--border-color);
            border-radius: 3px;
            cursor: pointer;
            position: relative;
            background: var(--bg-color);
        }

        .md-viewer .active-link-checkbox:checked {
            background: var(--link-color);
            border-color: var(--link-color);
        }

        .md-viewer .active-link-checkbox:checked::after {
            content: '✓';
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            color: var(--bg-color);
            font-size: 12px;
            font-weight: bold;
        }

        .md-viewer .tree-node-toggle:focus-visible,
        .md-viewer .view-switch-checkbox:focus-visible,
        .md-viewer .active-link-checkbox:focus-visible,
        .md-viewer .md-code-copy:focus-visible,
        .md-viewer .md-fold-toggle:focus-visible,
        .md-viewer .md-table-wrap:focus-visible {
            outline: 2px solid var(--accent);
            outline-offset: 2px;
        }

        .source-highlight {
            background-color: rgba(255, 255, 0, 0.2) !important;
            outline: 2px solid rgba(255, 255, 0, 0.4);
            outline-offset: -2px;
        }

        .md-viewer .md-linkable { cursor: pointer; }
        .md-viewer .md-linkable:hover { background-color: var(--hover-bg); }

        /* ---------- Preview: typography ---------- */

        /*
         * Cap the whole viewer, not just the body, so the header and the
         * document stay on the same measure. Matches json-viewer's
         * \`.json-viewer.normal-view\` rule.
         */
        .md-viewer.preview-view {
            max-width: 1100px;
        }

        .md-viewer .md-body > *:first-child { margin-top: 0; }
        .md-viewer .md-body > *:last-child { margin-bottom: 0; }

        .md-viewer .md-body h1,
        .md-viewer .md-body h2,
        .md-viewer .md-body h3,
        .md-viewer .md-body h4,
        .md-viewer .md-body h5,
        .md-viewer .md-body h6 {
            margin: 24px 0 16px;
            font-weight: 600;
            line-height: 1.25;
            scroll-margin-top: 16px;
        }

        .md-viewer .md-body h1 {
            font-size: 2em;
            padding-bottom: 0.3em;
            border-bottom: 1px solid var(--border-color);
        }

        .md-viewer .md-body h2 {
            font-size: 1.5em;
            padding-bottom: 0.3em;
            border-bottom: 1px solid var(--border-color);
        }

        .md-viewer .md-body h3 { font-size: 1.25em; }
        .md-viewer .md-body h4 { font-size: 1em; }
        .md-viewer .md-body h5 { font-size: 0.875em; }
        .md-viewer .md-body h6 { font-size: 0.85em; color: var(--muted-color); }

        .md-viewer .md-heading-anchor {
            margin-left: 8px;
            color: var(--muted-color);
            text-decoration: none;
            opacity: 0;
            font-weight: 400;
            transition: opacity 0.15s ease;
        }

        .md-viewer .md-body h1:hover .md-heading-anchor,
        .md-viewer .md-body h2:hover .md-heading-anchor,
        .md-viewer .md-body h3:hover .md-heading-anchor,
        .md-viewer .md-body h4:hover .md-heading-anchor,
        .md-viewer .md-body h5:hover .md-heading-anchor,
        .md-viewer .md-body h6:hover .md-heading-anchor,
        .md-viewer .md-heading-anchor:focus { opacity: 1; }

        .md-viewer .md-body p { margin: 0 0 16px; }

        .md-viewer .md-body a {
            color: var(--link-color);
            text-decoration: none;
        }

        .md-viewer .md-body a:hover { text-decoration: underline; }

        .md-viewer .md-body ul,
        .md-viewer .md-body ol {
            margin: 0 0 16px;
            padding-left: 2em;
        }

        .md-viewer .md-body li { margin: 4px 0; }
        .md-viewer .md-body li > p { margin-bottom: 8px; }

        .md-viewer .md-body blockquote {
            margin: 0 0 16px;
            padding: 8px 16px;
            color: var(--muted-color);
            border-left: 4px solid var(--border-color);
            background: var(--quote-bg);
            border-radius: 0 4px 4px 0;
        }

        .md-viewer .md-body blockquote > *:last-child { margin-bottom: 0; }

        .md-viewer .md-body hr {
            height: 1px;
            margin: 24px 0;
            border: 0;
            background: var(--border-color);
        }

        .md-viewer .md-body kbd {
            padding: 2px 6px;
            font-size: 11px;
            font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
            border: 1px solid var(--border-color);
            border-bottom-width: 2px;
            border-radius: 4px;
            background: var(--header-bg);
        }

        .md-viewer .md-body code {
            padding: 0.2em 0.4em;
            margin: 0;
            font-size: 85%;
            font-family: var(--vscode-editor-font-family, 'Consolas', 'Monaco', 'Courier New', monospace);
            background: var(--code-bg);
            border: 1px solid var(--border-color);
            border-radius: 4px;
        }

        .md-viewer .md-body mark {
            background: rgba(255, 221, 87, 0.35);
            color: inherit;
        }

        /* Task lists */
        .md-viewer .md-body .contains-task-list { list-style: none; padding-left: 1.2em; }
        .md-viewer .md-body .task-list-item { display: flex; align-items: flex-start; gap: 8px; }
        .md-viewer .md-body .task-list-item-checkbox { margin-top: 5px; flex-shrink: 0; }
        .md-viewer .md-body .task-list-item > .md-item-text { position: relative; padding-left: 21px; }
        .md-viewer .md-body .md-item-text > .task-list-item-checkbox {
            position: absolute;
            left: 0;
            top: 0;
            margin-left: 0;
        }

        /* Footnotes */
        .md-viewer .md-body .footnotes {
            font-size: 0.9em;
            color: var(--muted-color);
            border-top: 1px solid var(--border-color);
            padding-top: 8px;
        }
        .md-viewer .md-body .footnotes-sep { display: none; }
        .md-viewer .md-body .footnote-backref { text-decoration: none; }

        /* Front matter */
        .md-viewer .md-front-matter {
            margin-bottom: 16px;
            border: 1px solid var(--border-color);
            border-radius: 6px;
            background: var(--header-bg);
        }

        .md-viewer .md-front-matter > summary {
            padding: 8px 12px;
            cursor: pointer;
            user-select: none;
            font-size: 12px;
            color: var(--muted-color);
        }

        .md-viewer .md-front-matter .md-code {
            margin: 0;
            border: 0;
            border-top: 1px solid var(--border-color);
            border-radius: 0 0 6px 6px;
        }

        /* ---------- Folding ---------- */

        .md-viewer .md-fold-heading,
        .md-viewer .md-fold { position: relative; }

        .md-viewer .md-fold { margin: 0 0 16px; }

        .md-viewer .md-body .md-fold > ul,
        .md-viewer .md-body .md-fold > ol,
        .md-viewer .md-body .md-fold > .md-table-wrap { margin-bottom: 0; }

        /* The arrow sits in the viewer's left padding, clear of the text. */
        .md-viewer .md-fold-toggle {
            position: absolute;
            left: -16px;
            top: 0;
            padding: 0;
            border: 0;
            background: none;
            color: var(--muted-color);
            font: inherit;
            font-weight: 400;
            cursor: pointer;
        }

        .md-viewer .md-fold-toggle::before {
            content: '';
            display: inline-block;
            width: 6px;
            height: 6px;
            margin: 0 6px 0 2px;
            border: solid currentColor;
            border-width: 0 2px 2px 0;
            vertical-align: middle;
            transform: translateY(-2px) rotate(45deg);
        }

        .md-viewer .md-fold-toggle[aria-expanded="false"]::before { transform: translateY(-1px) rotate(-45deg); }
        .md-viewer .md-fold-toggle:hover { color: var(--text-color); }
        .md-viewer .md-fold-label { display: none; }

        .md-viewer .md-fold > .md-fold-toggle[aria-expanded="false"] {
            position: static;
            margin-left: -16px;
        }

        .md-viewer .md-fold-toggle[aria-expanded="false"] > .md-fold-label {
            display: inline;
            font-size: 12px;
            font-style: italic;
        }

        /*
         * Do NOT use \`display: none\`: GraphViewer would measure zero width and
         * render nothing, leaving a blank diagram once unfolded.
         */
        .md-viewer .md-fold-hidden {
            display: block !important;
            visibility: hidden !important;
            height: 0 !important;
            min-height: 0 !important;
            margin-top: 0 !important;
            margin-bottom: 0 !important;
            padding-top: 0 !important;
            padding-bottom: 0 !important;
            border-top: 0 !important;
            border-bottom: 0 !important;
            overflow: hidden !important;
        }

        /* ---------- Editing ---------- */

        .md-viewer .md-body .md-editing {
            outline: 2px solid var(--link-color);
            outline-offset: 3px;
            border-radius: 2px;
            cursor: text;
            min-width: 1em;
        }

        .md-viewer .md-body .md-editing.has-edit-error { outline-color: var(--tok-deletion); }
        .md-viewer .md-body span.md-editing { display: inline-block; }
        .md-viewer .md-code code.md-editing { display: block; min-height: 1.5em; }

        /* ---------- Tables ---------- */

        .md-viewer .md-table-wrap {
            margin: 0 0 16px;
            max-width: 100%;
            overflow-x: auto;
            border: 1px solid var(--border-color);
            border-radius: 6px;
        }

        .md-viewer .md-body table {
            border-collapse: collapse;
            width: 100%;
            font-size: 13px;
        }

        .md-viewer .md-body th,
        .md-viewer .md-body td {
            padding: 8px 12px;
            border-bottom: 1px solid var(--border-color);
            border-right: 1px solid var(--border-color);
            text-align: left;
            vertical-align: top;
        }

        .md-viewer .md-body th:last-child,
        .md-viewer .md-body td:last-child { border-right: 0; }

        .md-viewer .md-body tbody tr:last-child td { border-bottom: 0; }

        .md-viewer .md-body thead th {
            position: sticky;
            top: 0;
            z-index: 1;
            background: var(--header-bg);
            font-weight: 600;
            white-space: nowrap;
        }

        .md-viewer .md-body tbody tr:nth-child(even) { background: var(--table-stripe); }
        .md-viewer .md-body tbody tr:hover { background: var(--hover-bg); }
        .md-viewer .md-body table code { background: transparent; border: 0; padding: 0; }

        /* ---------- Images ---------- */

        .md-viewer .md-figure {
            margin: 0 0 16px;
            text-align: center;
        }

        .md-viewer .md-body img {
            max-width: 100%;
            height: auto;
            border-radius: 6px;
            background: var(--code-bg);
        }

        .md-viewer .md-body .md-zoomable { cursor: zoom-in; }

        .md-viewer .md-figure figcaption {
            margin-top: 6px;
            font-size: 12px;
            color: var(--muted-color);
            font-style: italic;
        }

        .md-viewer .md-image-missing {
            display: inline-flex;
            flex-direction: column;
            gap: 4px;
            padding: 12px 16px;
            border: 1px dashed var(--border-color);
            border-radius: 6px;
            color: var(--muted-color);
            font-size: 12px;
            background: var(--code-bg);
        }

        .md-viewer .md-image-missing code {
            background: transparent;
            border: 0;
            padding: 0;
            word-break: break-all;
        }

        .md-zoom-overlay {
            position: fixed;
            inset: 0;
            z-index: 2147483647;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 32px;
            background: rgba(0, 0, 0, 0.82);
            cursor: zoom-out;
        }

        .md-zoom-overlay img {
            max-width: 100%;
            max-height: 100%;
            border-radius: 6px;
            box-shadow: 0 8px 40px rgba(0, 0, 0, 0.5);
        }

        /* ---------- Code blocks ---------- */

        .md-viewer .md-code-block {
            margin: 0 0 16px;
            border: 1px solid var(--border-color);
            border-radius: 6px;
            overflow: hidden;
            background: var(--code-bg);
        }

        .md-viewer .md-code-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            padding: 4px 8px 4px 12px;
            background: var(--header-bg);
            border-bottom: 1px solid var(--border-color);
            font-size: 11px;
        }

        .md-viewer .md-code-lang {
            color: var(--muted-color);
            text-transform: none;
            letter-spacing: 0.02em;
        }

        .md-viewer .md-code-copy {
            font: inherit;
            font-size: 11px;
            padding: 2px 8px;
            border: 1px solid var(--border-color);
            border-radius: 4px;
            background: var(--bg-color);
            color: var(--muted-color);
            cursor: pointer;
        }

        .md-viewer .md-code-copy:hover {
            background: var(--hover-bg);
            color: var(--text-color);
        }

        .md-viewer .md-code {
            margin: 0;
            padding: 12px;
            overflow-x: auto;
            font-family: var(--vscode-editor-font-family, 'Consolas', 'Monaco', 'Courier New', monospace);
            font-size: 12.5px;
            line-height: 1.5;
            tab-size: 2;
        }

        .md-viewer .md-code code {
            padding: 0;
            margin: 0;
            font-size: inherit;
            background: transparent;
            border: 0;
            border-radius: 0;
            white-space: pre;
        }

        .md-viewer .tok-comment  { color: var(--tok-comment); font-style: italic; }
        .md-viewer .tok-string   { color: var(--tok-string); }
        .md-viewer .tok-number   { color: var(--tok-number); }
        .md-viewer .tok-keyword  { color: var(--tok-keyword); }
        .md-viewer .tok-literal  { color: var(--tok-literal); }
        .md-viewer .tok-type     { color: var(--tok-type); }
        .md-viewer .tok-function { color: var(--tok-function); }
        .md-viewer .tok-variable { color: var(--tok-variable); }
        .md-viewer .tok-property { color: var(--tok-property); }
        .md-viewer .tok-tag      { color: var(--tok-tag); }
        .md-viewer .tok-attr     { color: var(--tok-attr); }
        .md-viewer .tok-meta     { color: var(--tok-meta); }
        .md-viewer .tok-addition { color: var(--tok-addition); }
        .md-viewer .tok-deletion { color: var(--tok-deletion); }

        /* ---------- Diagrams ---------- */

        .md-viewer .md-diagram {
            margin: 0 0 16px;
            padding: 16px;
            border: 1px solid var(--border-color);
            border-radius: 6px;
            background: var(--code-bg);
            overflow-x: auto;
            text-align: center;
            min-height: 60px;
        }

        .md-viewer .md-diagram svg {
            max-width: 100%;
            height: auto;
        }

        .md-viewer .md-diagram.is-rendered {
            background: var(--bg-color);
        }

        .md-viewer .md-diagram-status {
            color: var(--muted-color);
            font-size: 12px;
            font-style: italic;
            padding: 8px;
        }

        .md-viewer .md-diagram.has-error,
        .md-viewer .md-diagram.is-placeholder {
            text-align: left;
            border-style: dashed;
        }

        .md-viewer .md-diagram-error {
            font-size: 12px;
            color: var(--tok-deletion);
        }

        .md-viewer .md-diagram-error p {
            margin: 4px 0 0;
            color: var(--muted-color);
        }

        .md-viewer .md-diagram-source {
            margin-top: 8px;
            font-size: 12px;
        }

        .md-viewer .md-diagram-source > summary {
            cursor: pointer;
            color: var(--muted-color);
            user-select: none;
        }

        .md-viewer .md-diagram .md-code {
            margin-top: 8px;
            text-align: left;
            border: 1px solid var(--border-color);
            border-radius: 4px;
        }

        /*
         * The draw.io viewer injects its own toolbar and centres the graph
         * itself, so this container only has to stay inside the frame.
         *
         * Do NOT give it \`display: inline-block\`: that collapses the box to
         * zero width before GraphViewer measures it, and GraphViewer then
         * silently renders nothing at all. See test/styles.test.ts.
         */
        .md-viewer .md-diagram .mxgraph {
            display: block;
            max-width: 100%;
        }

        /* ---------- Outline view (shared with json-viewer's tree) ---------- */

        .md-viewer .tree-view-wrapper {
            width: 100%;
            overflow-x: auto;
            overflow-y: hidden;
            padding: 20px 0;
            display: block;
        }

        .md-viewer .tree-view-container {
            position: relative;
            display: inline-flex;
            min-width: 100%;
            padding-bottom: 40px;
        }

        .md-viewer .tree-nodes-container {
            display: flex;
            gap: 60px;
            z-index: 1;
        }

        .md-viewer .tree-column {
            display: flex;
            flex-direction: column;
            gap: 20px;
            justify-content: center;
        }

        .md-viewer .tree-node {
            background: var(--header-bg);
            border: 1px solid var(--border-color);
            border-radius: 8px;
            padding: 12px;
            min-width: 180px;
            max-width: 300px;
            position: relative;
            transition: box-shadow 0.2s ease, border-color 0.2s ease;
            cursor: default;
        }

        .md-viewer .tree-node:hover {
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
            border-color: var(--accent);
        }

        .md-viewer .tree-node-root {
            border-style: dashed;
        }

        .md-viewer .tree-node-header {
            display: flex;
            flex-direction: column;
            gap: 4px;
            align-items: flex-start;
        }

        .md-viewer .tree-node-title-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            width: 100%;
        }

        .md-viewer .property-name {
            font-weight: 600;
            color: var(--tok-variable);
            word-break: break-word;
            font-size: 14px;
        }

        .md-viewer .property-type {
            font-size: 11px;
            padding: 2px 8px;
            border-radius: 4px;
            white-space: nowrap;
            font-family: var(--vscode-editor-font-family, 'Consolas', 'Monaco', monospace);
        }

        .md-viewer .type-h0 { background: rgba(128, 128, 128, 0.2); color: var(--muted-color); }
        .md-viewer .type-h1 { background: rgba(78, 201, 176, 0.2); color: var(--tok-type); }
        .md-viewer .type-h2 { background: rgba(86, 156, 214, 0.2); color: var(--tok-literal); }
        .md-viewer .type-h3 { background: rgba(197, 134, 192, 0.2); color: var(--tok-keyword); }
        .md-viewer .type-h4 { background: rgba(220, 220, 170, 0.2); color: var(--tok-function); }
        .md-viewer .type-h5 { background: rgba(206, 145, 120, 0.2); color: var(--tok-string); }
        .md-viewer .type-h6 { background: rgba(128, 128, 128, 0.2); color: var(--muted-color); }

        .md-viewer .tree-node-toggle {
            font: inherit;
            line-height: 1;
            padding: 0;
            position: absolute;
            right: -12px;
            top: 50%;
            transform: translateY(-50%);
            width: 20px;
            height: 20px;
            background: var(--accent);
            color: #ffffff;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 14px;
            cursor: pointer;
            border: 2px solid var(--bg-color);
            z-index: 2;
        }

        .md-viewer .tree-connectors {
            position: absolute;
            top: 0;
            left: 0;
            pointer-events: none;
            z-index: 0;
        }

        .md-viewer .tree-connector-line {
            fill: none;
            stroke: var(--border-color);
            stroke-width: 1.5px;
            transition: stroke 0.2s ease;
        }
    `;
}
