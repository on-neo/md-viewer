import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderMarkdownInto } from '../web/viewerDom';

const DOC = [
  '# Top', 'intro', '## A', 'alpha', '### A1', 'deep', '## B', '- one', '  - nested', '- two', '',
  '| x | y |', '| - | - |', '| 1 | 2 |', '', '[jump](#a1) and note[^1]', '', '[^1]: foot', ''
].join('\n\n').replace(/\n\n(  - |- two|\| [-1])/g, '\n$1');

let host: HTMLElement;

function render(markdown = DOC, extra = {}): void {
  renderMarkdownInto(host, { markdown, title: 'a.md', ...extra });
}
const toggleOf = (selector: string): HTMLButtonElement =>
  host.querySelector<HTMLButtonElement>(`${selector} > .md-fold-toggle`)!;
const listToggle = (): HTMLButtonElement => host.querySelectorAll<HTMLButtonElement>('.md-fold > .md-fold-toggle')[0];
const tableToggle = (): HTMLButtonElement => host.querySelectorAll<HTMLButtonElement>('.md-fold > .md-fold-toggle')[1];
const hidden = (selector: string): boolean => host.querySelector(selector)!.closest('.md-fold-hidden') !== null;

beforeEach(() => {
  document.body.innerHTML = '<div id="host"></div>';
  host = document.getElementById('host')!;
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('CSS', { escape: (value: string) => value });
});

describe('folding', () => {
  it('folds a section up to the next heading of the same level', () => {
    render();
    toggleOf('#a').click();
    expect(hidden('#a')).toBe(false);
    expect(hidden('#a1')).toBe(true);
    expect(hidden('#b')).toBe(false);
    expect(toggleOf('#a').getAttribute('aria-expanded')).toBe('false');

    toggleOf('#a').click();
    expect(hidden('#a1')).toBe(false);
  });

  it('keeps an inner section folded when the outer one is unfolded', () => {
    render();
    toggleOf('#a1').click();
    toggleOf('#top').click();
    expect(hidden('#b')).toBe(true);
    toggleOf('#top').click();
    expect(hidden('#b')).toBe(false);
    expect(hidden('#a1 + p')).toBe(true);
  });

  it('folds a table and a whole list, saying what is hidden', () => {
    render();
    expect(host.querySelectorAll('.md-fold')).toHaveLength(2);
    listToggle().click();
    tableToggle().click();
    expect(hidden('.md-body li')).toBe(true);
    expect(hidden('table')).toBe(true);
    expect(listToggle().textContent).toBe('List · 2 items');
    expect(tableToggle().textContent).toBe('Table · 1 row, 2 columns');
  });

  it('leaves footnotes visible and without an arrow', () => {
    render();
    toggleOf('#top').click();
    expect(hidden('.footnotes')).toBe(false);
    expect(host.querySelector('.footnotes .md-fold-toggle')).toBeNull();
  });

  it('gives an empty section no arrow', () => {
    render('## One\n\n## Two\n\ntext\n');
    expect(toggleOf('#one')).toBeNull();
    expect(toggleOf('#two')).not.toBeNull();
  });

  it('does not move the editor cursor', () => {
    const onNavigateToSource = vi.fn();
    render(DOC, { activeLinkEnabled: true, onNavigateToSource });
    toggleOf('#a').click();
    listToggle().click();
    expect(onNavigateToSource).not.toHaveBeenCalled();
  });
});

describe('remembering folds', () => {
  it('survives an edit and a trip to the outline', () => {
    render();
    toggleOf('#a').click();
    listToggle().click();
    render(DOC.replace('intro', 'intro\n\n- new list\n\n## New\n\ntext'), { initialView: 'outline' });
    render(DOC.replace('intro', 'intro\n\n- new list\n\n## New\n\ntext'), { initialView: 'preview' });
    expect(hidden('#a1')).toBe(true);
    expect(hidden('#top ~ .md-fold li')).toBe(false);
    expect(hidden('#b ~ .md-fold li')).toBe(true);
  });

  it('starts afresh for another document', () => {
    render();
    toggleOf('#a').click();
    render(DOC, { documentKey: '/elsewhere/a.md' });
    expect(hidden('#a1')).toBe(false);
  });
});

describe('navigating to folded content', () => {
  it('unfolds every section around the target of a # link', () => {
    render('[jump](#a1)\n\n' + DOC);
    toggleOf('#a').click();
    toggleOf('#top').click();
    host.querySelector<HTMLAnchorElement>('p a')!.click();
    expect(hidden('#a1')).toBe(false);
  });

  it('unfolds a heading picked in the outline', () => {
    render();
    toggleOf('#top').click();
    render(DOC, { initialView: 'outline' });
    const node = Array.from(host.querySelectorAll<HTMLElement>('.tree-node')).find(
      el => el.querySelector('.property-name')?.textContent === 'B'
    )!;
    node.click();
    expect(hidden('#b')).toBe(false);
  });
});
