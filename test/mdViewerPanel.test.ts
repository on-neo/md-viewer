import { beforeEach, describe, expect, it, vi } from 'vitest';

type FakePanel = {
  title: string;
  active: boolean;
  viewColumn: number;
  reveal: ReturnType<typeof vi.fn>;
  dispose(): void;
  activate(): void;
  click(href: string): void;
  edit(change: unknown): void;
  webview: { html: string; postMessage: ReturnType<typeof vi.fn> };
};

const state = vi.hoisted(() => ({
  panels: [] as unknown[],
  executeCommand: vi.fn(),
  showErrorMessage: vi.fn(),
  missing: new Set<string>(),
  lines: [] as string[],
  replaced: [] as unknown[],
  save: vi.fn(async () => true)
}));

vi.mock('vscode', async () => {
  const { posix } = await import('path');
  const uri = (path: string): Record<string, unknown> => ({
    path,
    fsPath: path,
    with: (change: { path: string }) => uri(change.path),
    toString: () => `file://${path}`
  });
  const noop = { dispose() {} };

  return {
    Uri: {
      file: uri,
      parse: uri,
      joinPath: (base: { path: string }, ...parts: string[]) => uri(posix.join(base.path, ...parts))
    },
    Range: class {
      public readonly position: number[];
      constructor(...position: number[]) {
        this.position = position;
      }
    },
    WorkspaceEdit: class {
      replace(_uri: unknown, range: { position: number[] }, text: string): void {
        state.replaced.push([range.position, text]);
      }
    },
    EndOfLine: { LF: 1, CRLF: 2 },
    ViewColumn: { Active: -1, Beside: -2, One: 1 },
    FileType: { File: 1, Directory: 2 },
    commands: { executeCommand: state.executeCommand },
    env: { openExternal: vi.fn() },
    workspace: {
      workspaceFolders: undefined,
      getWorkspaceFolder: () => undefined,
      openTextDocument: async () => ({
        lineCount: state.lines.length,
        lineAt: (line: number) => ({ text: state.lines[line] }),
        getText: () => state.lines.join('\n'),
        eol: 2,
        save: state.save
      }),
      applyEdit: async () => true,
      fs: {
        stat: async (target: { path: string }) => {
          if (state.missing.has(target.path)) {
            throw new Error('not found');
          }
          return { type: 1 };
        },
        readFile: async (target: { path: string }) => Buffer.from(`# ${target.path}`)
      }
    },
    window: {
      activeTextEditor: undefined,
      showErrorMessage: state.showErrorMessage,
      createWebviewPanel: (_type: string, title: string, viewColumn: number) => {
        let onDispose = (): void => {};
        let onViewState = (): void => {};
        let onMessage = (_message: unknown): void => {};
        const panel = {
          title,
          viewColumn,
          active: true,
          reveal: vi.fn(),
          dispose: () => {
            const callback = onDispose;
            onDispose = () => {};
            callback();
          },
          activate: () => onViewState(),
          click: (href: string) => onMessage({ command: 'openLink', href }),
          edit: (change: unknown) => onMessage({ command: 'applyEdit', change }),
          onDidDispose: (cb: () => void) => ((onDispose = cb), noop),
          onDidChangeViewState: (cb: () => void) => ((onViewState = cb), noop),
          webview: {
            html: '',
            cspSource: 'csp',
            asWebviewUri: (value: unknown) => value,
            postMessage: vi.fn(),
            onDidReceiveMessage: (cb: (message: unknown) => void) => ((onMessage = cb), noop)
          }
        };
        state.panels.push(panel);
        return panel;
      }
    }
  };
});

import * as vscode from 'vscode';
import { MarkdownViewerPanel } from '../src/mdViewerPanel';

const panels = state.panels as FakePanel[];

function preview(path: string): void {
  const uri = vscode.Uri.file(path);
  MarkdownViewerPanel.createOrShow(
    vscode.Uri.file('/ext'),
    { text: '# x', baseDir: vscode.Uri.file('/docs'), drawioFiles: {} },
    uri
  );
}

beforeEach(() => {
  panels.splice(0).forEach(panel => panel.dispose());
  state.missing.clear();
  state.replaced.length = 0;
  vi.clearAllMocks();
});

describe('links between Markdown files', () => {
  it('opens the target in a second viewer tab beside the first in the same group', async () => {
    preview('/docs/a.md');
    panels[0].viewColumn = 3;
    panels[0].click('sub/b.md#part');

    await vi.waitFor(() => expect(panels).toHaveLength(2));
    expect(panels[1].title).toBe('Markdown: b.md');
    expect(panels[1].viewColumn).toBe(3);
    expect(panels[1].webview.html).toContain('# /docs/sub/b.md');
    expect(panels[0].title).toBe('Markdown: a.md');
  });

  it('reveals the tab a file already has', async () => {
    preview('/docs/a.md');
    panels[0].click('b.md');
    await vi.waitFor(() => expect(panels).toHaveLength(2));

    panels[1].click('a.md');
    await vi.waitFor(() => expect(panels[0].reveal).toHaveBeenCalled());
    expect(panels).toHaveLength(2);
  });

  it('keeps tracking the remaining tab after one closes', async () => {
    preview('/docs/a.md');
    panels[0].click('b.md');
    await vi.waitFor(() => expect(panels).toHaveLength(2));

    panels[1].dispose();
    expect(MarkdownViewerPanel.forFile(vscode.Uri.file('/docs/b.md'))).toBeUndefined();
    preview('/docs/c.md');
    expect(panels).toHaveLength(2);
    expect(panels[0].title).toBe('Markdown: c.md');
  });

  it('lets the preview command reuse the most recently active tab', async () => {
    preview('/docs/a.md');
    panels[0].click('b.md');
    await vi.waitFor(() => expect(panels).toHaveLength(2));

    panels[0].activate();
    preview('/docs/c.md');
    expect(panels.map(panel => panel.title)).toEqual(['Markdown: c.md', 'Markdown: b.md']);
  });

  it('reports a missing file', async () => {
    state.missing.add('/docs/nope.md');
    preview('/docs/a.md');
    panels[0].click('nope.md');

    await vi.waitFor(() => expect(state.showErrorMessage).toHaveBeenCalled());
    expect(panels).toHaveLength(1);
  });
});

it('opens other files and web pages with the VS Code commands', async () => {
  preview('/docs/a.md');
  panels[0].click('pic.png');
  panels[0].click('https://x.dev/a');

  await vi.waitFor(() => expect(state.executeCommand).toHaveBeenCalledTimes(2));
  expect(state.executeCommand).toHaveBeenCalledWith('simpleBrowser.show', 'https://x.dev/a');
  expect(state.executeCommand).toHaveBeenCalledWith(
    'vscode.open',
    expect.objectContaining({ path: '/docs/pic.png' }),
    expect.objectContaining({ preview: false })
  );
});

describe('saving an edit made in the preview', () => {
  const change = { startLine: 1, oldLines: ['old', 'x'], newLines: ['new', 'y', 'z'] };

  it('replaces the lines with the file\'s own line endings and saves', async () => {
    state.lines = ['# t', 'old', 'x'];
    preview('/docs/a.md');
    panels[0].edit(change);

    await vi.waitFor(() => expect(state.save).toHaveBeenCalledOnce());
    expect(state.replaced).toEqual([[[1, 0, 2, 1], 'new\r\ny\r\nz']]);
    expect(state.showErrorMessage).not.toHaveBeenCalled();
  });

  it('touches nothing when the file has changed, and shows its current text', async () => {
    state.lines = ['# t', 'other', 'x'];
    preview('/docs/a.md');
    panels[0].edit(change);

    await vi.waitFor(() => expect(panels[0].webview.postMessage).toHaveBeenCalled());
    expect(state.replaced).toEqual([]);
    expect(state.save).not.toHaveBeenCalled();
    expect(state.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining('has changed'));
    expect(panels[0].webview.postMessage.mock.lastCall![0].markdown).toBe('# t\nother\nx');
  });
});
