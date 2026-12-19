// Adapted from JSON Schema Viewer (https://github.com/miman/json-schema-viewer), Apache-2.0.
// Modified to display Markdown; see THIRD_PARTY_NOTICES.md.
import { getStyles } from '../../web/styles/styles';

/**
 * Serializes data for embedding in an inline <script>. Escaping `<` prevents a
 * value such as `</script>` from closing the tag early.
 */
function toScriptJson(value: unknown): string {
  return JSON.stringify(value ?? null).replace(/</g, '\\u003c');
}

export type TemplateData = {
  markdown: string;
  fileName: string;
  /** Webview URI of the document's directory, used to resolve relative paths. */
  resourceBase: string;
  drawioFiles: Record<string, string>;
  /** Webview URI of the vendored draw.io viewer script. */
  drawioScriptUri: string;
  nonce: string;
  scriptUri: string;
  /** `webview.cspSource`, the origin local resources are served from. */
  cspSource: string;
};

/**
 * Builds the webview HTML, with the document inlined for the first paint.
 *
 * The CSP is wider than the JSON viewer's `default-src 'none'` because this
 * viewer has to show pictures and load the draw.io viewer script:
 *   - `img-src` covers workspace images, remote images and data/blob URIs.
 *   - `font-src` covers fonts referenced by Mermaid and draw.io.
 *   - `script-src` is still nonce- and origin-limited.
 * `connect-src` is deliberately omitted, so neither Mermaid nor the draw.io
 * viewer can make a network request from inside the panel.
 */
export function getHtmlTemplate(data: TemplateData): string {
  const { nonce, cspSource } = data;

  const csp = [
    "default-src 'none'",
    `img-src ${cspSource} https: data: blob:`,
    `font-src ${cspSource} data:`,
    `style-src 'unsafe-inline' ${cspSource}`,
    `script-src 'nonce-${nonce}' ${cspSource}`
  ].join('; ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="Content-Security-Policy" content="${csp};">
    <title>Markdown Viewer</title>
    <style>
        ${getStyles()}
    </style>
</head>
<body>
    <div class="md-viewer" id="markdownContainer">
        <div class="loading">Loading Markdown...</div>
    </div>
    <script nonce="${nonce}">
        window.__INITIAL_MARKDOWN__ = ${toScriptJson(data.markdown)};
        window.__INITIAL_FILE_NAME__ = ${toScriptJson(data.fileName)};
        window.__RESOURCE_BASE__ = ${toScriptJson(data.resourceBase)};
        window.__DRAWIO_FILES__ = ${toScriptJson(data.drawioFiles)};
        window.__DRAWIO_SCRIPT_URI__ = ${toScriptJson(data.drawioScriptUri)};
        window.__CSP_NONCE__ = ${toScriptJson(nonce)};
    </script>
    <script nonce="${nonce}" src="${data.scriptUri}"></script>
</body>
</html>`;
}
