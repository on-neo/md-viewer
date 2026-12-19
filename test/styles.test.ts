import { describe, expect, it } from 'vitest';
import { getStyles } from '../web/styles/styles';

const css = getStyles();

/** The same stylesheet with comments removed, for selector analysis. */
const cssWithoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The declaration block for a selector, e.g. `.md-viewer .md-diagram .mxgraph`. */
function ruleFor(selector: string): string {
  const match = new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css);
  expect(match, `no rule found for ${selector}`).not.toBeNull();
  return match![1];
}

describe('draw.io container', () => {
  /**
   * Regression guard for a bug that no DOM test can catch, because jsdom does
   * no layout: with `display: inline-block` the `.mxgraph` box has zero width
   * when GraphViewer measures it, and GraphViewer then renders nothing and
   * reports no error. Verified in Chrome against the vendored viewer.
   */
  it('is not inline-block, which would make GraphViewer render nothing', () => {
    const rule = ruleFor('.md-viewer .md-diagram .mxgraph');
    expect(rule).not.toMatch(/display\s*:\s*inline-block/);
    expect(rule).toMatch(/display\s*:\s*block/);
  });

  it('is kept inside its frame', () => {
    expect(ruleFor('.md-viewer .md-diagram .mxgraph')).toMatch(/max-width\s*:\s*100%/);
  });
});

describe('folded content', () => {
  it('keeps its width, so draw.io can still measure it', () => {
    const rule = ruleFor('.md-viewer .md-fold-hidden');
    expect(rule).not.toMatch(/display\s*:\s*none/);
    expect(rule).toMatch(/visibility\s*:\s*hidden/);
  });
});

describe('scoping', () => {
  it('scopes every rule under .md-viewer, apart from the two overlays', () => {
    const selectors = Array.from(
      cssWithoutComments.matchAll(/(^|\})\s*([^{}@]+)\{/g),
      m => m[2].trim()
    ).filter(Boolean);
    expect(selectors.length).toBeGreaterThan(40);

    const unscoped = selectors
      .flatMap(group => group.split(','))
      .map(s => s.trim())
      .filter(Boolean)
      // `.source-highlight` and `.md-zoom-overlay` attach outside the container
      // on purpose: one is set by the extension, the other by document.body.
      .filter(s => !s.startsWith('.md-viewer') && !s.startsWith('.source-highlight') && !s.startsWith('.md-zoom-overlay'));

    expect(unscoped).toEqual([]);
  });

  it('defines both colour schemes', () => {
    expect(css).toContain('prefers-color-scheme: light');
    expect(css).toContain('--bg-color');
  });
});

describe('feature coverage', () => {
  it.each([
    ['tables', '.md-table-wrap'],
    ['images', '.md-figure'],
    ['missing images', '.md-image-missing'],
    ['zoom overlay', '.md-zoom-overlay'],
    ['code blocks', '.md-code-block'],
    ['diagrams', '.md-diagram'],
    ['diagram errors', '.md-diagram-error'],
    ['front matter', '.md-front-matter'],
    ['task lists', '.task-list-item'],
    ['footnotes', '.footnotes'],
    ['outline connectors', '.tree-connector-line']
  ])('styles %s', (_label, selector) => {
    expect(css).toContain(selector);
  });

  it('colours every highlighter token class', () => {
    for (const token of [
      'comment',
      'string',
      'number',
      'keyword',
      'literal',
      'type',
      'function',
      'variable',
      'property',
      'tag',
      'attr',
      'meta',
      'addition',
      'deletion'
    ]) {
      expect(css, `missing .tok-${token}`).toContain(`.tok-${token}`);
    }
  });
});
