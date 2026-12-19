import { describe, expect, it } from 'vitest';
import {
  canSanitize,
  createRenderer,
  getDocumentStats,
  getOutline,
  renderMarkdown,
  sanitizeHtml,
  slugify,
  splitFrontMatter
} from '../web/markdownCore';

describe('splitFrontMatter', () => {
  it('peels a leading YAML block and returns it raw', () => {
    const { frontMatter, body } = splitFrontMatter('---\ntitle: Hi\ntags: [a, b]\n---\n# Heading\n');
    expect(frontMatter).toBe('title: Hi\ntags: [a, b]');
    expect(body.trimStart()).toBe('# Heading\n');
  });

  it('preserves line numbers by padding with blank lines', () => {
    const text = '---\ntitle: Hi\n---\n# Heading\n';
    const { body } = splitFrontMatter(text);
    // "# Heading" is on line 3 (zero-based) in both the original and the body.
    expect(text.split('\n')[3]).toBe('# Heading');
    expect(body.split('\n')[3]).toBe('# Heading');
  });

  it('ignores a --- that is not at the start', () => {
    const { frontMatter } = splitFrontMatter('# Heading\n\n---\na: 1\n---\n');
    expect(frontMatter).toBeNull();
  });

  it('ignores a thematic break that never closes', () => {
    const { frontMatter, body } = splitFrontMatter('---\nnot front matter\n');
    expect(frontMatter).toBeNull();
    expect(body).toBe('---\nnot front matter\n');
  });
});

describe('slugify', () => {
  it('lowercases and hyphenates', () => {
    expect(slugify('Hello World')).toBe('hello-world');
  });

  it('drops punctuation but keeps letters and digits', () => {
    expect(slugify('Step 1: Set-up (fast!)')).toBe('step-1-set-up-fast');
  });

  it('keeps non-latin letters', () => {
    expect(slugify('한글 제목')).toBe('한글-제목');
  });
});

describe('tables', () => {
  const { html } = renderMarkdown('| a | b |\n| --- | ---: |\n| 1 | 2 |\n');

  it('renders a GFM table', () => {
    expect(html).toContain('<table');
    expect(html).toContain('<th');
    expect(html).toContain('<td');
  });

  it('keeps column alignment through sanitization', () => {
    expect(html).toContain('text-align:right');
  });
});

describe('fenced blocks', () => {
  it('turns a mermaid fence into a placeholder indexing its source', () => {
    const { html, diagrams } = renderMarkdown('```mermaid\ngraph TD;\nA-->B;\n```\n');
    expect(html).toContain('class="md-diagram md-mermaid"');
    expect(html).toContain('data-diagram="0"');
    expect(html).not.toContain('<pre');
    expect(diagrams).toEqual([{ kind: 'mermaid', source: 'graph TD;\nA-->B;\n' }]);
  });

  it('keeps mermaid arrows intact, which an HTML attribute would not', () => {
    // DOMPurify drops any attribute whose value contains `-->`, so the source
    // must survive outside the markup.
    const { diagrams } = renderMarkdown('```mermaid\nflowchart LR\n  A-->B-->C\n```\n');
    expect(diagrams[0].source).toContain('A-->B-->C');
  });

  it('turns a drawio fence into a placeholder', () => {
    const { html, diagrams } = renderMarkdown('```drawio\n<mxfile host="app"></mxfile>\n```\n');
    expect(html).toContain('class="md-diagram md-drawio"');
    expect(diagrams[0].kind).toBe('drawio');
    expect(diagrams[0].source).toContain('<mxfile host="app">');
  });

  it('treats an xml fence holding mxfile as drawio', () => {
    const { html } = renderMarkdown('```xml\n<mxGraphModel dx="1"></mxGraphModel>\n```\n');
    expect(html).toContain('md-drawio');
  });

  it('indexes several diagrams in document order', () => {
    const { diagrams } = renderMarkdown(
      '```mermaid\ngraph TD;\n```\n\n```drawio\n<mxfile/>\n```\n\n```mermaid\npie\n```\n'
    );
    expect(diagrams.map(d => d.kind)).toEqual(['mermaid', 'drawio', 'mermaid']);
  });

  it('leaves ordinary xml as a code block', () => {
    const { html } = renderMarkdown('```xml\n<note><to>You</to></note>\n```\n');
    expect(html).toContain('md-code-block');
    expect(html).not.toContain('md-drawio');
  });

  it('highlights a known language and labels it', () => {
    const { html } = renderMarkdown('```ts\nconst x: number = 1;\n```\n');
    expect(html).toContain('md-code-block');
    expect(html).toContain('TypeScript');
    expect(html).toContain('tok-keyword');
  });

  it('escapes code that looks like markup', () => {
    const { html } = renderMarkdown('```\n<script>alert(1)</script>\n```\n');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
  });
});

describe('sanitization', () => {
  it('is available under jsdom', () => {
    expect(canSanitize).toBe(true);
  });

  it('removes script tags from raw HTML', () => {
    const { html } = renderMarkdown('Hello\n\n<script>alert(1)</script>\n');
    expect(html).not.toContain('<script');
  });

  it('removes event handler attributes', () => {
    expect(sanitizeHtml('<img src="x" onerror="alert(1)">')).not.toContain('onerror');
  });

  it('never builds a link to a javascript: URL', () => {
    // markdown-it's own validateLink rejects the scheme, so the markup is left
    // as literal text rather than becoming an anchor.
    const { html } = renderMarkdown('[click](javascript:alert(1))\n');
    expect(html).not.toContain('<a ');
    expect(html).not.toContain('href="javascript:');
  });

  it('strips a javascript: href injected through raw HTML', () => {
    expect(sanitizeHtml('<a href="javascript:alert(1)">x</a>')).not.toContain('javascript:');
  });

  it('keeps benign inline HTML', () => {
    const { html } = renderMarkdown('Some <strong>bold</strong> and <kbd>Ctrl</kbd>.\n');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<kbd>Ctrl</kbd>');
  });

  it('keeps task list checkboxes', () => {
    const { html } = renderMarkdown('- [x] done\n- [ ] todo\n');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('checked');
  });
});

describe('source lines', () => {
  it('stamps the zero-based source line on block elements', () => {
    const { html } = renderMarkdown('# One\n\nparagraph\n\n## Two\n');
    expect(html).toContain('data-source-line="0"');
    expect(html).toContain('data-source-line="2"');
    expect(html).toContain('data-source-line="4"');
  });

  it('stamps fences too', () => {
    const { html } = renderMarkdown('intro\n\n```js\nlet a = 1;\n```\n');
    expect(html).toMatch(/md-code-block" data-source-line="2"/);
  });
});

describe('getOutline', () => {
  const md = createRenderer();
  const outline = (text: string) => getOutline(md.parse(text, {}));

  it('nests headings by level', () => {
    const tree = outline('# A\n\n## B\n\n### C\n\n## D\n');
    expect(tree).toHaveLength(1);
    expect(tree[0].text).toBe('A');
    expect(tree[0].children.map(n => n.text)).toEqual(['B', 'D']);
    expect(tree[0].children[0].children.map(n => n.text)).toEqual(['C']);
  });

  it('tolerates skipped levels', () => {
    const tree = outline('# A\n\n#### D\n');
    expect(tree[0].children[0].level).toBe(4);
  });

  it('supports several top-level headings', () => {
    expect(outline('# A\n\n# B\n')).toHaveLength(2);
  });

  it('records anchor ids and source lines', () => {
    const tree = outline('# Hello World\n\n## Sub Heading\n');
    expect(tree[0].id).toBe('hello-world');
    expect(tree[0].line).toBe(0);
    expect(tree[0].children[0].line).toBe(2);
  });

  it('de-duplicates repeated headings', () => {
    const tree = outline('## Setup\n\n## Setup\n');
    expect(tree[0].id).not.toBe(tree[1].id);
  });

  it('labels an empty heading', () => {
    expect(outline('#\n')[0].text).toBe('(untitled)');
  });
});

describe('getDocumentStats', () => {
  const md = createRenderer();
  const statsOf = (text: string) => getDocumentStats(text, md.parse(text, {}));

  it('counts headings, tables, images and links', () => {
    const s = statsOf('# A\n\n![pic](a.png)\n\n[link](https://x.dev)\n\n| a |\n| - |\n| 1 |\n');
    expect(s.headings).toBe(1);
    expect(s.images).toBe(1);
    expect(s.links).toBe(1);
    expect(s.tables).toBe(1);
  });

  it('separates diagrams from code blocks', () => {
    const s = statsOf('```mermaid\ngraph TD;\n```\n\n```js\nlet a = 1;\n```\n');
    expect(s.diagrams).toBe(1);
    expect(s.codeBlocks).toBe(1);
  });

  it('excludes code from the word count', () => {
    const s = statsOf('one two three\n\n```js\nconst alpha = beta + gamma + delta;\n```\n');
    expect(s.words).toBe(3);
  });

  it('counts an empty document as zero', () => {
    const s = statsOf('');
    expect(s.words).toBe(0);
    expect(s.lines).toBe(0);
  });
});

describe('renderMarkdown', () => {
  it('handles an empty document', () => {
    const doc = renderMarkdown('');
    expect(doc.html).toBe('');
    expect(doc.outline).toEqual([]);
    expect(doc.frontMatter).toBeNull();
    expect(doc.diagrams).toEqual([]);
  });

  it('tolerates null and undefined', () => {
    expect(renderMarkdown(undefined as unknown as string).html).toBe('');
  });

  it('marks external links', () => {
    const { html } = renderMarkdown('[x](https://example.com)\n');
    expect(html).toContain('data-external="true"');
  });

  it('renders a PNG data URI as an image', () => {
    const { html } = renderMarkdown('![dot](data:image/png;base64,iVBORw0KGgo=)\n');
    expect(html).toContain('<img');
    expect(html).toContain('data:image/png;base64');
  });

  it('refuses an SVG data URI, which could carry script', () => {
    // markdown-it's validateLink allows only gif/png/jpeg/webp data URIs.
    const { html } = renderMarkdown('![x](data:image/svg+xml;base64,PHN2Zy8+)\n');
    expect(html).not.toContain('<img');
  });

  it('does not mark relative links as external', () => {
    const { html } = renderMarkdown('[x](./other.md)\n');
    expect(html).not.toContain('data-external');
  });
});
