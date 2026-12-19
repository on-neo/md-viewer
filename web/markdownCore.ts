/**
 * Markdown parsing, outline extraction, statistics and sanitization.
 *
 * The counterpart of the JSON viewer's `jsonCore.ts`: everything here is pure
 * and DOM-independent apart from sanitization, so the views stay thin.
 */
import DOMPurify from 'dompurify';
import MarkdownItConstructor, { type Env, type MarkdownIt, type Token } from 'markdown-it';
import anchorPlugin from 'markdown-it-anchor';
import footnotePlugin from 'markdown-it-footnote';
import taskListPlugin from 'markdown-it-task-lists';
import { getLanguageLabel, highlightCode, resolveLanguage } from './codeHighlight';
import type { EditableBlock } from './sourceEdit';
import { collapseWhitespace, escapeHtml } from './textUtils';

export type OutlineNode = {
  /** Anchor id generated for the heading, used to scroll the preview. */
  id: string;
  /** 1-6. */
  level: number;
  text: string;
  /** Zero-based line in the source document. */
  line: number;
  children: OutlineNode[];
};

export type DocumentStats = {
  headings: number;
  words: number;
  codeBlocks: number;
  diagrams: number;
  images: number;
  tables: number;
  links: number;
  lines: number;
};

export type DiagramKind = 'mermaid' | 'drawio';

export type Diagram = {
  kind: DiagramKind;
  /** Verbatim fence body: Mermaid source or draw.io mxfile XML. */
  source: string;
};

export type MarkdownDocument = {
  /** Sanitized HTML, safe to assign to `innerHTML`. */
  html: string;
  outline: OutlineNode[];
  stats: DocumentStats;
  /** Raw YAML front matter, without the `---` fences, or null. */
  frontMatter: string | null;
  /**
   * Diagram sources, indexed by the `data-diagram` attribute on each
   * placeholder. They travel beside the HTML rather than inside it because
   * DOMPurify strips any attribute value containing `-->`, which is ordinary
   * Mermaid arrow syntax.
   */
  diagrams: Diagram[];
  /** Editable blocks, indexed by the `data-edit` attribute on their elements. */
  blocks: EditableBlock[];
};

/** Render-time side channel used to collect diagram sources. */
type RenderEnv = Env & { diagrams: Diagram[]; blocks: EditableBlock[] };

/** Normalizes the optional `env` markdown-it hands to renderer rules. */
function asRenderEnv(env: Env | undefined): RenderEnv {
  const target = (env ?? {}) as RenderEnv;
  target.diagrams ??= [];
  target.blocks ??= [];
  return target;
}

/** `Token.attrGet` is typed as `string | number | null`; we only store strings. */
function attrString(token: Token, name: string): string | null {
  const value = token.attrGet(name);
  return value === null ? null : String(value);
}

/** Block tokens that carry a useful source line for the "Active link" feature. */
const SOURCE_LINE_TOKENS = new Set([
  'paragraph_open',
  'heading_open',
  'blockquote_open',
  'bullet_list_open',
  'ordered_list_open',
  'list_item_open',
  'table_open',
  'fence',
  'code_block',
  'hr',
  'html_block'
]);

/**
 * True when DOMPurify can run (a DOM is present). When it cannot, raw HTML in
 * the Markdown is escaped by the parser instead of sanitized, so the output is
 * safe either way.
 */
export const canSanitize: boolean = Boolean(DOMPurify.isSupported);

/** Slugifies heading text the way GitHub does, so `#anchor` links keep working. */
export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '');
}

/** True for a fence whose body is a draw.io document rather than generic XML. */
function looksLikeDrawio(content: string): boolean {
  return /^\s*<(?:mxfile|mxGraphModel)\b/.test(content);
}

/** Which diagram a fence holds, or null for ordinary code. */
function diagramKind(token: Token): DiagramKind | null {
  const name = (token.info || '').trim().split(/\s+/)[0].toLowerCase();
  if (name === 'mermaid' || name === 'mmd') {
    return 'mermaid';
  }
  if (name === 'drawio' || name === 'mxgraph' || (name === 'xml' && looksLikeDrawio(token.content))) {
    return 'drawio';
  }
  return null;
}

/**
 * Emits a placeholder the view hydrates later, and parks the source in `env`.
 *
 * Only the index goes into the markup: diagram sources routinely contain `-->`
 * (Mermaid) or tens of kilobytes of XML (draw.io), and neither survives a trip
 * through an HTML attribute.
 */
function diagramPlaceholder(
  kind: DiagramKind,
  source: string,
  sourceLine: string | null,
  env: RenderEnv
): string {
  const lineAttr = sourceLine === null ? '' : ` data-source-line="${escapeHtml(sourceLine)}"`;
  const index = env.diagrams.push({ kind, source }) - 1;

  return (
    `<div class="md-diagram md-${kind}" data-diagram="${index}"${lineAttr}>` +
    `<div class="md-diagram-status">Rendering ${kind === 'mermaid' ? 'Mermaid' : 'draw.io'} diagram…</div>` +
    '</div>\n'
  );
}

/** Records the editable blocks and tags each one's token with its index. */
function tagEditableBlocks(tokens: Token[], blocks: EditableBlock[]): void {
  let row = 0;
  let column = 0;

  tokens.forEach((token, i) => {
    if (token.type === 'tr_open') {
      row = token.map?.[0] ?? -1;
      column = 0;
    } else if (token.type === 'fence' && token.map && !diagramKind(token)) {
      const [startLine, endLine] = token.map;
      token.attrSet('data-edit', String(blocks.length));
      blocks.push({ kind: 'code', startLine, endLine, content: token.content });
    } else if (token.type === 'inline' && i > 0) {
      const parent = tokens[i - 1];
      const isCell = parent.type === 'th_open' || parent.type === 'td_open';
      const map = isCell && row >= 0 ? [row, row + 1] : token.map;
      if (map) {
        parent.attrSet('data-edit', String(blocks.length));
        blocks.push({
          kind: parent.hidden ? 'li' : parent.tag,
          startLine: map[0],
          endLine: map[1],
          ...(isCell ? { column: column++ } : {}),
          content: token.content
        });
      }
    }
  });
}

/** Renders a highlighted code block with a language badge and a copy button. */
function codeBlock(content: string, info: string, sourceLine: string | null, editIndex: string | null = null): string {
  const lineAttr =
    (sourceLine === null ? '' : ` data-source-line="${escapeHtml(sourceLine)}"`) +
    (editIndex === null ? '' : ` data-edit="${escapeHtml(editIndex)}"`);
  const language = resolveLanguage(info);
  const label = info.trim() ? getLanguageLabel(info) : '';

  return (
    `<div class="md-code-block"${lineAttr}>` +
    (label ? `<div class="md-code-head"><span class="md-code-lang">${escapeHtml(label)}</span>` +
      '<button type="button" class="md-code-copy" title="Copy code">Copy</button></div>' : '') +
    `<pre class="md-code${language ? ` lang-${language}` : ''}"><code>${highlightCode(content, info)}</code></pre>` +
    '</div>\n'
  );
}

/** Builds the configured markdown-it instance. */
export function createRenderer(): MarkdownIt {
  const md = new MarkdownItConstructor({
    // Raw HTML is only enabled when it can be sanitized afterwards.
    html: canSanitize,
    linkify: true,
    breaks: false,
    typographer: false
  })
    .use(anchorPlugin, { slugify, tabIndex: false })
    .use(taskListPlugin, { enabled: true, label: false })
    .use(footnotePlugin);

  // Record each block's source line so clicking it can move the editor cursor.
  md.core.ruler.push('md_source_lines', state => {
    for (const token of state.tokens) {
      if (token.map && SOURCE_LINE_TOKENS.has(token.type)) {
        token.attrSet('data-source-line', String(token.map[0]));
      }
    }
    tagEditableBlocks(state.tokens, asRenderEnv(state.env).blocks);
    return true;
  });

  // Fenced blocks: mermaid and draw.io become placeholders, everything else is
  // highlighted. Replacing the rule entirely means the default `fence` renderer
  // never runs, so the source is escaped here by `highlightCode`/`escapeHtml`.
  md.renderer.rules.fence = (tokens, idx, _options, env) => {
    const token = tokens[idx];
    const info = token.info || '';
    const diagram = diagramKind(token);
    const sourceLine = attrString(token, 'data-source-line');

    return diagram
      ? diagramPlaceholder(diagram, token.content, sourceLine, asRenderEnv(env))
      : codeBlock(token.content, info, sourceLine, attrString(token, 'data-edit'));
  };

  // The text of a tight list item has no element of its own; give it one, so
  // it can be edited apart from any nested list.
  md.renderer.rules.paragraph_open = (tokens, idx, options, _env, self) => {
    const editIndex = attrString(tokens[idx], 'data-edit');
    return tokens[idx].hidden && editIndex !== null
      ? `<span class="md-item-text" data-edit="${escapeHtml(editIndex)}">`
      : self.renderToken(tokens, idx, options);
  };
  md.renderer.rules.paragraph_close = (tokens, idx, options, _env, self) => {
    // The matching open token is not always two back: footnotes add an anchor.
    let open = idx - 1;
    while (open >= 0 && tokens[open].type !== 'paragraph_open') {
      open--;
    }
    return tokens[idx].hidden && open >= 0 && tokens[open].attrGet('data-edit') !== null
      ? '</span>'
      : self.renderToken(tokens, idx, options);
  };

  md.renderer.rules.code_block = (tokens, idx) =>
    codeBlock(tokens[idx].content, '', attrString(tokens[idx], 'data-source-line'));

  // Mark external links so the view can add target/rel and an icon.
  const defaultLinkOpen =
    md.renderer.rules.link_open ?? ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const href = attrString(tokens[idx], 'href') ?? '';
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) && !/^(?:vscode-webview|file|blob|data):/i.test(href)) {
      tokens[idx].attrSet('data-external', 'true');
    }
    return defaultLinkOpen(tokens, idx, options, env, self);
  };

  return md;
}

/** Shared instance; the renderer is stateless between `render` calls. */
let sharedRenderer: MarkdownIt | null = null;

function getRenderer(): MarkdownIt {
  sharedRenderer ??= createRenderer();
  return sharedRenderer;
}

const FRONT_MATTER = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/**
 * Splits leading YAML front matter off a document.
 *
 * The block is replaced by the same number of blank lines rather than removed,
 * so every `token.map` line still points at the right line of the real file.
 * The value is returned raw — there is no YAML parser in this project.
 */
export function splitFrontMatter(text: string): { frontMatter: string | null; body: string } {
  const match = FRONT_MATTER.exec(text);
  if (!match) {
    return { frontMatter: null, body: text };
  }

  const blockLines = match[0].split('\n').length - 1;
  return {
    frontMatter: match[1],
    body: '\n'.repeat(blockLines) + text.slice(match[0].length)
  };
}

/** Removes HTML that could execute script or exfiltrate data. */
export function sanitizeHtml(html: string): string {
  if (!canSanitize) {
    return html;
  }
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true, svg: true, svgFilters: true, mathMl: true },
    // Table alignment arrives as `style="text-align:right"`; task lists need
    // `checked`; external links get a `target`.
    ADD_ATTR: ['style', 'target', 'checked', 'disabled', 'align', 'colspan', 'rowspan', 'loading'],
    ADD_TAGS: ['foreignobject'],
    FORBID_TAGS: ['style', 'form', 'input[type=file]'],
    ALLOW_DATA_ATTR: true
  });
}

/** Flattens inline children so image and link tokens can be counted. */
function* walkTokens(tokens: Token[]): Generator<Token> {
  for (const token of tokens) {
    yield token;
    if (token.children) {
      yield* walkTokens(token.children);
    }
  }
}

/** Nests `heading_open` tokens into a tree, tolerating skipped levels. */
export function getOutline(tokens: Token[]): OutlineNode[] {
  const roots: OutlineNode[] = [];
  const stack: OutlineNode[] = [];

  tokens.forEach((token, index) => {
    if (token.type !== 'heading_open') {
      return;
    }

    const inline = tokens[index + 1];
    const node: OutlineNode = {
      id: attrString(token, 'id') ?? '',
      level: Number(token.tag.slice(1)) || 1,
      text: collapseWhitespace(inline?.content ?? '') || '(untitled)',
      line: token.map ? token.map[0] : 0,
      children: []
    };

    while (stack.length > 0 && stack[stack.length - 1].level >= node.level) {
      stack.pop();
    }
    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
    stack.push(node);
  });

  return roots;
}

/** Counts the headings, words and embedded objects shown in the header. */
export function getDocumentStats(body: string, tokens: Token[]): DocumentStats {
  const stats: DocumentStats = {
    headings: 0,
    words: 0,
    codeBlocks: 0,
    diagrams: 0,
    images: 0,
    tables: 0,
    links: 0,
    lines: body === '' ? 0 : body.split('\n').length
  };

  for (const token of walkTokens(tokens)) {
    switch (token.type) {
      case 'heading_open':
        stats.headings++;
        break;
      case 'table_open':
        stats.tables++;
        break;
      case 'image':
        stats.images++;
        break;
      case 'link_open':
        stats.links++;
        break;
      case 'code_block':
        stats.codeBlocks++;
        break;
      case 'fence': {
        if (diagramKind(token)) {
          stats.diagrams++;
        } else {
          stats.codeBlocks++;
        }
        break;
      }
      default:
        break;
    }
  }

  // Words are counted on prose only: fences, inline code and HTML tags are
  // stripped first so code does not inflate the number.
  const prose = body
    .replace(/^ {0,3}(```|~~~)[\s\S]*?^ {0,3}\1[^\n]*$/gm, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/<[^>]+>/g, ' ');
  stats.words = (prose.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;

  return stats;
}

/** Parses a Markdown document into sanitized HTML plus its outline and stats. */
export function renderMarkdown(text: string): MarkdownDocument {
  const { frontMatter, body } = splitFrontMatter(text ?? '');
  const md = getRenderer();
  const env: RenderEnv = { diagrams: [], blocks: [] };
  const tokens = md.parse(body, env);

  return {
    html: sanitizeHtml(md.renderer.render(tokens, md.options, env)),
    outline: getOutline(tokens),
    stats: getDocumentStats(body, tokens),
    frontMatter,
    diagrams: env.diagrams,
    blocks: env.blocks
  };
}

export { escapeHtml, truncate, collapseWhitespace } from './textUtils';
export { highlightCode, getLanguageLabel, resolveLanguage } from './codeHighlight';
