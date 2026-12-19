/**
 * Double-click editing of the rendered text.
 *
 * The block is edited in place as formatted text and then written back to the
 * Markdown source. Nothing is reported to the host until re-rendering the whole
 * document with the change shows exactly what the user sees, and shows every
 * other block unchanged.
 */
import { ATOM, prepareInline, sameUnits, sourceCandidates, toUnits, type Unit } from './inlineMarkdown';
import { renderMarkdown, type MarkdownDocument } from './markdownCore';
import { applyChange, changeBlock, splitLines, type EditableBlock, type SourceChange } from './sourceEdit';

export type EditOptions = {
  markdown: string;
  resolveResourceUri?: (src: string) => string | undefined;
  /** Saves an edit. Editing is off unless this is provided. */
  onEdit?: (change: SourceChange) => void;
  /** Told why an edit could not be saved; the block stays open for another try. */
  onEditRejected?: (reason: string) => void;
  /** Called when a block stops being edited, whether or not it was saved. */
  onEditEnd?: () => void;
};

type Session = { element: HTMLElement; cancel: () => void };
let active: Session | null = null;

/** True while a block is open; re-rendering now would lose what was typed. */
export function isEditing(): boolean {
  return active !== null && active.element.isConnected;
}

/** Closes the open block without saving. */
export function cancelEdit(): void {
  active?.cancel();
}

/** Opens a block for editing when it is double-clicked. */
export function wireEditing(root: HTMLElement, doc: MarkdownDocument, options: EditOptions): void {
  if (!options.onEdit) {
    return;
  }
  root.addEventListener('dblclick', event => {
    const target = event.target as Element;
    if (isEditing() || target.closest('button, input, a, .md-zoomable')) {
      return;
    }
    const element = target.closest<HTMLElement>('[data-edit]');
    const index = Number(element?.dataset.edit);
    const block = doc.blocks[index];
    if (!element || !block) {
      return;
    }
    if (block.kind === 'code') {
      const code = element.querySelector<HTMLElement>('pre > code');
      if (code) {
        editCode(code, index, block, doc, options, event);
      }
    } else {
      editText(element, index, block, doc, options, event);
    }
  });
}

/** The block's element as rendered, before the preview decorated it. */
function pristine(doc: MarkdownDocument, index: number): HTMLElement | null {
  const template = document.createElement('template');
  template.innerHTML = doc.html;
  return template.content.querySelector<HTMLElement>(`[data-edit="${index}"]`);
}

function editText(
  element: HTMLElement,
  index: number,
  block: EditableBlock,
  doc: MarkdownDocument,
  options: EditOptions,
  event: MouseEvent
): void {
  const singleLine = block.column !== undefined || /^h\d$/.test(block.kind);
  const original = pristine(doc, index);
  if (!original) {
    return;
  }
  const atoms = prepareInline(original);
  const before = toUnits(original, atoms, singleLine);

  // Edit the plain rendering: heading arrows and the like are not content.
  const saved = Array.from(element.childNodes);
  original.querySelectorAll('img').forEach(image => {
    const resolved = options.resolveResourceUri?.(image.getAttribute('src') ?? '');
    if (resolved && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(image.getAttribute('src') ?? '')) {
      image.src = resolved;
    }
  });
  original.querySelectorAll<HTMLElement>('[data-atom], input').forEach(atom => (atom.contentEditable = 'false'));
  element.replaceChildren(...Array.from(original.childNodes));

  open(element, 'true', event, options, () => element.replaceChildren(...saved), {
    multiline: !singleLine,
    save: () => {
      const after = toUnits(element, atoms, singleLine);
      if (sameUnits(before, after)) {
        return 'unchanged';
      }
      for (const candidate of sourceCandidates(block.content, before, after)) {
        const change = verify(candidate, index, block, doc, options, rendered => {
          const result = pristine(rendered, index);
          return result !== null && sameUnits(toUnits(result, prepareInline(result), singleLine), after);
        });
        if (change) {
          return change;
        }
      }
      return isBlank(after) && block.column === undefined
        ? 'The text cannot be left empty. To remove it, delete it in the Markdown file.'
        : 'This edit cannot be written as Markdown without changing something else.';
    }
  });
}

function isBlank(units: Unit[]): boolean {
  return units.length === 0 || units.every(u => u.md.startsWith(ATOM) && u.md.includes('footnote-backref'));
}

function editCode(
  element: HTMLElement,
  index: number,
  block: EditableBlock,
  doc: MarkdownDocument,
  options: EditOptions,
  event: MouseEvent
): void {
  const saved = Array.from(element.childNodes);
  const trailing = /\n*$/.exec(block.content)![0];
  const body = block.content.slice(0, block.content.length - trailing.length);
  element.textContent = body;

  open(element, 'plaintext-only', event, options, () => element.replaceChildren(...saved), {
    multiline: true,
    isCode: true,
    save: () => {
      const text = (element.textContent ?? '').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
      if (text === body) {
        return 'unchanged';
      }
      const content = text === '' ? '' : text + (trailing || '\n');
      return (
        verify(content, index, block, doc, options, rendered => rendered.blocks[index].content === content) ??
        'This edit would end the code block early or change something else.'
      );
    }
  });
}

/** Builds the change for `content` and checks it by rendering the whole document. */
function verify(
  content: string,
  index: number,
  block: EditableBlock,
  doc: MarkdownDocument,
  options: EditOptions,
  matches: (rendered: MarkdownDocument) => boolean
): SourceChange | null {
  const lines = splitLines(options.markdown);
  const change = changeBlock(lines, block, content);
  if (!change) {
    return null;
  }
  const rendered = renderMarkdown(applyChange(lines, change).join('\n'));
  const othersUnchanged =
    rendered.frontMatter === doc.frontMatter &&
    rendered.diagrams.length === doc.diagrams.length &&
    rendered.blocks.length === doc.blocks.length &&
    rendered.blocks.every(
      (other, i) => other.kind === doc.blocks[i].kind && (i === index || other.content === doc.blocks[i].content)
    );
  return othersUnchanged && matches(rendered) ? change : null;
}

type Editor = {
  multiline: boolean;
  isCode?: boolean;
  /** The change to save, `'unchanged'`, or the reason it cannot be saved. */
  save: () => SourceChange | string;
};

/** Makes `element` editable until the edit is saved or cancelled. */
function open(
  element: HTMLElement,
  mode: string,
  event: MouseEvent,
  options: EditOptions,
  restore: () => void,
  editor: Editor
): void {
  const listeners = new AbortController();
  const { signal } = listeners;

  const close = (): void => {
    // First, because changing the DOM below can fire `blur`.
    active = null;
    listeners.abort();
    element.removeAttribute('contenteditable');
    element.classList.remove('md-editing', 'has-edit-error');
  };
  const cancel = (): void => {
    close();
    restore();
    options.onEditEnd?.();
  };
  const commit = (): void => {
    const result = editor.save();
    if (result === 'unchanged') {
      cancel();
    } else if (typeof result === 'string') {
      element.classList.add('has-edit-error');
      options.onEditRejected?.(result);
    } else {
      close();
      element.blur();
      options.onEdit?.(result);
      options.onEditEnd?.();
    }
  };

  element.addEventListener('blur', commit, { signal });
  element.addEventListener(
    'keydown',
    e => {
      const command = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (e.isComposing) {
        return; // Enter and Escape belong to the input method.
      }
      if (key === 'escape') {
        cancel();
      } else if (key === 'enter' ? command || (!editor.isCode && !e.shiftKey) : command && key === 's') {
        commit();
      } else if (key === 'enter' && !editor.multiline) {
        // Headings and table cells are a single line of Markdown.
      } else if (command && !editor.isCode && (key === 'b' || key === 'i')) {
        document.execCommand(key === 'b' ? 'bold' : 'italic');
      } else {
        return;
      }
      // Also keeps VS Code from running its own shortcut for the key.
      e.preventDefault();
      e.stopPropagation();
    },
    { signal }
  );
  element.addEventListener(
    'paste',
    e => {
      e.preventDefault();
      const text = e.clipboardData?.getData('text/plain') ?? '';
      document.execCommand('insertText', false, editor.isCode ? text : text.replace(/\s*[\r\n]+\s*/g, ' '));
    },
    { signal }
  );
  element.addEventListener('drop', e => e.preventDefault(), { signal });

  active = { element, cancel };
  element.setAttribute('contenteditable', mode);
  element.classList.add('md-editing');
  element.focus();

  // The double-click selected nodes that have just been replaced.
  const caret = document.caretRangeFromPoint?.(event.clientX, event.clientY);
  if (caret && element.contains(caret.startContainer)) {
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(caret);
  }
}
