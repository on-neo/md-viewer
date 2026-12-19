/**
 * draw.io rendering, using the vendored `viewer-static.min.js`.
 *
 * The script registers a global `GraphViewer` that turns a `div.mxgraph`
 * carrying a `data-mxgraph` JSON payload into a diagram. It is loaded once, on
 * demand, from a URI the host supplies (`asWebviewUri` in VS Code, `/vendor/…`
 * in the web app), so nothing is fetched from diagrams.net at view time.
 */
import { escapeHtml } from '../textUtils';

type GraphViewerApi = {
  createViewerForElement(element: HTMLElement, callback?: (viewer: unknown) => void): void;
  processElements(): void;
};

declare global {
  interface Window {
    GraphViewer?: GraphViewerApi;
    mxLoadResources?: boolean;
    mxLoadStylesheets?: boolean;
    DRAWIO_LOG_URL?: string;
  }
}

export type DrawioOptions = {
  /** URI of the vendored viewer script. Diagrams are skipped when absent. */
  scriptUri?: string;
  /** CSP nonce, required inside a VS Code webview. */
  nonce?: string;
};

let loadPromise: Promise<GraphViewerApi> | null = null;

/** True for text that is actually a draw.io document. */
export function isDrawioXml(source: string): boolean {
  return /^\s*(?:<\?xml[^>]*\?>\s*)?<(?:mxfile|mxGraphModel)\b/.test(source);
}

function loadViewerScript(options: DrawioOptions): Promise<GraphViewerApi> {
  if (window.GraphViewer) {
    return Promise.resolve(window.GraphViewer);
  }
  if (loadPromise) {
    return loadPromise;
  }

  const { scriptUri, nonce } = options;
  if (!scriptUri) {
    return Promise.reject(
      new Error('The draw.io viewer is not available here. Run "npm run prepare:assets" and rebuild.')
    );
  }

  loadPromise = new Promise<GraphViewerApi>((resolve, reject) => {
    // Set before the script runs. mxGraph only defaults these to true when they
    // are still undefined, so this stops it fetching resource and CSS files;
    // GraphViewer.initCss() injects the styles it needs itself.
    window.mxLoadResources = false;
    window.mxLoadStylesheets = false;
    // Telemetry is only enabled when the page is served from diagrams.net, but
    // blank it anyway so the intent is explicit.
    window.DRAWIO_LOG_URL = '';

    const script = document.createElement('script');
    script.src = scriptUri;
    script.async = true;
    if (nonce) {
      script.nonce = nonce;
    }
    script.onload = () => {
      if (window.GraphViewer) {
        resolve(window.GraphViewer);
      } else {
        reject(new Error('viewer-static.min.js loaded but did not define GraphViewer.'));
      }
    };
    script.onerror = () => reject(new Error(`Could not load the draw.io viewer from ${scriptUri}`));
    document.head.appendChild(script);
  });

  // A failed load must not poison every later attempt.
  loadPromise.catch(() => {
    loadPromise = null;
  });

  return loadPromise;
}

/** Replaces `host`'s contents with the rendered diagram, or with an error card. */
export async function renderDrawioInto(
  host: HTMLElement,
  source: string,
  options: DrawioOptions
): Promise<void> {
  try {
    if (!isDrawioXml(source)) {
      throw new Error('Not a draw.io document: expected <mxfile> or <mxGraphModel>.');
    }

    const graphViewer = await loadViewerScript(options);

    host.innerHTML = '';
    const mount = document.createElement('div');
    mount.className = 'mxgraph';
    // Built through the DOM, after sanitization, so the XML is never parsed as
    // markup and never passes through DOMPurify.
    mount.setAttribute(
      'data-mxgraph',
      JSON.stringify({
        xml: source,
        highlight: '#3572b0',
        nav: true,
        resize: true,
        // "lightbox" is deliberately absent: it would open app.diagrams.net.
        toolbar: 'zoom layers pages',
        edit: null,
        editable: false
      })
    );
    host.appendChild(mount);

    graphViewer.createViewerForElement(mount);
    host.classList.add('is-rendered');
    host.classList.remove('has-error');
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    host.classList.add('has-error');
    host.classList.remove('is-rendered');
    host.innerHTML =
      '<div class="md-diagram-error"><strong>draw.io diagram failed to render</strong>' +
      `<p>${escapeHtml(message)}</p></div>` +
      `<details class="md-diagram-source"><summary>Show XML</summary>` +
      `<pre class="md-code"><code>${escapeHtml(source)}</code></pre></details>`;
  }
}

/** Renders a placeholder for a `.drawio` file the host could not read. */
export function renderDrawioUnavailable(host: HTMLElement, reference: string): void {
  host.classList.add('is-placeholder');
  host.innerHTML =
    '<div class="md-diagram-error"><strong>draw.io file not loaded</strong>' +
    `<p>${escapeHtml(reference)} is referenced but its contents are not available here. ` +
    'Open the document in the VS Code extension, which reads the file from disk, ' +
    'or embed the diagram as a <code>drawio</code> fenced block.</p></div>';
}
