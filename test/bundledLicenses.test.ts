import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { licenseText } from '../scripts/bundled-licenses';

const inPackage = (file: string): string => path.resolve('node_modules', file);

describe('licenseText', () => {
  it('includes the notice of each bundled package once', () => {
    const text = licenseText([inPackage('esbuild/lib/main.js'), inPackage('esbuild/install.js')]);
    expect(text.match(/^esbuild \d/gm)).toHaveLength(1);
    expect(text).toContain('Copyright (c)');
  });

  it('handles scoped packages', () => {
    expect(licenseText([inPackage('@vitejs/plugin-react/dist/index.js')])).toContain('@vitejs/plugin-react ');
  });

  it('is empty when only our own code is bundled', () => {
    expect(licenseText([path.resolve('src/extension.ts')])).toBe('');
  });
});
