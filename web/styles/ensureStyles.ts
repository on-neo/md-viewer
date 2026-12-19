// Adapted from JSON Schema Viewer (https://github.com/miman/json-schema-viewer), Apache-2.0.
// Modified to display Markdown; see THIRD_PARTY_NOTICES.md.
import { getStyles } from './styles';

const STYLE_ELEMENT_ID = 'md-viewer-styles';

/** Injects the viewer stylesheet once per document. */
export function ensureMarkdownViewerStyles(): void {
  if (typeof document === 'undefined') {
    return;
  }
  if (document.getElementById(STYLE_ELEMENT_ID)) {
    return;
  }

  const style = document.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = getStyles();
  document.head.appendChild(style);
}
