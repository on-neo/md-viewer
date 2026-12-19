// Adapted from JSON Schema Viewer (https://github.com/miman/json-schema-viewer), Apache-2.0.
// Modified to display Markdown; see THIRD_PARTY_NOTICES.md.
import * as path from 'path';
import * as vscode from 'vscode';
import { findDrawioReferences } from './drawioReferences';

export type LoadedMarkdown = {
  /** Raw Markdown source. */
  text: string;
  /** Directory holding the document; relative resources resolve against it. */
  baseDir: vscode.Uri;
  /** Contents of referenced `.drawio` files, keyed by the path used in the document. */
  drawioFiles: Record<string, string>;
};

/** Reads Markdown documents and the draw.io files they reference. */
export class MarkdownLoader {
  /** Loads a document from disk. */
  public async load(fileUri: vscode.Uri): Promise<LoadedMarkdown> {
    const bytes = await vscode.workspace.fs.readFile(fileUri);
    return this.loadFromText(Buffer.from(bytes).toString('utf8'), fileUri);
  }

  /** Builds a document from in-memory text, e.g. an unsaved editor buffer. */
  public async loadFromText(text: string, fileUri: vscode.Uri): Promise<LoadedMarkdown> {
    const baseDir = fileUri.with({ path: path.posix.dirname(fileUri.path) });
    return {
      text,
      baseDir,
      drawioFiles: await this.readDrawioReferences(text, baseDir)
    };
  }

  /**
   * Reads every `.drawio` file the document links to, so the webview can render
   * them without filesystem access. Unreadable files are skipped; the viewer
   * then shows a placeholder for them.
   */
  private async readDrawioReferences(
    text: string,
    baseDir: vscode.Uri
  ): Promise<Record<string, string>> {
    const files: Record<string, string> = {};
    await Promise.all(
      findDrawioReferences(text).map(async reference => {
        try {
          const target = vscode.Uri.joinPath(baseDir, decodeURIComponent(reference));
          const bytes = await vscode.workspace.fs.readFile(target);
          files[reference] = Buffer.from(bytes).toString('utf8');
        } catch {
          // Left out of the map on purpose: the viewer renders a placeholder.
        }
      })
    );
    return files;
  }
}
