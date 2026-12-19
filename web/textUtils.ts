// Adapted from JSON Schema Viewer (https://github.com/miman/json-schema-viewer), Apache-2.0.
// Modified to display Markdown; see THIRD_PARTY_NOTICES.md.
/**
 * Small string helpers shared by the parser, the highlighter and the views.
 *
 * These live apart from `markdownCore.ts` only to keep the import graph acyclic:
 * `markdownCore` imports `codeHighlight`, and both need `escapeHtml`.
 */

/** Escapes text for safe interpolation into HTML (works without a DOM). */
export function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Shortens text to `maxLength`, appending an ellipsis when cut. */
export function truncate(text: string, maxLength: number): string {
  if (maxLength <= 0 || text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength)}…`;
}

/** Collapses runs of whitespace so a label fits on one line. */
export function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
