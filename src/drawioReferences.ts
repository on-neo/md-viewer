/**
 * Finds `.drawio` files a Markdown document references.
 *
 * Kept free of any `vscode` import so it can be unit tested; the loader does the
 * actual file reading.
 */

/**
 * Matches a Markdown link or image whose target is a `.drawio` file, e.g.
 * `![arch](diagrams/system.drawio)` or `[arch](./system.drawio "Title")`.
 * Angle-bracket targets (`[x](<a b.drawio>)`) are captured by the first group.
 */
const DRAWIO_REFERENCE =
  /!?\[[^\]]*\]\(\s*(?:<([^>]+\.drawio)>|([^)\s]+\.drawio))\s*(?:"[^"]*"|'[^']*')?\s*\)/gi;

/** A target that points outside the document, which is never read from disk. */
export function isRemoteReference(reference: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(reference) || reference.startsWith('//');
}

/**
 * Document-relative `.drawio` paths, de-duplicated and in document order.
 * Remote and absolute-scheme targets are skipped.
 */
export function findDrawioReferences(text: string): string[] {
  const references = new Set<string>();

  for (const match of text.matchAll(DRAWIO_REFERENCE)) {
    const reference = match[1] ?? match[2];
    if (reference && !isRemoteReference(reference)) {
      references.add(reference);
    }
  }

  return Array.from(references);
}
