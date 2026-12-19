/**
 * Mermaid rendering.
 *
 * Mermaid is imported on demand, the first time a document actually contains a
 * diagram, so documents without one never pay for parsing it. A failed diagram
 * degrades to its source in a code block instead of breaking the page.
 */
import { escapeHtml } from '../textUtils';

type MermaidApi = {
  initialize(config: Record<string, unknown>): void;
  render(id: string, text: string): Promise<{ svg: string }>;
  parse(text: string): Promise<unknown>;
};

let mermaidPromise: Promise<MermaidApi> | null = null;
let initializedTheme: string | null = null;
let counter = 0;

/** True when the host is using a dark colour scheme. */
export function prefersDark(): boolean {
  const body = typeof document === 'undefined' ? null : document.body;
  if (body?.classList.contains('vscode-light')) {
    return false;
  }
  if (body?.classList.contains('vscode-dark') || body?.classList.contains('vscode-high-contrast')) {
    return true;
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

async function getMermaid(): Promise<MermaidApi> {
  mermaidPromise ??= import('mermaid').then(module => module.default as unknown as MermaidApi);
  const mermaid = await mermaidPromise;

  const theme = prefersDark() ? 'dark' : 'default';
  if (initializedTheme !== theme) {
    mermaid.initialize({
      startOnLoad: false,
      // Mermaid sanitizes diagram labels; never relax this.
      securityLevel: 'strict',
      theme,
      fontFamily: 'var(--vscode-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif)'
    });
    initializedTheme = theme;
  }
  return mermaid;
}

/**
 * Mermaid appends a scratch element to `<body>` while measuring, and leaves it
 * behind when a diagram fails to parse. Clean it up so errors do not stack up.
 */
function removeScratchElement(id: string): void {
  document.getElementById(`d${id}`)?.remove();
  document.querySelector(`#${id}`)?.remove();
}

/** Replaces `host`'s contents with the rendered diagram, or with an error card. */
export async function renderMermaidInto(host: HTMLElement, source: string): Promise<void> {
  const id = `md-mermaid-${++counter}`;

  try {
    const mermaid = await getMermaid();
    // `parse` gives a clean syntax error before `render` leaves artefacts behind.
    await mermaid.parse(source);
    const { svg } = await mermaid.render(id, source);
    host.innerHTML = svg;
    host.classList.add('is-rendered');
    host.classList.remove('has-error');
  } catch (e) {
    removeScratchElement(id);
    const message = e instanceof Error ? e.message : String(e);
    host.classList.add('has-error');
    host.classList.remove('is-rendered');
    host.innerHTML =
      '<div class="md-diagram-error"><strong>Mermaid diagram failed to render</strong>' +
      `<p>${escapeHtml(message)}</p></div>` +
      `<pre class="md-code"><code>${escapeHtml(source)}</code></pre>`;
  }
}

/** Forgets the cached theme so the next render picks up a new colour scheme. */
export function resetMermaidTheme(): void {
  initializedTheme = null;
}
