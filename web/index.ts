// Public entry point for the reusable viewer package.
export { MarkdownViewer, type MarkdownViewerProps } from './react';
export { ensureMarkdownViewerStyles } from './styles/ensureStyles';
export { getStyles } from './styles/styles';
export {
  canSanitize,
  createRenderer,
  getDocumentStats,
  getOutline,
  renderMarkdown,
  sanitizeHtml,
  slugify,
  splitFrontMatter,
  type Diagram,
  type DiagramKind,
  type DocumentStats,
  type MarkdownDocument,
  type OutlineNode
} from './markdownCore';
export {
  getLanguageLabel,
  highlightCode,
  resolveLanguage,
  type TokenClass
} from './codeHighlight';
export { collapseWhitespace, escapeHtml, truncate } from './textUtils';
export { renderMarkdownInto, type MarkdownViewMode, type RenderMarkdownOptions } from './viewerDom';
export { renderPreviewInto, type MarkdownRenderOptions } from './viewerDomPreview';
export { cancelEdit, isEditing } from './viewerDomEdit';
export type { EditableBlock, SourceChange } from './sourceEdit';
export { renderOutlineViewInto, type OutlineViewOptions } from './viewerDomOutline';
export {
  isDrawioXml,
  renderDrawioInto,
  renderDrawioUnavailable,
  type DrawioOptions
} from './diagrams/drawioRender';
export { prefersDark, renderMermaidInto, resetMermaidTheme } from './diagrams/mermaidRender';
