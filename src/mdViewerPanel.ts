// Adapted from JSON Schema Viewer (https://github.com/miman/json-schema-viewer), Apache-2.0.
// Modified to display Markdown; see THIRD_PARTY_NOTICES.md.
import * as path from 'path';
import * as vscode from 'vscode';
import { resolveLinkTarget } from './linkTargets';
import type { SourceChange } from '../web/sourceEdit';
import { MarkdownLoader, type LoadedMarkdown } from './markdownLoader';
import { getHtmlTemplate } from './webview';

/**
 * A webview panel that shows a Markdown document.
 *
 * The preview command reuses the current panel; following a link to another
 * Markdown file opens an additional one. A file has at most one panel.
 */
export class MarkdownViewerPanel {
  /** The most recently active panel, which the preview command reuses. */
  private static currentPanel: MarkdownViewerPanel | undefined;
  private static readonly panels = new Set<MarkdownViewerPanel>();
  public static readonly viewType = 'mdVisualViewer';

  private readonly _panel: vscode.WebviewPanel;
  private readonly _extensionUri: vscode.Uri;
  private _disposables: vscode.Disposable[] = [];
  private _fileUri: vscode.Uri;

  /** The panel showing `fileUri`, if there is one. */
  public static forFile(fileUri: vscode.Uri): MarkdownViewerPanel | undefined {
    return [...MarkdownViewerPanel.panels].find(
      panel => panel._fileUri.toString() === fileUri.toString()
    );
  }

  /** Shows a document in its own panel, or else the current one, or else a new one. */
  public static createOrShow(
    extensionUri: vscode.Uri,
    document: LoadedMarkdown,
    fileUri: vscode.Uri
  ): void {
    const column = vscode.window.activeTextEditor
      ? vscode.window.activeTextEditor.viewColumn
      : undefined;

    const existing = MarkdownViewerPanel.forFile(fileUri) ?? MarkdownViewerPanel.currentPanel;
    if (existing) {
      existing._panel.reveal(column);
      existing.updateMarkdown(document, fileUri);
      return;
    }

    MarkdownViewerPanel.create(extensionUri, document, fileUri, column || vscode.ViewColumn.Beside);
  }

  private static create(
    extensionUri: vscode.Uri,
    document: LoadedMarkdown,
    fileUri: vscode.Uri,
    column: vscode.ViewColumn
  ): void {
    const panel = vscode.window.createWebviewPanel(
      MarkdownViewerPanel.viewType,
      `Markdown: ${path.basename(fileUri.fsPath)}`,
      column,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: MarkdownViewerPanel.resourceRoots(extensionUri, fileUri)
      }
    );

    const viewer = new MarkdownViewerPanel(panel, extensionUri, document, fileUri);
    MarkdownViewerPanel.panels.add(viewer);
    MarkdownViewerPanel.currentPanel = viewer;
  }

  /**
   * Roots the webview may load images and scripts from: the extension itself,
   * the document's own folder, and any open workspace folder (documents often
   * reference images from a shared `docs/assets` directory).
   */
  private static resourceRoots(extensionUri: vscode.Uri, fileUri: vscode.Uri): vscode.Uri[] {
    const documentDir = fileUri.with({ path: path.posix.dirname(fileUri.path) });
    const workspaceRoots = vscode.workspace.workspaceFolders?.map(folder => folder.uri) ?? [];
    return [extensionUri, documentDir, ...workspaceRoots];
  }

  private constructor(
    panel: vscode.WebviewPanel,
    extensionUri: vscode.Uri,
    document: LoadedMarkdown,
    fileUri: vscode.Uri
  ) {
    this._panel = panel;
    this._extensionUri = extensionUri;
    this._fileUri = fileUri;

    this._panel.webview.html = this._getHtmlContent(document, fileUri);
    this._panel.onDidDispose(() => this.dispose(), null, this._disposables);
    this._panel.onDidChangeViewState(
      () => {
        if (this._panel.active) {
          MarkdownViewerPanel.currentPanel = this;
        }
      },
      null,
      this._disposables
    );

    this._panel.webview.onDidReceiveMessage(
      message => {
        switch (message.command) {
          case 'alert':
            vscode.window.showErrorMessage(message.text);
            return;
          case 'navigateToSource':
            this.navigateToSourceLine(message.line);
            return;
          case 'applyEdit':
            void this.applyEdit(message.change);
            return;
          case 'openLink':
            void this.openLink(String(message.href));
            return;
        }
      },
      null,
      this._disposables
    );
  }

  /** Pushes a new document into the open panel. */
  public updateMarkdown(document: LoadedMarkdown, fileUri: vscode.Uri): void {
    this._fileUri = fileUri;
    this._panel.title = `Markdown: ${path.basename(fileUri.fsPath)}`;
    this._panel.webview.postMessage({
      command: 'updateMarkdown',
      markdown: document.text,
      fileName: path.basename(fileUri.fsPath),
      resourceBase: this._resourceBase(document.baseDir),
      drawioFiles: document.drawioFiles
    });
  }

  /** Highlights the block matching a line in the editor. */
  public highlightLineInWebview(line: number): void {
    this._panel.webview.postMessage({ command: 'highlightSourceLine', line });
  }

  public dispose(): void {
    MarkdownViewerPanel.panels.delete(this);
    if (MarkdownViewerPanel.currentPanel === this) {
      MarkdownViewerPanel.currentPanel = [...MarkdownViewerPanel.panels].pop();
    }
    this._panel.dispose();
    while (this._disposables.length) {
      this._disposables.pop()?.dispose();
    }
  }

  /** Opens the source file and moves the cursor to `line`. */
  private async navigateToSourceLine(line: number): Promise<void> {
    try {
      const document = await vscode.workspace.openTextDocument(this._fileUri);
      const editor = await vscode.window.showTextDocument(document, {
        viewColumn: vscode.ViewColumn.One,
        preserveFocus: true
      });

      const position = new vscode.Position(line, 0);
      editor.selection = new vscode.Selection(position, position);
      editor.revealRange(new vscode.Range(position, position), vscode.TextEditorRevealType.InCenter);
    } catch (error) {
      console.error('Failed to navigate to source:', error);
    }
  }

  /** Writes a block edited in the preview to the file and saves it. */
  private async applyEdit({ startLine, oldLines, newLines }: SourceChange): Promise<void> {
    const uri = this._fileUri;
    try {
      const document = await vscode.workspace.openTextDocument(uri);
      const endLine = startLine + oldLines.length;
      if (
        endLine > document.lineCount ||
        oldLines.some((line, i) => document.lineAt(startLine + i).text !== line)
      ) {
        throw new Error('the file has changed in the meantime. Please try again.');
      }

      const edit = new vscode.WorkspaceEdit();
      edit.replace(
        uri,
        new vscode.Range(startLine, 0, endLine - 1, oldLines[oldLines.length - 1].length),
        newLines.join(document.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n')
      );
      if (!(await vscode.workspace.applyEdit(edit))) {
        throw new Error('VS Code rejected the change.');
      }
      if (!(await document.save())) {
        throw new Error('the change was made but the file could not be saved.');
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      vscode.window.showErrorMessage(`Edit not saved: ${reason}`);
      await this.reload(uri);
    }
  }

  /** Shows the file's current text again, dropping what was typed in the preview. */
  private async reload(uri: vscode.Uri): Promise<void> {
    try {
      const document = await vscode.workspace.openTextDocument(uri);
      const loaded = await new MarkdownLoader().loadFromText(document.getText(), uri);
      if (this._fileUri.toString() === uri.toString()) {
        this.updateMarkdown(loaded, uri);
      }
    } catch {
      // The file is gone; keep showing the last version.
    }
  }

  /** Opens a link clicked in the preview in another VS Code tab. */
  private async openLink(href: string): Promise<void> {
    const target = resolveLinkTarget(href);
    if (!target) {
      return;
    }

    try {
      switch (target.kind) {
        case 'web':
          // Built into VS Code. Uses the integrated browser where there is one
          // and the older Simple Browser tab otherwise.
          await vscode.commands.executeCommand('simpleBrowser.show', target.url);
          return;
        case 'external':
          await vscode.env.openExternal(vscode.Uri.parse(target.url));
          return;
        case 'file':
          await this.openFile(this.resolveFile(target.path, target.fromRoot));
          return;
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      vscode.window.showErrorMessage(`Failed to open link "${href}": ${reason}`);
    }
  }

  /** Resolves a link path against the document's folder or its workspace folder. */
  private resolveFile(linkPath: string, fromRoot: boolean): vscode.Uri {
    if (!fromRoot) {
      return vscode.Uri.joinPath(this._fileUri, '..', linkPath);
    }
    const workspace = vscode.workspace.getWorkspaceFolder(this._fileUri);
    return workspace
      ? vscode.Uri.joinPath(workspace.uri, linkPath)
      : this._fileUri.with({ path: linkPath });
  }

  /** Opens a file in its own tab next to the preview; folders go to the Explorer. */
  private async openFile(uri: vscode.Uri): Promise<void> {
    const { type } = await vscode.workspace.fs.stat(uri);
    if (type & vscode.FileType.Directory) {
      await vscode.commands.executeCommand('revealInExplorer', uri);
      return;
    }

    const viewColumn = this._panel.viewColumn;
    if (/\.(?:md|markdown)$/i.test(uri.path)) {
      await this.openMarkdown(uri, viewColumn);
      return;
    }

    // `vscode.open` picks the right editor for images and other non-text files;
    // `preview: false` keeps the next link from replacing this tab.
    await vscode.commands.executeCommand('vscode.open', uri, { viewColumn, preview: false });
  }

  /** Shows a linked Markdown file in its own viewer tab, keeping this one open. */
  private async openMarkdown(uri: vscode.Uri, column?: vscode.ViewColumn): Promise<void> {
    const document = await new MarkdownLoader().load(uri);
    const existing = MarkdownViewerPanel.forFile(uri);
    if (existing) {
      existing._panel.reveal();
      existing.updateMarkdown(document, uri);
      return;
    }
    MarkdownViewerPanel.create(this._extensionUri, document, uri, column ?? vscode.ViewColumn.Active);
  }

  /**
   * Webview URI of the document's folder, with a trailing slash so the webview
   * can resolve relative paths with `new URL(src, base)`.
   */
  private _resourceBase(baseDir: vscode.Uri): string {
    return `${this._panel.webview.asWebviewUri(baseDir).toString().replace(/\/$/, '')}/`;
  }

  private _getHtmlContent(document: LoadedMarkdown, fileUri: vscode.Uri): string {
    const nonce = getNonce();
    const webview = this._panel.webview;

    return getHtmlTemplate({
      markdown: document.text,
      fileName: path.basename(fileUri.fsPath),
      resourceBase: this._resourceBase(document.baseDir),
      drawioFiles: document.drawioFiles,
      drawioScriptUri: webview
        .asWebviewUri(vscode.Uri.joinPath(this._extensionUri, 'out', 'vendor', 'viewer-static.min.js'))
        .toString(),
      nonce,
      scriptUri: webview
        .asWebviewUri(vscode.Uri.joinPath(this._extensionUri, 'out', 'webview', 'webview.bundle.js'))
        .toString(),
      cspSource: webview.cspSource
    });
  }
}

/** Random 32-character nonce for the webview CSP. */
function getNonce(): string {
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let text = '';
  for (let i = 0; i < 32; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}
