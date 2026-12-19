import { describe, expect, it } from 'vitest';
import { findDrawioReferences, isRemoteReference } from '../src/drawioReferences';

describe('isRemoteReference', () => {
  it('recognises schemes and protocol-relative URLs', () => {
    expect(isRemoteReference('https://x.dev/a.drawio')).toBe(true);
    expect(isRemoteReference('//x.dev/a.drawio')).toBe(true);
    expect(isRemoteReference('file:///a.drawio')).toBe(true);
  });

  it('treats document-relative paths as local', () => {
    expect(isRemoteReference('a.drawio')).toBe(false);
    expect(isRemoteReference('./assets/a.drawio')).toBe(false);
    expect(isRemoteReference('../shared/a.drawio')).toBe(false);
  });
});

describe('findDrawioReferences', () => {
  it('finds an image reference', () => {
    expect(findDrawioReferences('![arch](assets/system.drawio)')).toEqual(['assets/system.drawio']);
  });

  it('finds a plain link reference', () => {
    expect(findDrawioReferences('[arch](./system.drawio)')).toEqual(['./system.drawio']);
  });

  it('handles a title after the target', () => {
    expect(findDrawioReferences('![a](system.drawio "The system")')).toEqual(['system.drawio']);
    expect(findDrawioReferences("![a](system.drawio 'The system')")).toEqual(['system.drawio']);
  });

  it('handles an angle-bracket target with spaces', () => {
    expect(findDrawioReferences('![a](<my diagram.drawio>)')).toEqual(['my diagram.drawio']);
  });

  it('handles surrounding whitespace', () => {
    expect(findDrawioReferences('![a](  system.drawio  )')).toEqual(['system.drawio']);
  });

  it('finds several references in document order', () => {
    const text = '![a](one.drawio)\n\ntext\n\n[b](two.drawio)\n';
    expect(findDrawioReferences(text)).toEqual(['one.drawio', 'two.drawio']);
  });

  it('de-duplicates the same file', () => {
    expect(findDrawioReferences('![a](x.drawio) and ![b](x.drawio)')).toEqual(['x.drawio']);
  });

  it('skips remote targets', () => {
    expect(findDrawioReferences('![a](https://x.dev/system.drawio)')).toEqual([]);
  });

  it('ignores other extensions, including .drawio.svg and .drawio.png', () => {
    // Those are ordinary images and render without any file reading.
    expect(findDrawioReferences('![a](x.drawio.svg) ![b](y.drawio.png) ![c](z.png)')).toEqual([]);
  });

  it('is case-insensitive about the extension', () => {
    expect(findDrawioReferences('![a](System.DRAWIO)')).toEqual(['System.DRAWIO']);
  });

  it('returns nothing for a document with no diagrams', () => {
    expect(findDrawioReferences('# Title\n\nJust prose and a [link](https://x.dev).')).toEqual([]);
  });

  it('is reusable across calls despite the global regex', () => {
    const text = '![a](one.drawio)';
    expect(findDrawioReferences(text)).toEqual(['one.drawio']);
    expect(findDrawioReferences(text)).toEqual(['one.drawio']);
  });
});
