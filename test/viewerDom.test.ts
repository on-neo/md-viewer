import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderMarkdownInto } from '../web/viewerDom';

function mount(): HTMLElement {
  document.body.innerHTML = '<div id="host"></div>';
  return document.getElementById('host')!;
}

/** Labels of the outline nodes currently on screen, in document order. */
function nodeLabels(host: HTMLElement): string[] {
  return Array.from(host.querySelectorAll('.tree-node .property-name'), el => el.textContent ?? '');
}

beforeEach(() => {
  // The outline view measures nodes on the next frame.
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    cb(0);
    return 0;
  });
});

describe('header', () => {
  it('shows the title and the document statistics', () => {
    const host = mount();
    renderMarkdownInto(host, {
      markdown: '# One\n\n## Two\n\n| a |\n| - |\n| 1 |\n\n```js\nlet a = 1;\n```\n',
      title: 'notes.md'
    });

    expect(host.querySelector('.md-title')?.textContent).toBe('notes.md');
    const meta = host.querySelector('.md-meta')?.textContent ?? '';
    expect(meta).toContain('Headings:2');
    expect(meta).toContain('Code:1');
    expect(meta).toContain('Tables:1');
  });

  it('escapes a title containing markup', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '# x', title: '<img src=x onerror=alert(1)>' });
    expect(host.querySelector('.md-title')?.innerHTML).not.toContain('<img');
  });

  it('hides the Active link checkbox unless a handler is supplied', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '# x' });
    expect(host.querySelector('#active-link-toggle')).toBeNull();

    renderMarkdownInto(host, { markdown: '# x', onActiveLinkChange: () => {} });
    expect(host.querySelector('#active-link-toggle')).not.toBeNull();
  });

  it('reports an empty document without crashing', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '' });
    expect(host.querySelector('.md-empty')?.textContent).toBe('This document is empty.');
  });

  it('shows a message when no document is loaded at all', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: undefined as unknown as string });
    expect(host.querySelector('.loading')?.textContent).toBe('No Markdown loaded.');
  });
});

describe('view switching', () => {
  it('starts in the preview view', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '# Title' });
    expect(host.dataset.view).toBe('preview');
    expect(host.querySelector('.md-body')).not.toBeNull();
  });

  it('switches to the outline when the toggle changes', () => {
    const host = mount();
    const onViewChange = vi.fn();
    renderMarkdownInto(host, { markdown: '# A\n\n## B\n', onViewChange });

    const toggle = host.querySelector<HTMLInputElement>('#view-toggle')!;
    toggle.checked = true;
    toggle.dispatchEvent(new Event('change'));

    expect(onViewChange).toHaveBeenCalledWith('outline');
    expect(host.dataset.view).toBe('outline');
    expect(host.querySelector('.tree-view-container')).not.toBeNull();
  });

  it('opens the root and its top-level headings, leaving deeper levels collapsed', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '# A\n\n## B\n\n### C\n', initialView: 'outline' });

    // root + A (h1) + B (h2); C sits behind B's expander.
    expect(host.querySelectorAll('.tree-node')).toHaveLength(3);
    expect(host.querySelector('.tree-node-root')).not.toBeNull();
    expect(nodeLabels(host)).toEqual(['Document', 'A', 'B']);
  });

  it('reveals deeper headings when a node is expanded', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '# A\n\n## B\n\n### C\n', initialView: 'outline' });

    const toggles = host.querySelectorAll<HTMLButtonElement>('.tree-node-toggle');
    // The last expander belongs to B, the deepest node currently shown.
    toggles[toggles.length - 1].click();

    expect(host.querySelectorAll('.tree-node')).toHaveLength(4);
    expect(nodeLabels(host)).toEqual(['Document', 'A', 'B', 'C']);
  });

  it('lays out one column per nesting level', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '# A\n\n## B\n', initialView: 'outline' });
    expect(host.querySelectorAll('.tree-column')).toHaveLength(3);
  });

  it('tags each node with its heading level', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '# A\n\n## B\n', initialView: 'outline' });
    const badges = Array.from(host.querySelectorAll('.property-type'), el => el.textContent);
    expect(badges).toContain('h1');
    expect(badges).toContain('h2');
  });

  it('says so when a document has no headings', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: 'Just a paragraph.', initialView: 'outline' });
    expect(host.querySelector('.md-empty')?.textContent).toBe('This document has no headings.');
  });
});

describe('tables', () => {
  it('wraps each table in its own scroll container', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '| a |\n| - |\n| 1 |\n\n| b |\n| - |\n| 2 |\n' });
    expect(host.querySelectorAll('.md-table-wrap')).toHaveLength(2);
    expect(host.querySelector('.md-table-wrap > table')).not.toBeNull();
  });
});

describe('images', () => {
  it('resolves a relative source through the host', () => {
    const host = mount();
    renderMarkdownInto(host, {
      markdown: '![pic](assets/a.png)',
      resolveResourceUri: src => `https://host.test/${src}`
    });
    expect(host.querySelector('img')?.getAttribute('src')).toBe('https://host.test/assets/a.png');
  });

  it('leaves an absolute source untouched', () => {
    const host = mount();
    const resolve = vi.fn(() => 'https://wrong.test/x');
    renderMarkdownInto(host, {
      markdown: '![pic](https://example.com/a.png)',
      resolveResourceUri: resolve
    });
    expect(host.querySelector('img')?.getAttribute('src')).toBe('https://example.com/a.png');
    expect(resolve).not.toHaveBeenCalled();
  });

  it('turns a standalone image into a captioned figure', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '![A caption](a.png)' });
    expect(host.querySelector('figure.md-figure')).not.toBeNull();
    expect(host.querySelector('figcaption')?.textContent).toBe('A caption');
  });

  it('leaves an inline image inside its paragraph', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: 'text ![x](a.png) more text' });
    expect(host.querySelector('figure.md-figure')).toBeNull();
    expect(host.querySelector('p img')).not.toBeNull();
  });

  it('replaces a broken image with a placeholder naming the path', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '![x](missing.png)' });

    const image = host.querySelector('img')!;
    image.dispatchEvent(new Event('error'));

    expect(host.querySelector('img')).toBeNull();
    expect(host.querySelector('.md-image-missing')?.textContent).toContain('missing.png');
  });

  it('opens a zoom overlay when an image is clicked', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '![x](a.png)' });

    host.querySelector<HTMLImageElement>('img')!.click();
    expect(document.querySelector('.md-zoom-overlay')).not.toBeNull();

    document.querySelector<HTMLElement>('.md-zoom-overlay')!.click();
    expect(document.querySelector('.md-zoom-overlay')).toBeNull();
  });
});

describe('diagrams', () => {
  it('renders a placeholder for each diagram before hydration', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '```drawio\n<mxfile/>\n```\n' });
    expect(host.querySelector('.md-diagram.md-drawio')).not.toBeNull();
  });

  it('shows an error card when the draw.io viewer is unavailable', async () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '```drawio\n<mxfile host="a"/>\n```\n' });

    // The loader rejects immediately when no script URI is configured.
    await vi.waitFor(() => {
      expect(host.querySelector('.md-diagram.has-error')).not.toBeNull();
    });
    expect(host.querySelector('.md-diagram-error')?.textContent).toContain('not available here');
  });

  it('reports non-draw.io content in a drawio fence', async () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '```drawio\njust text\n```\n' });
    await vi.waitFor(() => {
      expect(host.querySelector('.md-diagram-error')?.textContent).toContain('Not a draw.io document');
    });
  });

  it('renders a placeholder for an unreadable .drawio reference', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '![arch](assets/system.drawio)' });
    const diagram = host.querySelector('.md-diagram.md-drawio.is-placeholder');
    expect(diagram).not.toBeNull();
    expect(diagram?.textContent).toContain('assets/system.drawio');
    expect(host.querySelector('img')).toBeNull();
  });

  it('uses a supplied .drawio file instead of the placeholder', () => {
    const host = mount();
    renderMarkdownInto(host, {
      markdown: '![arch](assets/system.drawio)',
      drawioFiles: { 'assets/system.drawio': '<mxfile host="test"/>' }
    });
    expect(host.querySelector('.md-diagram.is-placeholder')).toBeNull();
  });
});

describe('active link', () => {
  it('does not wire click handlers while it is off', () => {
    const host = mount();
    const onNavigateToSource = vi.fn();
    renderMarkdownInto(host, { markdown: '# A\n\ntext\n', onNavigateToSource });

    host.querySelector<HTMLElement>('[data-source-line]')!.click();
    expect(onNavigateToSource).not.toHaveBeenCalled();
  });

  it('reports the clicked block\'s source line', () => {
    const host = mount();
    const onNavigateToSource = vi.fn();
    renderMarkdownInto(host, {
      markdown: '# A\n\nparagraph\n',
      activeLinkEnabled: true,
      onNavigateToSource
    });

    host.querySelectorAll<HTMLElement>('[data-source-line]')[1].click();
    expect(onNavigateToSource).toHaveBeenCalledWith(2);
  });

  it('does not hijack a click on a link', () => {
    const host = mount();
    const onNavigateToSource = vi.fn();
    renderMarkdownInto(host, {
      markdown: '[a link](https://example.com)\n',
      activeLinkEnabled: true,
      onNavigateToSource
    });

    host.querySelector<HTMLAnchorElement>('a')!.click();
    expect(onNavigateToSource).not.toHaveBeenCalled();
  });
});

describe('front matter', () => {
  it('shows a collapsed panel with the raw block', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '---\ntitle: Hi\n---\n# Heading\n' });

    const panel = host.querySelector('details.md-front-matter');
    expect(panel).not.toBeNull();
    expect(panel?.querySelector('code')?.textContent).toBe('title: Hi');
    expect((panel as HTMLDetailsElement).open).toBe(false);
  });

  it('is absent when the document has none', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '# Heading\n' });
    expect(host.querySelector('details.md-front-matter')).toBeNull();
  });
});

describe('links', () => {
  it('opens external links in a new tab', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '[x](https://example.com)\n' });
    const link = host.querySelector<HTMLAnchorElement>('a')!;
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
  });

  it('leaves a relative link alone', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '[x](./other.md)\n' });
    expect(host.querySelector<HTMLAnchorElement>('a')!.target).toBe('');
  });

  it('hands a clicked link to the host and stops the default handling', () => {
    const host = mount();
    const onOpenLink = vi.fn();
    const onWindowClick = vi.fn();
    window.addEventListener('click', onWindowClick);
    renderMarkdownInto(host, { markdown: '[**x**](./other.md#a) [y](https://example.com)\n', onOpenLink });

    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    host.querySelector('a strong')!.dispatchEvent(event);
    host.querySelectorAll<HTMLAnchorElement>('a')[1].click();
    window.removeEventListener('click', onWindowClick);

    expect(onOpenLink.mock.calls).toEqual([['./other.md#a'], ['https://example.com']]);
    expect(event.defaultPrevented).toBe(true);
    expect(onWindowClick).not.toHaveBeenCalled();
  });

  it('keeps in-document links out of the host handler', () => {
    const host = mount();
    const onOpenLink = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal('CSS', { escape: (value: string) => value });
    renderMarkdownInto(host, { markdown: '# Setup\n\n[x](#setup)\n', onOpenLink });

    host.querySelector<HTMLAnchorElement>('p a')!.click();
    expect(onOpenLink).not.toHaveBeenCalled();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('follows the link of a linked image instead of zooming', () => {
    const host = mount();
    const onOpenLink = vi.fn();
    renderMarkdownInto(host, { markdown: '[![alt](a.png)](https://example.com)\n', onOpenLink });

    host.querySelector<HTMLImageElement>('img')!.click();
    expect(onOpenLink).toHaveBeenCalledWith('https://example.com');
    expect(document.querySelector('.md-zoom-overlay')).toBeNull();
  });

  it('adds a permalink anchor to each heading', () => {
    const host = mount();
    renderMarkdownInto(host, { markdown: '# Hello World\n' });
    const anchor = host.querySelector<HTMLAnchorElement>('h1 .md-heading-anchor')!;
    expect(anchor.getAttribute('href')).toBe('#hello-world');
  });
});
