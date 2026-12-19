/**
 * Decides what a link clicked in the preview points at.
 *
 * Kept free of any `vscode` import so it can be unit tested; the panel does the
 * actual opening.
 */

export type LinkTarget =
  /** An http(s) page, shown in a VS Code browser tab. */
  | { kind: 'web'; url: string }
  /** Any other scheme (`mailto:`, `tel:`), handed to the operating system. */
  | { kind: 'external'; url: string }
  /** A file, relative to the document or, with `fromRoot`, to the workspace folder. */
  | { kind: 'file'; path: string; fromRoot: boolean };

/** Classifies an `href` exactly as written in the document. */
export function resolveLinkTarget(href: string): LinkTarget | undefined {
  const target = href.trim();

  if (target.startsWith('//')) {
    return { kind: 'web', url: `https:${target}` };
  }
  if (/^https?:/i.test(target)) {
    return { kind: 'web', url: target };
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(target)) {
    return { kind: 'external', url: target };
  }

  const path = safeDecode(target.split(/[?#]/)[0]);
  return path ? { kind: 'file', path, fromRoot: path.startsWith('/') } : undefined;
}

/** `decodeURIComponent`, except that a stray `%` leaves the text unchanged. */
function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
