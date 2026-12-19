import { describe, expect, it } from 'vitest';
import { getHtmlTemplate, type TemplateData } from '../src/webview/template';

const BASE: TemplateData = {
  markdown: '# Hello',
  fileName: 'hello.md',
  resourceBase: 'https://file+.vscode-resource.vscode-cdn.net/docs/',
  drawioFiles: {},
  drawioScriptUri: 'https://file+.vscode-resource.vscode-cdn.net/ext/out/vendor/viewer-static.min.js',
  nonce: 'abc123',
  scriptUri: 'https://file+.vscode-resource.vscode-cdn.net/ext/out/webview/webview.bundle.js',
  cspSource: 'https://file+.vscode-resource.vscode-cdn.net'
};

const build = (overrides: Partial<TemplateData> = {}) => getHtmlTemplate({ ...BASE, ...overrides });

describe('content security policy', () => {
  const html = build();

  it('starts from default-src none', () => {
    expect(html).toContain("default-src 'none'");
  });

  it('allows images from the workspace, the web, and data and blob URIs', () => {
    expect(html).toContain(`img-src ${BASE.cspSource} https: data: blob:`);
  });

  it('allows fonts for Mermaid and draw.io', () => {
    expect(html).toContain(`font-src ${BASE.cspSource} data:`);
  });

  it('restricts scripts to the nonce and the webview origin', () => {
    expect(html).toContain(`script-src 'nonce-${BASE.nonce}' ${BASE.cspSource}`);
  });

  it('never permits unsafe-eval or arbitrary network access', () => {
    expect(html).not.toContain('unsafe-eval');
    expect(html).not.toContain('connect-src');
  });
});

describe('script tags', () => {
  it('carries the nonce on every script', () => {
    const html = build();
    const scripts = html.match(/<script[^>]*>/g) ?? [];
    expect(scripts.length).toBeGreaterThan(0);
    for (const tag of scripts) {
      expect(tag).toContain(`nonce="${BASE.nonce}"`);
    }
  });

  it('points at the webview bundle and the vendored viewer', () => {
    const html = build();
    expect(html).toContain(`src="${BASE.scriptUri}"`);
    expect(html).toContain(BASE.drawioScriptUri);
  });
});

describe('inlined data', () => {
  it('embeds the document for the first paint', () => {
    expect(build()).toContain('window.__INITIAL_MARKDOWN__ = "# Hello"');
  });

  it('escapes a closing script tag in the document', () => {
    const html = build({ markdown: 'before </script><script>alert(1)</script> after' });
    expect(html).not.toContain('</script><script>alert(1)');
    expect(html).toContain('\\u003c/script>');
  });

  it('escapes markup in the file name', () => {
    const html = build({ fileName: '</script><img src=x onerror=alert(1)>.md' });
    expect(html).not.toContain('<img src=x');
  });

  it('escapes draw.io XML, which is full of angle brackets', () => {
    const html = build({ drawioFiles: { 'a.drawio': '<mxfile></script></mxfile>' } });
    expect(html).toContain('\\u003cmxfile>');
    expect(html).not.toContain('<mxfile>');
  });

  it('emits valid JSON for an empty document', () => {
    expect(build({ markdown: '' })).toContain('window.__INITIAL_MARKDOWN__ = ""');
  });
});

describe('document shell', () => {
  it('mounts the container the webview script looks for', () => {
    const html = build();
    expect(html).toContain('id="markdownContainer"');
    expect(html).toContain('class="md-viewer"');
  });

  it('inlines the stylesheet', () => {
    expect(build()).toContain('.md-viewer .md-table-wrap');
  });
});
