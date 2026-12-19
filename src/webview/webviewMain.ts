// Adapted from JSON Schema Viewer (https://github.com/miman/json-schema-viewer), Apache-2.0.
// Modified to display Markdown; see THIRD_PARTY_NOTICES.md.
/**
 * Webview entry point. Uses the same renderer as the standalone web app so the
 * two stay visually identical.
 */
import { cancelEdit, isEditing } from '../../web/viewerDomEdit';
import { renderMarkdownInto, type MarkdownViewMode } from '../../web/viewerDom';

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
  setState(state: unknown): void;
  getState(): unknown;
};

declare global {
  interface Window {
    __INITIAL_MARKDOWN__: string;
    __INITIAL_FILE_NAME__: string;
    __RESOURCE_BASE__: string;
    __DRAWIO_FILES__: Record<string, string>;
    __DRAWIO_SCRIPT_URI__: string;
    __CSP_NONCE__: string;
  }
}

const vscode = acquireVsCodeApi();

let currentMarkdown: string = window.__INITIAL_MARKDOWN__ ?? '';
let currentFileName: string = window.__INITIAL_FILE_NAME__ || 'Markdown';
let resourceBase: string = window.__RESOURCE_BASE__ || '';
let drawioFiles: Record<string, string> = window.__DRAWIO_FILES__ || {};
let currentView: MarkdownViewMode = 'preview';
let activeLinkEnabled = false;
/** An update arrived while a block was being edited. */
let renderPending = false;

render();

window.addEventListener('message', event => {
  const message = event.data;

  if (message.command === 'updateMarkdown') {
    const previousDocument = resourceBase + currentFileName;
    currentMarkdown = message.markdown ?? '';
    currentFileName = message.fileName || currentFileName;
    resourceBase = message.resourceBase || resourceBase;
    drawioFiles = message.drawioFiles || {};
    if (resourceBase + currentFileName !== previousDocument) {
      cancelEdit();
    }
    if (isEditing()) {
      renderPending = true;
    } else {
      render();
    }
  } else if (message.command === 'highlightSourceLine') {
    if (activeLinkEnabled) {
      highlightElementAtLine(message.line);
    }
  }
});

/**
 * Turns a document-relative path into a `vscode-webview` URI the panel may load.
 * `new URL` is used rather than string concatenation so `../` segments resolve.
 */
function resolveResourceUri(src: string): string | undefined {
  if (!resourceBase) {
    return undefined;
  }
  try {
    return new URL(src, resourceBase).toString();
  } catch {
    return undefined;
  }
}

function render(): void {
  renderPending = false;
  const container = document.getElementById('markdownContainer');
  if (!container) {
    console.error('markdownContainer not found');
    return;
  }

  renderMarkdownInto(container, {
    markdown: currentMarkdown,
    title: currentFileName,
    documentKey: resourceBase + currentFileName,
    initialView: currentView,
    resolveResourceUri,
    drawioFiles,
    drawio: {
      scriptUri: window.__DRAWIO_SCRIPT_URI__,
      nonce: window.__CSP_NONCE__
    },
    activeLinkEnabled,
    onViewChange: (view: MarkdownViewMode) => {
      currentView = view;
    },
    onActiveLinkChange: (enabled: boolean) => {
      activeLinkEnabled = enabled;
      // Re-render so click handlers pick up the new setting.
      render();
    },
    onNavigateToSource: (line: number) => {
      if (activeLinkEnabled) {
        vscode.postMessage({ command: 'navigateToSource', line });
      }
    },
    onOpenLink: (href: string) => {
      vscode.postMessage({ command: 'openLink', href });
    },
    onEdit: change => {
      vscode.postMessage({ command: 'applyEdit', change });
    },
    onEditRejected: (reason: string) => {
      vscode.postMessage({ command: 'alert', text: reason });
    },
    onEditEnd: () => {
      if (renderPending) {
        render();
      }
    }
  });
}

/**
 * Highlights the block that maps to a line in the source file. Blocks nest, so
 * the deepest element whose line is at or before the cursor wins.
 */
function highlightElementAtLine(line: number): void {
  document.querySelectorAll('.source-highlight').forEach(el => el.classList.remove('source-highlight'));

  let best: HTMLElement | null = null;
  let bestLine = -1;

  document.querySelectorAll<HTMLElement>('[data-source-line]').forEach(el => {
    if (el.closest('.md-fold-hidden')) {
      return;
    }
    const elementLine = parseInt(el.dataset.sourceLine || '-1', 10);
    if (elementLine >= 0 && elementLine <= line && elementLine >= bestLine) {
      bestLine = elementLine;
      best = el;
    }
  });

  if (best) {
    (best as HTMLElement).classList.add('source-highlight');
    (best as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}
