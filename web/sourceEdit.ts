/**
 * Writes an edited block back into the lines of the Markdown source.
 *
 * Pure text work, no DOM. Everything a block's parsed content leaves out (list
 * markers, `>` prefixes, `#`s, table pipes) is kept as it is in the file.
 */

/** A block whose text can be edited in the preview. */
export type EditableBlock = {
  /** `code`, `li` for the text of a tight list item, or the tag: `p`, `h1`, `td`… */
  kind: string;
  /** Zero-based lines in the source document; `endLine` is exclusive. */
  startLine: number;
  endLine: number;
  /** Zero-based table column, for cells only. */
  column?: number;
  /** Markdown source, without prefixes such as `#`, `>` or list markers. */
  content: string;
};

/** Replaces whole lines. `oldLines` lets the host detect a file that has changed. */
export type SourceChange = { startLine: number; oldLines: string[]; newLines: string[] };

/** Splits the way markdown-it does, so line numbers agree. */
export function splitLines(text: string): string[] {
  return text.split(/\r\n?|\n/);
}

/** The change that gives `block` new content, or null if it cannot be located. */
export function changeBlock(lines: string[], block: EditableBlock, content: string): SourceChange | null {
  const oldLines = lines.slice(block.startLine, block.endLine);
  const newLines =
    block.kind === 'code'
      ? replaceCode(oldLines, block.content, content)
      : block.column !== undefined
        ? replaceCell(oldLines, block.column, block.content, content)
        : replaceText(oldLines, block.content, content);
  return newLines && { startLine: block.startLine, oldLines, newLines };
}

export function applyChange(lines: string[], change: SourceChange): string[] {
  return [
    ...lines.slice(0, change.startLine),
    ...change.newLines,
    ...lines.slice(change.startLine + change.oldLines.length)
  ];
}

/** The same indentation and quote marks, with any list marker blanked out. */
function continuation(prefix: string): string {
  return prefix.replace(/[^>\s]/g, ' ');
}

function replaceText(lines: string[], oldContent: string, newContent: string): string[] | null {
  const oldText = oldContent.split('\n');
  const prefixes: string[] = [];
  let suffix = '';

  for (const [i, text] of oldText.entries()) {
    const at = lines[i]?.lastIndexOf(text) ?? -1;
    if (at < 0) {
      return null;
    }
    prefixes.push(lines[i].slice(0, at));
    suffix = lines[i].slice(at + text.length);
    // Only trailing space or a heading's closing `#`s may follow the text.
    if (!/^\s*(?:\s#+\s*)?$/.test(suffix)) {
      return null;
    }
  }

  const newText = newContent.split('\n');
  return [
    ...newText.map(
      (text, i) =>
        (prefixes[i] ?? continuation(prefixes[0])) + text + (i === newText.length - 1 ? suffix : '')
    ),
    // A setext heading's underline.
    ...lines.slice(oldText.length)
  ];
}

function replaceCell(lines: string[], column: number, oldContent: string, newContent: string): string[] | null {
  const line = lines[0] ?? '';
  const prefix = /^(?:[ \t]|>|(?:[-*+]|\d{1,9}[.)])[ \t]+)*/.exec(line)![0];

  // Same rule as markdown-it: a pipe right after a backslash does not split.
  const cells = line.slice(prefix.length).split(/(?<!\\)\|/);
  const index = column + (cells[0].trim() === '' ? 1 : 0);
  const cell = cells[index];
  if (cell === undefined || cell.trim().replace(/\\\|/g, '|') !== oldContent) {
    return null;
  }

  const text = newContent.replace(/\|/g, '\\|');
  const [, before, after] = /^(\s*).*?(\s*)$/.exec(cell)!;
  cells[index] = oldContent ? before + text + after : ` ${text} `;
  return [prefix + cells.join('|')];
}

function replaceCode(lines: string[], oldContent: string, newContent: string): string[] | null {
  const fence = /^(.*?)(?:`{3,}|~{3,})/.exec(lines[0] ?? '');
  if (!fence) {
    return null;
  }
  const prefix = continuation(fence[1]);
  const before = codeLines(oldContent);
  const after = codeLines(newContent);

  // Leave untouched lines exactly as they are in the file.
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) {
    head++;
  }
  let tail = 0;
  while (
    tail < before.length - head &&
    tail < after.length - head &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  ) {
    tail++;
  }

  return [
    ...lines.slice(0, 1 + head),
    ...after.slice(head, after.length - tail).map(text => (text ? prefix + text : prefix.trimEnd())),
    ...lines.slice(1 + before.length - tail)
  ];
}

/** Lines of a fence body, whose content always ends in a newline unless empty. */
function codeLines(content: string): string[] {
  return content === '' ? [] : content.replace(/\n$/, '').split('\n');
}
