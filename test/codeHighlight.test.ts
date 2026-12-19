import { describe, expect, it } from 'vitest';
import { getLanguageLabel, highlightCode, resolveLanguage } from '../web/codeHighlight';

describe('resolveLanguage', () => {
  it('maps aliases onto specs', () => {
    expect(resolveLanguage('ts')).toBe('javascript');
    expect(resolveLanguage('tsx')).toBe('javascript');
    expect(resolveLanguage('yml')).toBe('yaml');
    expect(resolveLanguage('rs')).toBe('clike');
  });

  it('ignores case, a leading dot and fence metadata', () => {
    expect(resolveLanguage('JSON')).toBe('json');
    expect(resolveLanguage('.py')).toBe('python');
    expect(resolveLanguage('ts {1,3}')).toBe('javascript');
    expect(resolveLanguage('bash title="run"')).toBe('bash');
  });

  it('returns null for an unknown or empty language', () => {
    expect(resolveLanguage('')).toBeNull();
    expect(resolveLanguage('   ')).toBeNull();
    expect(resolveLanguage('brainfuck')).toBeNull();
  });
});

describe('getLanguageLabel', () => {
  it('prettifies known names', () => {
    expect(getLanguageLabel('ts')).toBe('TypeScript');
    expect(getLanguageLabel('cs')).toBe('C#');
  });

  it('falls back to the written token', () => {
    expect(getLanguageLabel('brainfuck')).toBe('brainfuck');
    expect(getLanguageLabel('')).toBe('text');
  });
});

describe('highlightCode', () => {
  it('escapes everything when the language is unknown', () => {
    expect(highlightCode('<b>&</b>', 'nope')).toBe('&lt;b&gt;&amp;&lt;/b&gt;');
  });

  it('escapes markup inside highlighted code', () => {
    const html = highlightCode('const a = "<script>";', 'ts');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('colours keywords, strings and numbers', () => {
    const html = highlightCode('const total = 42; // sum', 'js');
    expect(html).toContain('<span class="tok-keyword">const</span>');
    expect(html).toContain('<span class="tok-number">42</span>');
    expect(html).toContain('<span class="tok-comment">// sum</span>');
  });

  it('does not recolour keywords inside a string', () => {
    const html = highlightCode('const s = "const 42";', 'js');
    // The whole literal is one string token, so no nested keyword span.
    expect(html).toContain('<span class="tok-string">&quot;const 42&quot;</span>');
  });

  it('does not recolour code inside a comment', () => {
    const html = highlightCode('// const x = 1\nlet y = 2;', 'js');
    expect(html).toContain('<span class="tok-comment">// const x = 1</span>');
  });

  it('marks JSON keys apart from string values', () => {
    const html = highlightCode('{"name": "value"}', 'json');
    expect(html).toContain('<span class="tok-property">&quot;name&quot;</span>');
    expect(html).toContain('<span class="tok-string">&quot;value&quot;</span>');
  });

  it('highlights YAML keys', () => {
    const html = highlightCode('name: build\non: push', 'yaml');
    expect(html).toContain('<span class="tok-property">name</span>');
  });

  it('highlights SQL case-insensitively', () => {
    const html = highlightCode('select * from t where x = 1', 'sql');
    expect(html).toContain('<span class="tok-keyword">select</span>');
    expect(html).toContain('<span class="tok-keyword">from</span>');
  });

  it('distinguishes diff additions, deletions and headers', () => {
    const html = highlightCode('@@ -1 +1 @@\n-old\n+new', 'diff');
    expect(html).toContain('tok-meta');
    expect(html).toContain('<span class="tok-deletion">-old</span>');
    expect(html).toContain('<span class="tok-addition">+new</span>');
  });

  it('does not read a diff\'s --- and +++ headers as content changes', () => {
    const html = highlightCode('--- a/x\n+++ b/x\n+added', 'diff');
    expect(html).toContain('<span class="tok-meta">--- a/x</span>');
    expect(html).toContain('<span class="tok-meta">+++ b/x</span>');
  });

  it('highlights shell variables', () => {
    expect(highlightCode('echo "$HOME"', 'bash')).toContain('tok-keyword');
    expect(highlightCode('cd $HOME', 'bash')).toContain('<span class="tok-variable">$HOME</span>');
  });

  it('handles an empty body', () => {
    expect(highlightCode('', 'ts')).toBe('');
  });

  it('preserves the original text once tags are removed', () => {
    const source = 'def f(x):\n    return x * 2  # double\n';
    const text = highlightCode(source, 'python')
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
    expect(text).toBe(source);
  });

  it('is reusable across calls (no shared regex state)', () => {
    const first = highlightCode('const a = 1;', 'js');
    const second = highlightCode('const a = 1;', 'js');
    expect(second).toBe(first);
  });
});
