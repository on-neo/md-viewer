import { readdirSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyChange, splitLines, type SourceChange } from '../web/sourceEdit';
import { cancelEdit, isEditing } from '../web/viewerDomEdit';
import { renderMarkdownInto } from '../web/viewerDom';

// Diagrams are not editable; drawing them for every edit below only costs time.
vi.mock('../web/diagrams/mermaidRender', () => ({
  renderMermaidInto: async () => {},
  resetMermaidTheme: () => {}
}));

let host: HTMLElement;
let source: string;
const onEdit = vi.fn<(change: SourceChange) => void>();
const onEditRejected = vi.fn<(reason: string) => void>();
const onEditEnd = vi.fn();

function render(markdown: string): void {
  source = markdown;
  renderMarkdownInto(host, { markdown, title: 'a.md', onEdit, onEditRejected, onEditEnd });
}

/** Double-clicks a block and returns whichever element became editable. */
function edit(target: string | Element): HTMLElement {
  const element = typeof target === 'string' ? host.querySelector(target)! : target;
  element.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  return host.querySelector<HTMLElement>('[contenteditable]:not([contenteditable="false"])')!;
}

function press(element: HTMLElement, key: string, init: KeyboardEventInit = {}): void {
  element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
}

/** The document after the last reported edit, or null if nothing was saved. */
function saved(): string | null {
  const change = onEdit.mock.lastCall?.[0];
  return change ? applyChange(splitLines(source), change).join('\n') : null;
}

/** Edits a block's HTML, as the browser would, and presses Enter. */
function save(markdown: string, target: string, change: (element: HTMLElement) => void): string | null {
  render(markdown);
  const element = edit(target);
  change(element);
  press(element, 'Enter');
  return saved();
}

const replace = (from: string, to: string) => (element: HTMLElement) => {
  element.innerHTML = element.innerHTML.replace(from, to);
};

beforeEach(() => {
  cancelEdit();
  document.body.innerHTML = '<div id="host"></div>';
  host = document.getElementById('host')!;
  vi.clearAllMocks();
});

describe('editing text', () => {
  it.each([
    ['a paragraph', 'one two\n', 'p', 'two', 'three', 'one three\n'],
    ['a heading with closing hashes', '## Old title ##\n', 'h2', 'Old', 'New', '## New title ##\n'],
    ['an underlined heading', 'Old\n===\n\nx\n', 'h1', 'Old', 'New', 'New\n===\n\nx\n'],
    ['a list item, not its nested list', '1. one\n   - sub\n2. two\n', 'li .md-item-text', 'one', 'uno', '1. uno\n   - sub\n2. two\n'],
    ['a task, keeping its checkbox', '- [x] done\n', '.md-item-text', 'done', 'finished', '- [x] finished\n'],
    ['a multi-line quote', '> aa\n> bb\n> cc\n', 'blockquote p', 'bb', 'XX', '> aa\n> XX\n> cc\n'],
    ['text after front matter', '---\na: 1\n---\n\ntext\n', '.md-body p', 'text', 'new', '---\na: 1\n---\n\nnew\n'],
    ['a footnote', 'x[^1]\n\n[^1]: old note\n', '.footnotes p', 'old', 'new', 'x[^1]\n\n[^1]: new note\n']
  ])('saves %s', (_name, markdown, target, from, to, expected) => {
    expect(save(markdown, target, replace(from, to))).toBe(expected);
    expect(onEditRejected).not.toHaveBeenCalled();
  });

  it('leaves the spelling of everything else alone', () => {
    const markdown =
      '__bold__ and _it_ *x*, [ref][r], <https://a.dev>, b_c, &copy; [^1]  \n<kbd>K</kbd> ![i](a.png "t") end\n\n[r]: https://r.dev\n[^1]: n\n';
    expect(save(markdown, 'p', replace(' end', ' END'))).toBe(markdown.replace(' end', ' END'));
    expect(save(markdown, 'p', replace('bold', 'BOLD'))).toBe(markdown.replace('bold', 'BOLD'));
    expect(save(markdown, 'p', replace('>ref<', '>REF<'))).toBe(markdown.replace('[ref]', '[REF]'));
  });

  it('writes formatting added or removed while editing', () => {
    expect(save('make this bold\n', 'p', replace('this ', '<b>this </b>'))).toBe('make **this** bold\n');
    expect(save('a **b** c\n', 'p', replace('<strong>b</strong>', 'b'))).toBe('a b c\n');
    expect(save('a b c\n', 'p', replace('b', '<i>b</i>'))).toBe('a *b* c\n');
  });

  it('escapes typed characters only when they would mean something', () => {
    expect(save('word\n', 'p', replace('word', 'a - b (c) snake_case!'))).toBe('a - b (c) snake_case!\n');
    expect(save('word\n', 'p', replace('word', '*literal*'))).toBe('\\*literal\\*\n');
    expect(save('word\n', 'p', replace('word', '# not a heading'))).toBe('\\# not a heading\n');
    expect(save('word\n', 'p', replace('word', '1. not a list'))).toMatch(/^1\\\. not a list\n$/);
    expect(save('word\n', 'p', replace('word', '&lt;b&gt;'))).toMatch(/^\\<b/);
  });

  it('accepts a typed address', () => {
    expect(save('see x\n', 'p', replace('x', 'https://a.dev/b_c'))).toBe('see https://a.dev/b_c\n');
  });

  it('keeps a line break inside its list item', () => {
    expect(save('> - one two\n', '.md-item-text', replace(' two', '<br>two'))).toBe('> - one\\\n>   two\n');
  });
});

describe('editing a table cell', () => {
  const table = '| a | b |\n|:--|--:|\n| one   | two |\n|| x \\| y |\n';

  it('changes only that cell', () => {
    expect(save(table, 'tbody td', replace('one', 'uno'))).toBe(table.replace('one', 'uno'));
    expect(save(table, 'th:last-child', replace('b', 'B'))).toBe(table.replace(' b ', ' B '));
  });

  it('escapes a pipe, and keeps one already escaped', () => {
    expect(save(table, 'tbody td', replace('one', '1|2'))).toBe(table.replace('one', '1\\|2'));
    expect(save(table, 'tbody tr:last-child td:last-child', replace('x', 'z'))).toBe(table.replace('x', 'z'));
  });

  it('fills and empties a cell', () => {
    const filled = save('| a | b |\n|--|--|\n|  | x |\n', 'tbody td', el => (el.textContent = 'new'));
    expect(filled).toBe('| a | b |\n|--|--|\n| new | x |\n');
    expect(save('a | b\n--|--\nc | d\n', 'tbody td:last-child', el => (el.textContent = ''))).toBe('a | b\n--|--\nc | \n');
  });
});

describe('editing a code block', () => {
  it('changes its lines and keeps their indentation', () => {
    render('- x\n\n  ```js\n  a\n\n  b\n  ```\n');
    const code = edit('.md-code-block code');
    code.textContent = 'a\n\nc\n  d';
    press(code, 'Enter');
    expect(onEdit).not.toHaveBeenCalled();
    press(code, 'Enter', { metaKey: true });
    expect(saved()).toBe('- x\n\n  ```js\n  a\n\n  c\n    d\n  ```\n');
  });

  it('refuses text that would close the fence', () => {
    render('```\na\n```\n\nafter\n');
    const code = edit('.md-code-block code');
    code.textContent = 'a\n```\nb';
    press(code, 's', { ctrlKey: true });
    expect(onEdit).not.toHaveBeenCalled();
    expect(onEditRejected).toHaveBeenCalled();
    expect(isEditing()).toBe(true);
  });
});

describe('ending an edit', () => {
  it('restores the block on Escape', () => {
    render('## A **b**\n\ntext\n');
    const before = host.querySelector('h2')!.innerHTML;
    const element = edit('h2');
    element.textContent = 'changed';
    press(element, 'Escape');
    expect(host.querySelector('h2')!.innerHTML).toBe(before);
    expect(onEdit).not.toHaveBeenCalled();
    expect(onEditEnd).toHaveBeenCalledOnce();
  });

  it('saves when the block loses focus, and only once', () => {
    render('text\n');
    const element = edit('p');
    element.textContent = 'new';
    element.dispatchEvent(new FocusEvent('blur'));
    expect(saved()).toBe('new\n');
    expect(onEdit).toHaveBeenCalledOnce();
    expect(isEditing()).toBe(false);
  });

  it('does not save an unchanged block', () => {
    render('a _b_\nc\n');
    press(edit('p'), 'Enter');
    expect(onEdit).not.toHaveBeenCalled();
    expect(onEditRejected).not.toHaveBeenCalled();
  });

  it('refuses to empty a paragraph', () => {
    expect(save('text\n', 'p', el => (el.textContent = ''))).toBeNull();
    expect(onEditRejected.mock.lastCall![0]).toContain('cannot be left empty');
  });
});

it('is off unless the host can save', () => {
  renderMarkdownInto(host, { markdown: 'text\n' });
  expect(edit('p')).toBeNull();
});

describe('every block of the sample documents', () => {
  const files = [...readdirSync('examples').filter(f => f.endsWith('.md')).map(f => `examples/${f}`), 'README.md'];

  it.each(files)('%s: an inserted word is the only difference', file => {
    const markdown = readFileSync(file, 'utf8');
    render(markdown);
    const count = host.querySelectorAll('[data-edit]').length;
    expect(count).toBeGreaterThan(5);

    const problems: string[] = [];
    // One rendering serves every block: saving reports a change but redraws nothing.
    for (let i = 0; i < count; i++) {
      const element = edit(host.querySelectorAll('[data-edit]')[i]);
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, node =>
        node.parentElement!.closest('[data-atom], .footnote-backref') || !node.nodeValue!.trim()
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT
      );
      const texts: Text[] = [];
      while (walker.nextNode()) {
        texts.push(walker.currentNode as Text);
      }
      const text = texts[Math.floor(texts.length / 2)];
      if (!text) {
        cancelEdit();
        continue;
      }
      const at = text.nodeValue!.search(/\S/) + 1;
      text.nodeValue = `${text.nodeValue!.slice(0, at)}QQQ${text.nodeValue!.slice(at)}`;
      onEdit.mockClear();
      press(element, 's', { metaKey: true });
      if (saved()?.replace('QQQ', '') !== splitLines(markdown).join('\n')) {
        problems.push(`${element.textContent!.slice(0, 80)} -> ${onEditRejected.mock.lastCall?.[0] ?? 'extra changes'}`);
      }
      cancelEdit();
    }
    expect(problems).toEqual([]);
    // Grows with the documents, and CI machines are slow.
  }, 60_000);
});
