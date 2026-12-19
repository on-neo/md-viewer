// Adapted from JSON Schema Viewer (https://github.com/miman/json-schema-viewer), Apache-2.0.
// Modified to display Markdown; see THIRD_PARTY_NOTICES.md.
/**
 * Top-level renderer: header, Preview/Outline toggle and view dispatch.
 */
import { renderMarkdown, type MarkdownDocument, type OutlineNode } from './markdownCore';
import { escapeHtml } from './textUtils';
import { revealFolded } from './viewerDomFold';
import { renderOutlineViewInto } from './viewerDomOutline';
import {
  measureDiagrams,
  renderPreviewInto,
  reserveDiagramHeights,
  type MarkdownRenderOptions
} from './viewerDomPreview';

export type MarkdownViewMode = 'preview' | 'outline';

export type RenderMarkdownOptions = Omit<MarkdownRenderOptions, 'folded'> & {
  /**
   * Identifies the document, so folds are kept when it re-renders and dropped
   * when another one takes its place. Defaults to `title`.
   */
  documentKey?: string;
  initialView?: MarkdownViewMode;
  /** Shows the "Active link" checkbox when provided (VS Code only). */
  onActiveLinkChange?: (enabled: boolean) => void;
  /** Called whenever the user switches between preview and outline. */
  onViewChange?: (view: MarkdownViewMode) => void;
};

/** Folds of the document each container shows; gone once the container is. */
const foldState = new WeakMap<HTMLElement, { documentKey: string; folded: Set<string> }>();

function foldsFor(container: HTMLElement, options: RenderMarkdownOptions): Set<string> {
  const documentKey = options.documentKey ?? options.title ?? '';
  let state = foldState.get(container);
  if (state?.documentKey !== documentKey) {
    state = { documentKey, folded: new Set() };
    foldState.set(container, state);
  }
  return state.folded;
}

/** Renders the whole viewer into `container`, replacing its contents. */
export function renderMarkdownInto(container: HTMLElement, options: RenderMarkdownOptions): void {
  const view: MarkdownViewMode =
    options.initialView ?? (container.dataset.view as MarkdownViewMode) ?? 'preview';

  const diagramHeights = measureDiagrams(container);
  container.innerHTML = '';
  container.classList.add('md-viewer');
  container.classList.toggle('preview-view', view === 'preview');
  container.dataset.view = view;

  if (options.markdown === undefined || options.markdown === null) {
    const empty = document.createElement('div');
    empty.className = 'loading';
    empty.textContent = 'No Markdown loaded.';
    container.appendChild(empty);
    return;
  }

  const doc = renderMarkdown(options.markdown);

  container.appendChild(buildHeader(container, options, doc, view));

  const content = document.createElement('div');
  content.className = 'md-content-root';
  container.appendChild(content);

  if (view === 'outline') {
    renderOutlineViewInto(content, { ...options, onSelectHeading: heading => goToHeading(container, options, heading) }, doc.outline);
  } else {
    renderPreviewInto(content, { ...options, folded: foldsFor(container, options) }, doc);
    reserveDiagramHeights(content, diagramHeights);
  }
}

/** Switches to the preview and scrolls to a heading picked in the outline. */
function goToHeading(
  container: HTMLElement,
  options: RenderMarkdownOptions,
  heading: OutlineNode
): void {
  options.onViewChange?.('preview');
  renderMarkdownInto(container, { ...options, initialView: 'preview' });

  const target = heading.id ? container.querySelector(`[id="${CSS.escape(heading.id)}"]`) : null;
  if (target) {
    revealFolded(target);
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target.classList.add('source-highlight');
    setTimeout(() => target.classList.remove('source-highlight'), 1600);
  }
}

function buildHeader(
  container: HTMLElement,
  options: RenderMarkdownOptions,
  doc: MarkdownDocument,
  view: MarkdownViewMode
): HTMLElement {
  const header = document.createElement('div');
  header.className = 'md-header';

  const { stats } = doc;
  const title = options.title || 'Markdown';

  header.innerHTML = `
    <div class="md-header-top">
      <div class="md-title">${escapeHtml(title)}</div>
      <div class="view-selector">
        <div class="view-switch" title="Toggle between the rendered document and its heading outline">
          <span class="view-switch-label view-switch-left">Preview</span>
          <input type="checkbox" id="view-toggle" class="view-switch-checkbox" aria-label="Toggle Outline View" ${view === 'outline' ? 'checked' : ''} />
          <span class="view-switch-label view-switch-right">Outline</span>
        </div>
      </div>
    </div>
    <div class="md-meta">
      ${metaItem('Headings', stats.headings)}
      ${metaItem('Words', stats.words)}
      ${metaItem('Code', stats.codeBlocks)}
      ${metaItem('Diagrams', stats.diagrams)}
      ${metaItem('Tables', stats.tables)}
      ${metaItem('Images', stats.images)}
    </div>
    ${options.onActiveLinkChange
      ? `<div class="active-link-bottom-row">
      <label class="active-link-label" title="Enable clicking a block to jump to its line in the Markdown file">
        <input type="checkbox" id="active-link-toggle" class="active-link-checkbox" ${options.activeLinkEnabled ? 'checked' : ''} />
        <span>Active link</span>
      </label>
    </div>`
      : ''}
  `;

  const viewToggle = header.querySelector('#view-toggle') as HTMLInputElement | null;
  viewToggle?.addEventListener('change', () => {
    const next: MarkdownViewMode = viewToggle.checked ? 'outline' : 'preview';
    options.onViewChange?.(next);
    renderMarkdownInto(container, { ...options, initialView: next });
  });

  const activeLinkToggle = header.querySelector('#active-link-toggle') as HTMLInputElement | null;
  activeLinkToggle?.addEventListener('change', () => {
    options.onActiveLinkChange?.(activeLinkToggle.checked);
  });

  return header;
}

function metaItem(label: string, value: number): string {
  return `<div class="md-meta-item"><span class="md-meta-label">${label}:</span><span class="md-meta-value">${value}</span></div>`;
}
