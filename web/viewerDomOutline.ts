// Adapted from JSON Schema Viewer (https://github.com/miman/json-schema-viewer), Apache-2.0.
// Modified to display Markdown; see THIRD_PARTY_NOTICES.md.
/**
 * "Outline" view: the document's headings as a left-to-right node graph.
 *
 * Adapted from the JSON viewer's tree view — same columns, same curved SVG
 * connectors, same ⊕/⊖ expanders — but a column is a level of heading nesting
 * instead of a level of JSON nesting.
 */
import type { OutlineNode } from './markdownCore';
import { escapeHtml, truncate } from './textUtils';
import type { MarkdownRenderOptions } from './viewerDomPreview';

type OutlineState = {
  expandedNodes: Set<string>;
  nodeElements: Map<string, HTMLElement>;
};

type FlatNode = {
  /** Unique id built from child indexes, e.g. `root/2/0`; heading text may repeat. */
  id: string;
  parentId: string | null;
  node: OutlineNode | null;
  label: string;
};

const LABEL_LENGTH = 70;

export type OutlineViewOptions = MarkdownRenderOptions & {
  /** Called when a heading node is activated, to jump to it in the preview. */
  onSelectHeading?: (heading: OutlineNode) => void;
};

export function renderOutlineViewInto(
  container: HTMLElement,
  options: OutlineViewOptions,
  outline: OutlineNode[]
): void {
  container.classList.add('tree-view-wrapper');

  if (outline.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'md-empty';
    empty.textContent = 'This document has no headings.';
    container.appendChild(empty);
    return;
  }

  const treeContainer = document.createElement('div');
  treeContainer.className = 'tree-view-container';
  container.appendChild(treeContainer);

  const svgCanvas = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svgCanvas.setAttribute('class', 'tree-connectors');
  treeContainer.appendChild(svgCanvas);

  const nodesContainer = document.createElement('div');
  nodesContainer.className = 'tree-nodes-container';
  treeContainer.appendChild(nodesContainer);

  const state: OutlineState = {
    expandedNodes: new Set<string>(['root']),
    nodeElements: new Map<string, HTMLElement>()
  };

  // Everything down to the second level starts open, matching how a reader
  // usually wants to see a table of contents.
  outline.forEach((_, index) => state.expandedNodes.add(`root/${index}`));

  const root: FlatNode = {
    id: 'root',
    parentId: null,
    node: null,
    label: options.title || 'Document'
  };

  const update = (): void => {
    nodesContainer.innerHTML = '';
    state.nodeElements.clear();
    renderNode(nodesContainer, root, outline, 0, state, options, update);
    // Nodes must be laid out before their positions can be measured.
    requestAnimationFrame(() => drawConnectors(svgCanvas, state));
  };

  const redraw = (): void => drawConnectors(svgCanvas, state);
  window.addEventListener('resize', redraw);

  update();
}

function renderNode(
  container: HTMLElement,
  flat: FlatNode,
  children: OutlineNode[],
  depth: number,
  state: OutlineState,
  options: OutlineViewOptions,
  onToggle: () => void
): void {
  const column = getOrCreateColumn(container, depth);

  const nodeEl = document.createElement('div');
  nodeEl.className = flat.node ? 'tree-node' : 'tree-node tree-node-root';
  nodeEl.id = `node-${flat.id}`;
  if (flat.parentId) {
    nodeEl.dataset.parentId = flat.parentId;
  }

  const expandable = children.length > 0;
  const isExpanded = state.expandedNodes.has(flat.id);
  const heading = flat.node;
  if (heading) {
    nodeEl.dataset.sourceLine = String(heading.line);
  }

  const badge = heading ? `h${heading.level}` : `${countHeadings(children)} headings`;

  nodeEl.innerHTML = `
    <div class="tree-node-header">
      <div class="tree-node-title-row">
        <span class="property-name">${escapeHtml(truncate(flat.label, LABEL_LENGTH))}</span>
      </div>
      <span class="property-type type-h${heading ? heading.level : 0}">${escapeHtml(badge)}</span>
    </div>
    ${expandable
      ? `<button type="button" class="tree-node-toggle" aria-expanded="${isExpanded}" aria-label="${isExpanded ? 'Collapse' : 'Expand'} ${escapeHtml(flat.label)}">${isExpanded ? '−' : '+'}</button>`
      : ''}
  `;

  if (expandable) {
    nodeEl.querySelector('.tree-node-toggle')?.addEventListener('click', e => {
      e.stopPropagation();
      if (isExpanded) {
        collapseSubtree(state, flat.id);
      } else {
        state.expandedNodes.add(flat.id);
      }
      onToggle();
    });
  }

  if (heading) {
    nodeEl.classList.add('md-linkable');
    nodeEl.addEventListener('click', () => {
      if (options.activeLinkEnabled && options.onNavigateToSource) {
        options.onNavigateToSource(heading.line);
      }
      options.onSelectHeading?.(heading);
    });
  }

  column.appendChild(nodeEl);
  state.nodeElements.set(flat.id, nodeEl);

  if (!isExpanded || !expandable) {
    return;
  }

  children.forEach((child, index) => {
    renderNode(
      container,
      {
        id: `${flat.id}/${index}`,
        parentId: flat.id,
        node: child,
        label: child.text
      },
      child.children,
      depth + 1,
      state,
      options,
      onToggle
    );
  });
}

/** Total headings in a subtree, used for the root node's badge. */
function countHeadings(nodes: OutlineNode[]): number {
  return nodes.reduce((total, node) => total + 1 + countHeadings(node.children), 0);
}

/** Collapses a node and forgets the expansion state of everything below it. */
function collapseSubtree(state: OutlineState, nodeId: string): void {
  for (const id of Array.from(state.expandedNodes)) {
    if (id === nodeId || id.startsWith(`${nodeId}/`)) {
      state.expandedNodes.delete(id);
    }
  }
}

function getOrCreateColumn(container: HTMLElement, depth: number): HTMLElement {
  let column = container.querySelector(`.tree-column[data-depth="${depth}"]`) as HTMLElement | null;
  if (!column) {
    column = document.createElement('div');
    column.className = 'tree-column';
    column.setAttribute('data-depth', String(depth));
    container.appendChild(column);
  }
  return column;
}

function drawConnectors(svg: SVGSVGElement, state: OutlineState): void {
  svg.innerHTML = '';
  const parent = svg.parentElement;
  if (!parent) {
    return;
  }

  const containerRect = parent.getBoundingClientRect();
  svg.setAttribute('width', String(containerRect.width));
  svg.setAttribute('height', String(containerRect.height));

  state.nodeElements.forEach((el, id) => {
    const parentId = el.dataset.parentId;
    if (!parentId || id === 'root') {
      return;
    }
    const parentEl = state.nodeElements.get(parentId);
    if (parentEl) {
      drawCurve(svg, parentEl, el, containerRect);
    }
  });
}

function drawCurve(svg: SVGSVGElement, startEl: HTMLElement, endEl: HTMLElement, containerRect: DOMRect): void {
  const startRect = startEl.getBoundingClientRect();
  const endRect = endEl.getBoundingClientRect();

  const x1 = startRect.right - containerRect.left;
  const y1 = startRect.top + startRect.height / 2 - containerRect.top;
  const x2 = endRect.left - containerRect.left;
  const y2 = endRect.top + endRect.height / 2 - containerRect.top;
  const midX = (x1 + x2) / 2;

  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`);
  path.setAttribute('class', 'tree-connector-line');
  svg.appendChild(path);
}
