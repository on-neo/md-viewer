/**
 * "Preview" view: the rendered Markdown document.
 *
 * The HTML arrives already sanitized from `renderMarkdown`. Everything that
 * needs a DOM — resolving image paths, wrapping tables, hydrating diagrams,
 * zooming images — happens here as a post-processing pass, so `markdownCore`
 * stays pure and testable.
 */
import { renderDrawioInto, renderDrawioUnavailable, type DrawioOptions } from './diagrams/drawioRender';
import { renderMermaidInto, resetMermaidTheme } from './diagrams/mermaidRender';
import { renderMarkdown, type Diagram, type MarkdownDocument } from './markdownCore';
import { escapeHtml } from './textUtils';
import { wireEditing, type EditOptions } from './viewerDomEdit';
import { decorateFolds, revealFolded } from './viewerDomFold';

export type MarkdownRenderOptions = Pick<EditOptions, 'onEdit' | 'onEditRejected' | 'onEditEnd'> & {
  /** Raw Markdown source. */
  markdown: string;
  /** Title shown in the header, typically the file name. */
  title?: string;
  /**
   * Maps a document-relative path to a URL the host can actually load.
   * VS Code passes `webview.asWebviewUri`; the web app resolves against a base
   * URL or a dropped-file blob map.
   */
  resolveResourceUri?: (src: string) => string | undefined;
  /** Contents of referenced `.drawio` files, keyed by their path in the document. */
  drawioFiles?: Record<string, string>;
  /** Where to find the vendored draw.io viewer. */
  drawio?: DrawioOptions;
  /** Shows the "Active link" checkbox and enables click-to-source. */
  activeLinkEnabled?: boolean;
  onNavigateToSource?: (line: number) => void;
  /**
   * Opens a clicked link, given its `href` as written. In-document `#` links
   * are not reported. When omitted, the browser follows links itself.
   */
  onOpenLink?: (href: string) => void;
  /** Folded sections, tables and lists; updated in place as the user toggles. */
  folded?: Set<string>;
};

/** A URL that already names its own scheme or is protocol-relative. */
function isAbsoluteUrl(src: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith('//');
}

/**
 * Renders the document body into `container`, replacing its contents.
 *
 * `parsed` lets the caller reuse a document it has already parsed for the
 * header; it is parsed here only when omitted.
 */
export function renderPreviewInto(
  container: HTMLElement,
  options: MarkdownRenderOptions,
  parsed?: MarkdownDocument
): void {
  container.classList.add('md-preview');

  const doc: MarkdownDocument = parsed ?? renderMarkdown(options.markdown);

  container.innerHTML = '';
  if (doc.frontMatter !== null) {
    container.appendChild(buildFrontMatter(doc.frontMatter));
  }

  const body = document.createElement('div');
  body.className = 'md-body';
  body.innerHTML = doc.html;
  container.appendChild(body);

  if (doc.html.trim() === '') {
    body.innerHTML = '<p class="md-empty">This document is empty.</p>';
    return;
  }

  wrapTables(body);
  decorateHeadings(body);
  decorateLinks(body, container);
  decorateImages(body, options);
  decorateCodeBlocks(body);
  hydrateDiagrams(body, doc.diagrams, options);
  wireSourceLinks(body, options);
  wireOpenLink(body, options);
  wireEditing(body, doc, options);
  decorateFolds(body, options.folded ?? new Set());
}

/** Collapsible panel showing raw YAML front matter. */
function buildFrontMatter(text: string): HTMLElement {
  const details = document.createElement('details');
  details.className = 'md-front-matter';
  details.innerHTML =
    '<summary>Front matter</summary>' +
    `<pre class="md-code"><code>${escapeHtml(text)}</code></pre>`;
  return details;
}

/** Gives wide tables their own horizontal scroll area. */
function wrapTables(root: HTMLElement): void {
  root.querySelectorAll('table').forEach(table => {
    if (table.parentElement?.classList.contains('md-table-wrap')) {
      return;
    }
    const wrap = document.createElement('div');
    wrap.className = 'md-table-wrap';
    wrap.setAttribute('tabindex', '0');
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', 'Table');
    table.replaceWith(wrap);
    wrap.appendChild(table);
  });
}

/** Adds the hover "#" permalink next to each heading. */
function decorateHeadings(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]').forEach(heading => {
    const anchor = document.createElement('a');
    anchor.className = 'md-heading-anchor';
    anchor.href = `#${heading.id}`;
    anchor.textContent = '#';
    anchor.setAttribute('aria-label', `Link to ${heading.textContent ?? heading.id}`);
    heading.appendChild(anchor);
  });
}

/** Opens external links in a new tab and keeps in-document jumps local. */
function decorateLinks(root: HTMLElement, container: HTMLElement): void {
  root.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(link => {
    const href = link.getAttribute('href') ?? '';

    if (href.startsWith('#')) {
      link.addEventListener('click', event => {
        const target = container.querySelector(`[id="${CSS.escape(href.slice(1))}"]`);
        if (target) {
          event.preventDefault();
          revealFolded(target);
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
      return;
    }

    if (link.dataset.external === 'true') {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  });
}

/**
 * Resolves image sources against the host, turns a lone image into a captioned
 * figure, and reroutes `.drawio` references to the diagram renderer.
 */
function decorateImages(root: HTMLElement, options: MarkdownRenderOptions): void {
  root.querySelectorAll<HTMLImageElement>('img').forEach(image => {
    const original = image.getAttribute('src') ?? '';

    // A referenced .drawio file is a diagram, not a picture.
    if (/\.drawio$/i.test(original.split(/[?#]/)[0])) {
      const host = document.createElement('div');
      host.className = 'md-diagram md-drawio';
      image.replaceWith(host);

      const xml = options.drawioFiles?.[original];
      if (xml) {
        void renderDrawioInto(host, xml, options.drawio ?? {});
      } else {
        renderDrawioUnavailable(host, original);
      }
      return;
    }

    if (!isAbsoluteUrl(original)) {
      const resolved = options.resolveResourceUri?.(original);
      if (resolved) {
        image.setAttribute('src', resolved);
      }
    }

    image.loading = 'lazy';
    image.dataset.originalSrc = original;

    image.addEventListener('error', () => {
      const placeholder = document.createElement('div');
      placeholder.className = 'md-image-missing';
      placeholder.innerHTML =
        `<strong>Image not found</strong><code>${escapeHtml(original)}</code>`;
      image.replaceWith(placeholder);
    });

    // Promote `![alt](src)` on its own line to a figure with a caption.
    const parent = image.parentElement;
    const alt = image.getAttribute('alt') ?? '';
    if (parent?.tagName === 'P' && parent.childNodes.length === 1) {
      const figure = document.createElement('figure');
      figure.className = 'md-figure';
      parent.replaceWith(figure);
      figure.appendChild(image);
      if (alt) {
        const caption = document.createElement('figcaption');
        caption.textContent = alt;
        figure.appendChild(caption);
      }
    }

    // A linked image follows its link instead of zooming.
    if (image.closest('a[href]')) {
      return;
    }

    image.classList.add('md-zoomable');
    image.title = 'Click to zoom';
    image.addEventListener('click', () => openZoom(image));
  });
}

/** Full-size overlay for a clicked image. */
function openZoom(image: HTMLImageElement): void {
  const overlay = document.createElement('div');
  overlay.className = 'md-zoom-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', image.alt || 'Image');

  const full = document.createElement('img');
  full.src = image.currentSrc || image.src;
  full.alt = image.alt;
  overlay.appendChild(full);

  const close = (): void => {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      close();
    }
  };

  overlay.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
}

/** Wires the per-block "Copy" button. */
function decorateCodeBlocks(root: HTMLElement): void {
  root.querySelectorAll<HTMLButtonElement>('.md-code-copy').forEach(button => {
    button.addEventListener('click', () => {
      const code = button.closest('.md-code-block')?.querySelector('code')?.textContent ?? '';
      void navigator.clipboard?.writeText(code).then(
        () => {
          button.textContent = 'Copied';
          setTimeout(() => (button.textContent = 'Copy'), 1200);
        },
        () => {
          button.textContent = 'Failed';
          setTimeout(() => (button.textContent = 'Copy'), 1200);
        }
      );
    });
  });
}

/**
 * Listener that re-themes Mermaid when the OS colour scheme changes.
 *
 * One at a time: each render aborts the previous one, so listeners never
 * accumulate and never fire against a replaced document. The trade-off is that
 * only the most recently rendered viewer on a page follows the scheme live.
 */
let schemeWatcher: AbortController | null = null;

/**
 * Heights of the diagrams on screen. Given back to `reserveDiagramHeights`
 * after a re-render, they stop the page from jumping while diagrams redraw.
 */
export function measureDiagrams(root: HTMLElement): number[] {
  return Array.from(root.querySelectorAll<HTMLElement>('.md-diagram[data-diagram]'), host => host.offsetHeight);
}

export function reserveDiagramHeights(root: HTMLElement, heights: number[]): void {
  root.querySelectorAll<HTMLElement>('.md-diagram[data-diagram]').forEach((host, i) => {
    if (heights[i]) {
      host.style.minHeight = `${heights[i]}px`;
    }
  });
}

function releaseHeight(host: HTMLElement): void {
  host.style.minHeight = '';
}

/** Replaces each diagram placeholder with its rendered diagram. */
function hydrateDiagrams(root: HTMLElement, diagrams: Diagram[], options: MarkdownRenderOptions): void {
  schemeWatcher?.abort();
  schemeWatcher = null;

  const mermaidHosts: Array<{ host: HTMLElement; source: string }> = [];

  root.querySelectorAll<HTMLElement>('.md-diagram[data-diagram]').forEach(host => {
    const diagram = diagrams[Number(host.dataset.diagram)];
    if (!diagram) {
      return;
    }
    if (diagram.kind === 'mermaid') {
      mermaidHosts.push({ host, source: diagram.source });
      void renderMermaidInto(host, diagram.source).then(() => releaseHeight(host));
    } else {
      void renderDrawioInto(host, diagram.source, options.drawio ?? {}).then(() => releaseHeight(host));
    }
  });

  if (mermaidHosts.length === 0 || typeof window.matchMedia !== 'function') {
    return;
  }

  schemeWatcher = new AbortController();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener(
    'change',
    () => {
      resetMermaidTheme();
      for (const { host, source } of mermaidHosts) {
        void renderMermaidInto(host, source);
      }
    },
    { signal: schemeWatcher.signal }
  );
}

/**
 * Reports link clicks to the host. Delegated, so links inside diagrams that
 * render later are covered too.
 */
function wireOpenLink(root: HTMLElement, options: MarkdownRenderOptions): void {
  const { onOpenLink } = options;
  if (!onOpenLink) {
    return;
  }

  root.addEventListener('click', event => {
    const link = (event.target as Element).closest('a');
    const href = link?.getAttribute('href') ?? link?.getAttribute('xlink:href');
    if (!href || href.startsWith('#')) {
      return;
    }
    event.preventDefault();
    // VS Code has its own link handler on the webview window, and it ignores
    // `defaultPrevented`; without this the link would open twice.
    event.stopPropagation();
    onOpenLink(href);
  });
}

/** Clicking a block moves the editor cursor when "Active link" is on. */
function wireSourceLinks(root: HTMLElement, options: MarkdownRenderOptions): void {
  if (!options.activeLinkEnabled || !options.onNavigateToSource) {
    return;
  }

  root.querySelectorAll<HTMLElement>('[data-source-line]').forEach(element => {
    element.classList.add('md-linkable');
    element.addEventListener('click', event => {
      // Let the innermost block win, and never hijack a real link or control.
      if ((event.target as HTMLElement).closest('a, button, input, .md-zoomable')) {
        return;
      }
      event.stopPropagation();
      const line = Number(element.dataset.sourceLine);
      if (Number.isFinite(line)) {
        options.onNavigateToSource?.(line);
      }
    });
  });
}
