import { describe, expect, it } from 'vitest';
import { resolveLinkTarget } from '../src/linkTargets';

describe('resolveLinkTarget', () => {
  it('keeps a web URL exactly as written', () => {
    const url = 'https://x.dev/a%2Fb?q=1#top';
    expect(resolveLinkTarget(url)).toEqual({ kind: 'web', url });
  });

  it('gives a protocol-relative URL a scheme', () => {
    expect(resolveLinkTarget('//x.dev/a')).toEqual({ kind: 'web', url: 'https://x.dev/a' });
  });

  it('hands other schemes to the system', () => {
    expect(resolveLinkTarget('mailto:a@x.dev')).toEqual({ kind: 'external', url: 'mailto:a@x.dev' });
  });

  it('decodes a relative path and drops its query and fragment', () => {
    expect(resolveLinkTarget('../my%20docs/guide.md?x=1#setup')).toEqual({
      kind: 'file',
      path: '../my docs/guide.md',
      fromRoot: false
    });
  });

  it('keeps an encoded # that belongs to the file name', () => {
    expect(resolveLinkTarget('c%23.md')).toEqual({ kind: 'file', path: 'c#.md', fromRoot: false });
  });

  it('marks a leading slash as workspace-relative', () => {
    expect(resolveLinkTarget('/docs/a.md')).toEqual({ kind: 'file', path: '/docs/a.md', fromRoot: true });
  });

  it('survives a malformed escape', () => {
    expect(resolveLinkTarget('100%.md')).toEqual({ kind: 'file', path: '100%.md', fromRoot: false });
  });

  it('has no target for an empty or fragment-only link', () => {
    expect(resolveLinkTarget('')).toBeUndefined();
    expect(resolveLinkTarget('#setup')).toBeUndefined();
  });
});
