/**
 * Fold arrows for sections, tables and top-level lists in the preview.
 *
 * Folded content is marked `md-fold-hidden`, which collapses its height but
 * keeps its width: draw.io renders nothing when measured inside `display: none`.
 */
import { escapeHtml } from './textUtils';

const HIDDEN = 'md-fold-hidden';
const FOOTNOTES = '.footnotes, .footnotes-sep';

/**
 * Adds the arrows and applies the folds already in `folded`, which is updated
 * as the user toggles. Keys come from heading ids and positions within a
 * section, so they survive edits elsewhere in the document.
 */
export function decorateFolds(root: HTMLElement, folded: Set<string>): void {
  let section = '';
  const counts = new Map<string, number>();

  root.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6, .md-table-wrap, ul, ol').forEach(element => {
    if (headingLevel(element)) {
      section = element.id || section;
      if (element.id && !element.closest('li') && hasSectionContent(element)) {
        addSectionToggle(element, `section:${element.id}`, folded);
      }
      return;
    }

    const isTable = element.classList.contains('md-table-wrap');
    if (!isTable && element.parentElement?.closest(`li, table, ${FOOTNOTES}`)) {
      return;
    }
    const prefix = `${isTable ? 'table' : 'list'}:${section}`;
    const index = counts.get(prefix) ?? 0;
    counts.set(prefix, index + 1);
    addBlockToggle(element, isTable ? tableLabel(element) : listLabel(element), `${prefix}:${index}`, folded);
  });

  new Set(Array.from(root.querySelectorAll('.md-fold-heading'), heading => heading.parentElement!)).forEach(
    applySectionFolds
  );
}

/** Unfolds whatever hides `target`, so it can be scrolled to. */
export function revealFolded(target: Element): void {
  for (let hidden = target.closest(`.${HIDDEN}`); hidden; hidden = target.closest(`.${HIDDEN}`)) {
    // The owner is the block's own wrapper or the nearest visible heading above.
    let owner: Element | null = hidden.parentElement;
    if (!owner?.classList.contains('md-fold')) {
      owner = hidden.previousElementSibling;
      while (owner?.classList.contains(HIDDEN)) {
        owner = owner.previousElementSibling;
      }
    }
    const toggle = owner?.querySelector<HTMLButtonElement>(':scope > .md-fold-toggle[aria-expanded="false"]');
    if (!toggle) {
      return;
    }
    toggle.click();
  }
}

/** 1-6 for a heading, otherwise 0. */
function headingLevel(element: Element): number {
  return Number(/^H([1-6])$/.exec(element.tagName)?.[1] ?? 0);
}

/** False when the heading is directly followed by a peer, a parent or nothing. */
function hasSectionContent(heading: Element): boolean {
  const next = heading.nextElementSibling;
  if (!next || next.matches(FOOTNOTES)) {
    return false;
  }
  const level = headingLevel(next);
  return level === 0 || level > headingLevel(heading);
}

function addSectionToggle(heading: HTMLElement, key: string, folded: Set<string>): void {
  const name = heading.querySelector('.md-heading-anchor')
    ? heading.textContent?.replace(/#$/, '')
    : heading.textContent;
  heading.classList.add('md-fold-heading');
  heading.prepend(
    buildToggle(`section ${name}`, key, folded, () => applySectionFolds(heading.parentElement!))
  );
}

/** Wraps a table or list so its arrow and folded label have somewhere to sit. */
function addBlockToggle(block: HTMLElement, label: string, key: string, folded: Set<string>): void {
  const wrap = document.createElement('div');
  wrap.className = 'md-fold';
  block.replaceWith(wrap);

  const apply = (): void => {
    block.classList.toggle(HIDDEN, folded.has(key));
  };
  const toggle = buildToggle(label, key, folded, apply);
  toggle.innerHTML = `<span class="md-fold-label">${escapeHtml(label)}</span>`;
  wrap.append(toggle, block);
  apply();
}

function buildToggle(name: string, key: string, folded: Set<string>, apply: () => void): HTMLButtonElement {
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'md-fold-toggle';
  toggle.setAttribute('aria-label', `Toggle ${name}`);

  const sync = (): void => {
    toggle.setAttribute('aria-expanded', String(!folded.has(key)));
    toggle.title = folded.has(key) ? 'Expand' : 'Collapse';
  };
  toggle.addEventListener('click', () => {
    if (!folded.delete(key)) {
      folded.add(key);
    }
    sync();
    apply();
  });
  sync();
  return toggle;
}

/**
 * Hides everything between each folded heading and the next heading of the same
 * or a higher level. Footnotes belong to the document, so they stay visible.
 */
function applySectionFolds(parent: Element): void {
  let foldedLevel = 0;
  for (const child of Array.from(parent.children)) {
    const level = headingLevel(child);
    if ((level && level <= foldedLevel) || child.matches(FOOTNOTES)) {
      foldedLevel = 0;
    }
    child.classList.toggle(HIDDEN, foldedLevel > 0);
    if (!foldedLevel && level && child.querySelector(':scope > .md-fold-toggle[aria-expanded="false"]')) {
      foldedLevel = level;
    }
  }
}

function tableLabel(wrap: HTMLElement): string {
  const table = wrap.querySelector('table');
  return `Table · ${count(table?.tBodies[0]?.rows.length ?? 0, 'row')}, ${count(table?.rows[0]?.cells.length ?? 0, 'column')}`;
}

function listLabel(list: HTMLElement): string {
  return `List · ${count(list.querySelectorAll(':scope > li').length, 'item')}`;
}

function count(value: number, noun: string): string {
  return `${value} ${noun}${value === 1 ? '' : 's'}`;
}
