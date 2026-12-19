/**
 * Lightweight syntax highlighter for fenced code blocks.
 *
 * Follows the single-pass approach of the JSON viewer's `syntaxHighlightJson`:
 * one alternation regex per language, with comments and strings listed first so
 * keywords and digits inside them are never recoloured. Unlike that function,
 * this tokenizer walks the *raw* source and escapes each piece as it is emitted,
 * so no rule ever has to match HTML entities.
 *
 * It is deliberately approximate — a few hundred lines instead of a grammar
 * engine. Unknown languages fall back to escaped plain text.
 */
import { escapeHtml } from './textUtils';

export type TokenClass =
  | 'comment'
  | 'string'
  | 'number'
  | 'keyword'
  | 'literal'
  | 'type'
  | 'function'
  | 'variable'
  | 'property'
  | 'tag'
  | 'attr'
  | 'meta'
  | 'addition'
  | 'deletion';

/** A rule's pattern must use non-capturing groups only; capture groups shift indexes. */
type Rule = [TokenClass, string];

type LanguageSpec = {
  rules: Rule[];
  /** Defaults to 'gm'; SQL adds 'i' for case-insensitive keywords. */
  flags?: string;
};

const STRING_JS = String.raw`\`(?:\\[\s\S]|[^\\\`])*\`|'(?:\\[\s\S]|[^\\'\n])*'|"(?:\\[\s\S]|[^\\"\n])*"`;
const NUMBER_JS = String.raw`\b(?:0[xX][0-9a-fA-F_]+n?|0[bB][01_]+n?|0[oO][0-7_]+n?|\d[\d_]*(?:\.[\d_]+)?(?:[eE][+-]?\d+)?n?)\b`;
const COMMENT_C = String.raw`/\*[\s\S]*?\*/|//[^\n]*`;

const JS_KEYWORDS =
  'const|let|var|function|class|extends|implements|interface|type|enum|return|if|else|for|while|do|switch|case|break|continue|new|delete|typeof|instanceof|in|of|this|super|import|export|from|as|default|async|await|yield|try|catch|finally|throw|void|public|private|protected|readonly|static|abstract|declare|namespace|satisfies|keyof|infer|is|get|set';

const CLIKE_KEYWORDS =
  'package|import|func|fn|struct|impl|trait|mut|pub|use|mod|let|const|static|type|interface|class|extends|implements|return|if|else|for|while|do|switch|case|break|continue|default|new|delete|goto|defer|go|chan|select|range|map|var|final|abstract|synchronized|volatile|transient|native|throws|throw|try|catch|finally|instanceof|sizeof|typedef|union|enum|unsigned|signed|inline|virtual|override|operator|template|typename|namespace|using|public|private|protected|internal|readonly|async|await|match|where|dyn|unsafe|move|ref|self|Self';

const CLIKE_TYPES =
  'int|long|short|char|float|double|bool|boolean|byte|void|string|str|u8|u16|u32|u64|usize|i8|i16|i32|i64|isize|f32|f64|String|Vec|Option|Result|error|any';

const LANGUAGES: Record<string, LanguageSpec> = {
  javascript: {
    rules: [
      ['comment', COMMENT_C],
      ['string', STRING_JS],
      ['keyword', String.raw`\b(?:${JS_KEYWORDS})\b`],
      ['literal', String.raw`\b(?:true|false|null|undefined|NaN|Infinity)\b`],
      ['number', NUMBER_JS],
      ['function', String.raw`\b[a-zA-Z_$][\w$]*(?=\s*\()`],
      ['type', String.raw`\b[A-Z][A-Za-z0-9_$]*\b`],
      ['variable', String.raw`\b(?:console|window|document|process|globalThis|module|exports|require)\b`]
    ]
  },

  clike: {
    rules: [
      ['comment', COMMENT_C + String.raw`|#[^\n]*`],
      ['string', STRING_JS],
      ['meta', String.raw`^\s*#\s*(?:include|define|ifdef|ifndef|endif|pragma)[^\n]*`],
      ['keyword', String.raw`\b(?:${CLIKE_KEYWORDS})\b`],
      ['literal', String.raw`\b(?:true|false|null|nil|None|nullptr|NULL)\b`],
      ['type', String.raw`\b(?:${CLIKE_TYPES})\b`],
      ['number', NUMBER_JS],
      ['function', String.raw`\b[a-zA-Z_][\w]*(?=\s*\()`],
      ['type', String.raw`\b[A-Z][A-Za-z0-9_]*\b`]
    ]
  },

  json: {
    rules: [
      // A quoted string followed by a colon is a key, so it is matched first.
      ['property', String.raw`"(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(?=\s*:)`],
      ['string', String.raw`"(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"`],
      ['literal', String.raw`\b(?:true|false|null)\b`],
      ['number', String.raw`-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?`]
    ]
  },

  bash: {
    rules: [
      ['comment', String.raw`#[^\n]*`],
      ['string', String.raw`'[^']*'|"(?:\\[\s\S]|[^\\"])*"`],
      ['variable', String.raw`\$\{[^}]*\}|\$[A-Za-z_]\w*|\$[0-9@*#?$!]`],
      [
        'keyword',
        String.raw`\b(?:if|then|elif|else|fi|for|while|until|do|done|case|esac|function|return|exit|export|local|readonly|source|set|unset|shift|trap|eval|echo|cd|pushd|popd)\b`
      ],
      [
        'function',
        String.raw`\b(?:npm|npx|pnpm|yarn|node|git|docker|kubectl|aws|curl|wget|sudo|make|python3?|pip3?|go|cargo|brew|ssh|scp|tar|grep|sed|awk|find|chmod|chown|mkdir|rm|cp|mv|ls|cat)\b`
      ],
      ['meta', String.raw`^\s*\$ | --?[A-Za-z][\w-]*`],
      ['number', String.raw`\b\d+\b`]
    ]
  },

  python: {
    rules: [
      ['comment', String.raw`#[^\n]*`],
      [
        'string',
        String.raw`(?:[rbfuRBFU]{0,3})(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\[\s\S]|[^\\"\n])*"|'(?:\\[\s\S]|[^\\'\n])*')`
      ],
      ['meta', String.raw`@[\w.]+`],
      [
        'keyword',
        String.raw`\b(?:def|class|return|if|elif|else|for|while|in|not|and|or|is|import|from|as|with|try|except|finally|raise|lambda|yield|global|nonlocal|pass|break|continue|assert|async|await|del|match|case)\b`
      ],
      ['literal', String.raw`\b(?:None|True|False|Ellipsis|NotImplemented)\b`],
      ['variable', String.raw`\b(?:self|cls|__name__|__main__|__init__)\b`],
      ['number', String.raw`\b(?:0[xX][0-9a-fA-F_]+|\d[\d_]*(?:\.[\d_]+)?(?:[eE][+-]?\d+)?j?)\b`],
      ['function', String.raw`\b[a-zA-Z_]\w*(?=\s*\()`],
      ['type', String.raw`\b[A-Z][A-Za-z0-9_]*\b`]
    ]
  },

  yaml: {
    rules: [
      ['comment', String.raw`#[^\n]*`],
      ['meta', String.raw`^---[^\n]*|^\.\.\.[^\n]*`],
      ['property', String.raw`^[ \t]*(?:- )?[\w.$/-]+(?=\s*:(?:\s|$))`],
      ['string', String.raw`'[^'\n]*'|"(?:\\[\s\S]|[^\\"\n])*"`],
      ['variable', String.raw`[&*][\w-]+|\$\{\{[^}]*\}\}`],
      ['literal', String.raw`\b(?:true|false|null|yes|no|on|off)\b|~`],
      ['number', String.raw`\b-?\d+(?:\.\d+)?\b`]
    ]
  },

  sql: {
    flags: 'gmi',
    rules: [
      ['comment', String.raw`--[^\n]*|/\*[\s\S]*?\*/`],
      ['string', String.raw`'(?:''|[^'])*'`],
      ['property', String.raw`"[^"]*"|\x60[^\x60]*\x60|\[[^\]]*\]`],
      [
        'keyword',
        String.raw`\b(?:select|from|where|insert|into|values|update|set|delete|create|alter|drop|truncate|table|view|index|primary|foreign|key|references|constraint|unique|not|null|default|and|or|in|like|between|is|exists|join|inner|left|right|full|outer|cross|on|using|group|by|having|order|asc|desc|limit|offset|union|all|distinct|as|case|when|then|else|end|with|returning|begin|commit|rollback|grant|revoke)\b`
      ],
      ['type', String.raw`\b(?:int|integer|bigint|smallint|serial|varchar|char|text|boolean|bool|date|time|timestamp|timestamptz|numeric|decimal|real|double|precision|json|jsonb|uuid|bytea|array)\b`],
      ['function', String.raw`\b(?:count|sum|avg|min|max|coalesce|nullif|cast|now|current_date|current_timestamp|length|lower|upper|trim|substring|concat|round)\b`],
      ['number', String.raw`\b\d+(?:\.\d+)?\b`]
    ]
  },

  html: {
    rules: [
      ['comment', String.raw`<!--[\s\S]*?-->`],
      ['meta', String.raw`<!(?:DOCTYPE|\[CDATA\[)[\s\S]*?>|<\?[\s\S]*?\?>`],
      ['string', String.raw`"[^"]*"|'[^']*'`],
      ['tag', String.raw`</?[A-Za-z][\w:.-]*|/?>`],
      ['attr', String.raw`[A-Za-z_:][\w:.-]*(?=\s*=)`]
    ]
  },

  css: {
    rules: [
      ['comment', String.raw`/\*[\s\S]*?\*/|//[^\n]*`],
      ['string', String.raw`"[^"\n]*"|'[^'\n]*'`],
      ['meta', String.raw`@[\w-]+`],
      ['variable', String.raw`--[\w-]+|var\(\s*--[\w-]+`],
      ['property', String.raw`[-a-zA-Z]+(?=\s*:)`],
      ['literal', String.raw`#[0-9a-fA-F]{3,8}\b`],
      ['number', String.raw`\b-?\d*\.?\d+(?:px|em|rem|ex|ch|%|vh|vw|vmin|vmax|s|ms|deg|rad|turn|fr|pt|cm|mm|in)?\b`],
      ['function', String.raw`\b[a-zA-Z-]+(?=\()`],
      ['tag', String.raw`\.[-\w]+|#[-\w]+|::?[a-z-]+`]
    ]
  },

  markdown: {
    rules: [
      ['meta', String.raw`^ {0,3}(?:\x60{3,}|~{3,})[^\n]*|^---$`],
      ['keyword', String.raw`^ {0,3}#{1,6} [^\n]*`],
      ['comment', String.raw`^ {0,3}> ?[^\n]*`],
      ['string', String.raw`!?\[[^\]\n]*\]\([^)\n]*\)|\x60[^\x60\n]+\x60`],
      ['type', String.raw`\*\*[^*\n]+\*\*|__[^_\n]+__`],
      ['literal', String.raw`\*[^*\n]+\*|_[^_\n]+_`],
      ['attr', String.raw`^ {0,3}(?:[-*+]|\d+\.)(?= )`],
      ['tag', String.raw`^ {0,3}(?:[-*_] ?){3,}$`]
    ]
  },

  diff: {
    rules: [
      // Headers first, so `+++` and `---` are not read as additions or deletions.
      ['meta', String.raw`^(?:@@[^\n]*|diff [^\n]*|index [^\n]*|\+\+\+[^\n]*|---[^\n]*|new file[^\n]*|deleted file[^\n]*)`],
      ['addition', String.raw`^\+[^\n]*`],
      ['deletion', String.raw`^-[^\n]*`]
    ]
  },

  ini: {
    rules: [
      ['comment', String.raw`[#;][^\n]*`],
      ['tag', String.raw`^\[[^\]\n]*\]`],
      ['property', String.raw`^[ \t]*[\w.-]+(?=\s*=)`],
      ['string', String.raw`"[^"\n]*"|'[^'\n]*'`],
      ['literal', String.raw`\b(?:true|false)\b`],
      ['number', String.raw`\b-?\d+(?:\.\d+)?\b`]
    ]
  }
};

/** Maps fence info strings onto the specs above. */
const ALIASES: Record<string, string> = {
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  ts: 'javascript',
  tsx: 'javascript',
  typescript: 'javascript',
  javascript: 'javascript',
  json: 'json',
  json5: 'json',
  jsonc: 'json',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  shell: 'bash',
  console: 'bash',
  terminal: 'bash',
  py: 'python',
  python: 'python',
  python3: 'python',
  yml: 'yaml',
  yaml: 'yaml',
  sql: 'sql',
  postgres: 'sql',
  postgresql: 'sql',
  mysql: 'sql',
  html: 'html',
  xml: 'html',
  svg: 'html',
  vue: 'html',
  svelte: 'html',
  css: 'css',
  scss: 'css',
  sass: 'css',
  less: 'css',
  md: 'markdown',
  markdown: 'markdown',
  mdx: 'markdown',
  diff: 'diff',
  patch: 'diff',
  ini: 'ini',
  toml: 'ini',
  conf: 'ini',
  properties: 'ini',
  go: 'clike',
  golang: 'clike',
  rust: 'clike',
  rs: 'clike',
  java: 'clike',
  kotlin: 'clike',
  kt: 'clike',
  swift: 'clike',
  c: 'clike',
  h: 'clike',
  cpp: 'clike',
  'c++': 'clike',
  cc: 'clike',
  hpp: 'clike',
  cs: 'clike',
  csharp: 'clike',
  php: 'clike',
  dart: 'clike',
  scala: 'clike',
  groovy: 'clike',
  ruby: 'clike',
  rb: 'clike'
};

type Matcher = { re: RegExp; classes: TokenClass[] };

const matcherCache = new Map<string, Matcher>();

function getMatcher(specName: string): Matcher {
  const cached = matcherCache.get(specName);
  if (cached) {
    // A shared global regex carries `lastIndex` between runs; reset it.
    cached.re.lastIndex = 0;
    return cached;
  }

  const spec = LANGUAGES[specName];
  const matcher: Matcher = {
    re: new RegExp(spec.rules.map(([, pattern]) => `(${pattern})`).join('|'), spec.flags ?? 'gm'),
    classes: spec.rules.map(([cls]) => cls)
  };
  matcherCache.set(specName, matcher);
  return matcher;
}

/** Resolves a fence info string such as `ts {1,3}` or `JSON` to a spec name. */
export function resolveLanguage(info: string): string | null {
  const token = info.trim().split(/[\s:{,]/)[0].toLowerCase().replace(/^\./, '');
  if (!token) {
    return null;
  }
  const name = ALIASES[token];
  return name && LANGUAGES[name] ? name : null;
}

/** Human-readable label for the code block header, e.g. `ts` -> `TypeScript`. */
export function getLanguageLabel(info: string): string {
  const token = info.trim().split(/[\s:{,]/)[0].replace(/^\./, '');
  if (!token) {
    return 'text';
  }
  const LABELS: Record<string, string> = {
    js: 'JavaScript',
    jsx: 'JSX',
    ts: 'TypeScript',
    tsx: 'TSX',
    json: 'JSON',
    jsonc: 'JSONC',
    sh: 'Shell',
    bash: 'Bash',
    zsh: 'Zsh',
    py: 'Python',
    yml: 'YAML',
    yaml: 'YAML',
    sql: 'SQL',
    html: 'HTML',
    xml: 'XML',
    svg: 'SVG',
    css: 'CSS',
    scss: 'SCSS',
    md: 'Markdown',
    cs: 'C#',
    csharp: 'C#',
    cpp: 'C++',
    go: 'Go',
    rs: 'Rust',
    toml: 'TOML',
    ini: 'INI',
    diff: 'Diff'
  };
  return LABELS[token.toLowerCase()] ?? token;
}

/**
 * Returns HTML for a code block body: every token wrapped in a `tok-*` span and
 * everything else HTML-escaped. Safe to insert as-is — the input is never
 * emitted unescaped.
 */
export function highlightCode(code: string, info = ''): string {
  const specName = resolveLanguage(info);
  if (!specName) {
    return escapeHtml(code);
  }

  const { re, classes } = getMatcher(specName);
  let out = '';
  let last = 0;

  for (let match = re.exec(code); match !== null; match = re.exec(code)) {
    // A rule that can match the empty string would loop forever.
    if (match[0] === '') {
      re.lastIndex++;
      continue;
    }

    const groupIndex = match.findIndex((value, index) => index > 0 && value !== undefined);
    if (groupIndex < 1) {
      continue;
    }

    out += escapeHtml(code.slice(last, match.index));
    out += `<span class="tok-${classes[groupIndex - 1]}">${escapeHtml(match[0])}</span>`;
    last = match.index + match[0].length;
  }

  return out + escapeHtml(code.slice(last));
}
