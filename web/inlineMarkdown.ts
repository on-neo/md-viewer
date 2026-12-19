/**
 * Turns edited inline HTML back into Markdown.
 *
 * HTML does not say how it was written (`*a*` or `_a_`, inline or reference
 * link), so the result is never generated from scratch when that can be
 * avoided: `sourceCandidates` transplants only the changed part into the
 * original source. Candidates are guesses; the caller must render each one and
 * compare it with `toUnits` before using it.
 */

/** A piece of inline content: one character, a formatting mark, or an atom. */
export type Unit = {
  /** Canonical, fully escaped Markdown. Units are equal when this is. */
  md: string;
  /** The same with only inline syntax escaped, and with nothing escaped. */
  light: string;
  raw: string;
  /** Other ways the original source may spell it. */
  alternatives: string[];
  /** Identifies an opening or closing mark, e.g. `+**` and `-**`. */
  mark?: string;
};

/**
 * Wraps content that Markdown source cannot be derived from. A candidate that
 * still contains it must be rejected.
 */
export const ATOM = '\uE000';

const MARKS: Record<string, [string, string[]]> = {
  STRONG: ['**', ['__', '<strong>', '</strong>', '<b>', '</b>']],
  B: ['**', ['__', '<strong>', '</strong>', '<b>', '</b>']],
  EM: ['*', ['_', '<em>', '</em>', '<i>', '</i>']],
  I: ['*', ['_', '<em>', '</em>', '<i>', '</i>']],
  S: ['~~', []],
  DEL: ['~~', []]
};
const EDITABLE_TAGS = new Set([...Object.keys(MARKS), 'A', 'CODE', 'BR']);

/**
 * Marks the parts of freshly rendered inline HTML that are handled whole
 * (images, footnote references, raw HTML) and the links that show their own
 * address. Returns the atoms' HTML, indexed by `data-atom`.
 */
export function prepareInline(root: Element): string[] {
  const atoms: string[] = [];
  const visit = (parent: Element): void => {
    for (const child of Array.from(parent.children)) {
      if (child.tagName === 'A' && isAutolink(child)) {
        child.setAttribute('data-auto', '');
      }
      if (EDITABLE_TAGS.has(child.tagName) && !child.matches('.footnote-backref')) {
        visit(child);
      } else if (!child.matches('.task-list-item-checkbox')) {
        const html = child.outerHTML;
        child.setAttribute('data-atom', String(atoms.push(html) - 1));
      }
    }
  };
  visit(root);
  return atoms;
}

function isAutolink(link: Element): boolean {
  const bare = (url: string): string => {
    try {
      return decodeURI(url).replace(/^(?:https?:\/\/|mailto:)/i, '').replace(/\/$/, '');
    } catch {
      return url;
    }
  };
  return bare(link.getAttribute('href') ?? '') === bare(link.textContent ?? '');
}

function unit(md: string, alternatives: string[] = [], mark?: string): Unit {
  return { md, light: md, raw: md, alternatives, mark };
}

function character(char: string): Unit {
  return {
    md: /[\\`*_[\]<>~&|#+\-=.:)!]/.test(char) ? `\\${char}` : char,
    light: /[\\`*_[\]<~&|]/.test(char) ? `\\${char}` : char,
    raw: char,
    alternatives: [`\\${char}`]
  };
}

/** Flattens prepared or edited inline HTML into units, with whitespace collapsed. */
export function toUnits(root: Element, atoms: string[], singleLine: boolean): Unit[] {
  const units: Unit[] = [];

  const text = (value: string, literal: boolean): void => {
    for (const char of value) {
      if (/\s/.test(char)) {
        units.push(unit(' ', ['\n']));
      } else {
        units.push(literal ? unit(char) : character(char));
      }
    }
  };

  const visit = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      text(node.nodeValue ?? '', false);
      return;
    }
    if (!(node instanceof Element) || node.matches('.task-list-item-checkbox')) {
      return;
    }

    const atom = node.getAttribute('data-atom');
    if (atom !== null) {
      units.push(unit(`${ATOM}${atoms[Number(atom)] ?? ''}${ATOM}`));
      return;
    }
    if (node.tagName === 'BR') {
      const html = ['<br>', '<br/>', '<br />'];
      units.push(singleLine ? unit('<br>', html, 'br') : unit('\\\n', ['  \n', ...html], 'br'));
      return;
    }
    if (node.tagName === 'CODE') {
      const value = node.textContent ?? '';
      if (value.trim()) {
        const longest = Math.max(0, ...(value.match(/`+/g) ?? []).map(run => run.length));
        const fence = '`'.repeat(longest + 1);
        units.push(unit(longest ? `${fence} ` : fence, [], '+`'));
        text(value, true);
        units.push(unit(longest ? ` ${fence}` : fence, [], '-`'));
      }
      return;
    }

    const mark = MARKS[node.tagName];
    const isLink = node.tagName === 'A' && !node.hasAttribute('data-auto');
    if (mark) {
      units.push(unit(mark[0], mark[1], `+${mark[0]}`));
    } else if (isLink) {
      units.push(unit('[', [], '+['));
    }
    node.childNodes.forEach(visit);
    if (mark) {
      units.push(unit(mark[0], mark[1], `-${mark[0]}`));
    } else if (isLink) {
      units.push(unit(linkEnd(node), [], '-['));
    }
  };

  root.childNodes.forEach(visit);
  return normalize(units);
}

function linkEnd(link: Element): string {
  const href = link.getAttribute('href') ?? '';
  const title = link.getAttribute('title');
  const target = /[()\s]/.test(href) || href === '' ? `<${href}>` : href;
  return `](${target}${title ? ` "${title.replace(/["\\]/g, '\\$&')}"` : ''})`;
}

/**
 * Removes what Markdown cannot express: spaces just inside formatting marks,
 * empty or back-to-back marks, and spaces or breaks at the ends.
 */
function normalize(input: Unit[]): Unit[] {
  const out: Unit[] = [];
  const isSpace = (u?: Unit): boolean => u?.md === ' ';
  const opens = (u?: Unit): boolean => Boolean(u?.mark?.startsWith('+'));
  const closes = (u?: Unit): boolean => Boolean(u?.mark?.startsWith('-'));
  const pairs = (a: Unit, b: Unit): boolean =>
    a.mark !== undefined && a.mark !== b.mark && a.mark.slice(1) === b.mark?.slice(1);

  const push = (next: Unit): void => {
    const last = out[out.length - 1];
    if (isSpace(next)) {
      if (!last || isSpace(last) || last.mark === 'br') {
        return;
      }
      if (opens(last) && last.mark !== '+`') {
        out.pop();
        push(next);
        push(last);
        return;
      }
    } else if (next.mark === 'br' && isSpace(last)) {
      out.pop();
    } else if (closes(next) && next.mark !== '-`' && isSpace(last)) {
      out.pop();
      push(next);
      push(last);
      return;
    } else if (last && pairs(last, next) && (opens(last) || !/[`[]/.test(next.mark!))) {
      out.pop();
      return;
    }
    out.push(next);
  };
  input.forEach(push);

  while (out.length && (isSpace(out[out.length - 1]) || out[out.length - 1].mark === 'br')) {
    out.pop();
  }
  return out;
}

export function sameUnits(a: Unit[], b: Unit[]): boolean {
  return a.length === b.length && a.every((u, i) => u.md === b[i].md);
}

/** Possible sources for `after`, given that `source` renders as `before`; best first. */
export function sourceCandidates(source: string, before: Unit[], after: Unit[]): string[] {
  let head = 0;
  while (head < before.length && head < after.length && before[head].md === after[head].md) {
    head++;
  }
  let tail = 0;
  while (
    tail < before.length - head &&
    tail < after.length - head &&
    before[before.length - 1 - tail].md === after[after.length - 1 - tail].md
  ) {
    tail++;
  }

  const spellings = (units: Unit[]): string[] => [
    units.map(u => u.raw).join(''),
    units.map(u => u.light).join(''),
    units.map(u => u.md).join('')
  ];
  const candidates: string[] = [];

  const spans = align(source, before);
  if (spans) {
    const inserted = spellings(after.slice(head, after.length - tail));
    const end = before.length - tail;
    const endBefore = (index: number): number => spans.slice(0, index).reverse().find(Boolean)?.[1] ?? 0;
    const startAfter = (index: number): number => spans.slice(index).find(Boolean)?.[0] ?? source.length;

    for (const [from, to] of [
      [endBefore(head), endBefore(end)],
      [startAfter(head), startAfter(end)],
      [endBefore(head), startAfter(end)],
      [startAfter(head), endBefore(end)]
    ]) {
      if (from <= to) {
        candidates.push(...inserted.map(text => source.slice(0, from) + text + source.slice(to)));
      }
    }
  }

  candidates.push(...spellings(after));
  return [...new Set(candidates)].filter(candidate => !candidate.includes(ATOM));
}

/** Largest alignment table to build; beyond it the whole block is rewritten. */
const MAX_CELLS = 20_000_000;

/**
 * Where each unit sits in the source, by longest common subsequence. Units
 * spelled in an unexpected way have no position.
 */
function align(source: string, units: Unit[]): Array<[number, number] | undefined> | null {
  const width = source.length + 1;
  if (width * (units.length + 1) > MAX_CELLS) {
    return null;
  }

  const spellings = units.map(u => [...new Set([u.md, u.raw, ...u.alternatives])]);
  const score = new Int32Array(width * (units.length + 1));
  const matchAt = (i: number, j: number): number => {
    let best = 0;
    for (const text of spellings[i]) {
      if (source.startsWith(text, j) && (!best || score[(i + 1) * width + j + text.length] + text.length > score[(i + 1) * width + j + best] + best)) {
        best = text.length;
      }
    }
    return best;
  };

  for (let i = units.length - 1; i >= 0; i--) {
    for (let j = source.length; j >= 0; j--) {
      const length = matchAt(i, j);
      score[i * width + j] = Math.max(
        score[(i + 1) * width + j],
        j < source.length ? score[i * width + j + 1] : 0,
        length ? score[(i + 1) * width + j + length] + length : 0
      );
    }
  }

  const spans: Array<[number, number] | undefined> = new Array(units.length).fill(undefined);
  for (let i = 0, j = 0; i < units.length && j <= source.length; ) {
    const length = matchAt(i, j);
    const here = score[i * width + j];
    if (length && score[(i + 1) * width + j + length] + length === here) {
      spans[i] = [j, j + length];
      i++;
      j += length;
    } else if (score[(i + 1) * width + j] === here) {
      i++;
    } else {
      j++;
    }
  }
  return spans;
}
