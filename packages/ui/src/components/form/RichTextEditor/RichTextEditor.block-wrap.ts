// Applying an inline format to a selection: inside one block the selected nodes
// go into one element; across blocks each block's own part goes into an element
// of its own, inside that block, so every block is kept.

import { closestFormat, coveredText, unwrapSameFormat } from './RichTextEditor.selection-formats';
import { hasContent, isInlineElement } from './RichTextEditor.nodes';

export const BLOCK_CONTENT = 'p, div, ul, ol, li, blockquote, pre, h1, h2, h3, h4, h5, h6';

// Puts everything `range` covers inside `wrapper`, which takes its place.
export const wrapRun = (range: globalThis.Range, wrapper: HTMLElement): HTMLElement => {
  const fragment = range.extractContents();
  unwrapSameFormat(fragment, wrapper.tagName.toLowerCase());
  wrapper.appendChild(fragment);
  range.insertNode(wrapper);
  // Extracting part of an element leaves an empty copy of it beside the cut.
  [wrapper.previousSibling, wrapper.nextSibling].forEach((side) => {
    if (isInlineElement(side) && !hasContent(side)) side.remove();
  });
  return wrapper;
};

// The block a line of text belongs to: the nearest block around it, or the
// editor itself for the loose text of a line the browser left unwrapped.
const blockOf = (node: Node, editor: HTMLElement | null): Node => {
  const block = node.parentElement?.closest(BLOCK_CONTENT) ?? null;
  return block && (!editor || editor.contains(block)) ? block : (editor ?? node.ownerDocument);
};

// The selected text cut out as whole nodes, in order, grouped by the block each
// belongs to: a new group starts whenever the block changes.
const piecesByBlock = (range: globalThis.Range, editor: HTMLElement | null): Text[][] => {
  const pieces = coveredText(range).map(({ node, start, end }) => {
    if (end < node.length) node.splitText(end);
    return start > 0 ? node.splitText(start) : node;
  });
  const groups: Text[][] = [];
  let current: Node | null = null;
  pieces.forEach((piece) => {
    const block = blockOf(piece, editor);
    if (block !== current) groups.push([]);
    current = block;
    groups[groups.length - 1].push(piece);
  });
  return groups;
};

export const wrapEachBlock = (
  range: globalThis.Range,
  wrapper: HTMLElement,
  editor: HTMLElement | null,
): { first: Node; last: Node } => {
  const tagName = wrapper.tagName.toLowerCase();
  const parts = piecesByBlock(range, editor).map((group) => {
    const ends = { first: group[0], last: group[group.length - 1] };
    // A part that is already in the format stays as it is, never nested.
    if (group.every((piece) => closestFormat(piece, tagName, editor))) return ends;
    const run = document.createRange();
    run.setStartBefore(ends.first);
    run.setEndAfter(ends.last);
    const wrapped = wrapRun(run, wrapper.cloneNode(false) as HTMLElement);
    return { first: wrapped, last: wrapped };
  });
  return { first: parts[0].first, last: parts[parts.length - 1].last };
};
