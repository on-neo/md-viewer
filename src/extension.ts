// Adapted from JSON Schema Viewer (https://github.com/miman/json-schema-viewer), Apache-2.0.
// Modified to display Markdown; see THIRD_PARTY_NOTICES.md.
import * as vscode from 'vscode';
import { MarkdownLoader } from './markdownLoader';
import { MarkdownViewerPanel } from './mdViewerPanel';

/** Language ids this extension previews. */
const MARKDOWN_LANGUAGES = new Set(['markdown', 'mdx']);

function isMarkdown(document: vscode.TextDocument): boolean {
  return MARKDOWN_LANGUAGES.has(document.languageId) || /\.(?:md|markdown)$/i.test(document.fileName);
}

export function activate(context: vscode.ExtensionContext): void {
  const loader = new MarkdownLoader();

  const showPreview = async (fileUri: vscode.Uri): Promise<void> => {
    try {
      const document = await loader.load(fileUri);
      MarkdownViewerPanel.createOrShow(context.extensionUri, document, fileUri);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      vscode.window.showErrorMessage(`Failed to load Markdown: ${message}`);
    }
  };

  const previewCommand = vscode.commands.registerCommand(
    'mdVisualViewer.preview',
    async (uri?: vscode.Uri) => {
      if (uri) {
        await showPreview(uri);
        return;
      }

      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showErrorMessage('No active editor found');
        return;
      }
      if (!isMarkdown(editor.document)) {
        vscode.window.showErrorMessage('Current file is not a Markdown file');
        return;
      }

      await showPreview(editor.document.uri);
    }
  );

  context.subscriptions.push(previewCommand);

  /** Re-renders a document's panel, if it has one, from its in-memory text. */
  const refreshFromDocument = async (document: vscode.TextDocument): Promise<void> => {
    const panel = MarkdownViewerPanel.forFile(document.uri);
    if (!panel) {
      return;
    }

    try {
      const loaded = await loader.loadFromText(document.getText(), document.uri);
      panel.updateMarkdown(loaded, document.uri);
    } catch {
      // Ignore read errors while the user is still typing.
    }
  };

  // Live updates as the previewed file is edited.
  context.subscriptions.push(
    vscode.workspace.onDidChangeTextDocument(e => {
      if (isMarkdown(e.document)) {
        void refreshFromDocument(e.document);
      }
    })
  );

  // Refresh when the previewed file regains focus.
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(editor => {
      if (!editor || !vscode.window.state.focused) {
        return;
      }
      if (isMarkdown(editor.document)) {
        void refreshFromDocument(editor.document);
      }
    })
  );

  // Highlight the block matching the cursor position (used by "Active link").
  context.subscriptions.push(
    vscode.window.onDidChangeTextEditorSelection(e => {
      MarkdownViewerPanel.forFile(e.textEditor.document.uri)?.highlightLineInWebview(
        e.selections[0].active.line
      );
    })
  );
}

export function deactivate(): void { }
