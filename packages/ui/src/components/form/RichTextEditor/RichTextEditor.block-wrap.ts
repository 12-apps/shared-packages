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
const blockOf = (node: Node, editor: HTMLElement | null): Node | null => {
  const block = node.parentElement?.closest(BLOCK_CONTENT) ?? null;
  return block && (!editor || editor.contains(block)) ? block : editor;
};

// The selected text cut out as whole nodes, in order, grouped by the block each
// belongs to: a new group starts whenever the block changes.
const piecesByBlock = (range: globalThis.Range, editor: HTMLElement | null): Text[][] => {
  const pieces = coveredText(range).map(({ node, start, end }) => {
    if (end < node.length) node.splitText(end);
    return start > 0 ? node.splitText(start) : node;
  });
  const groups: Text[][] = [];
  let current: Node | null | undefined;
  pieces.forEach((piece) => {
    const block = blockOf(piece, editor);
    const group = block === current ? groups.at(-1) : undefined;
    current = block;
    if (group) group.push(piece);
    else groups.push([piece]);
  });
  return groups;
};

// Between blocks, the whitespace of pretty-printed html is no line of text:
// across blocks it gets no element, which would sit loose beside the blocks.
// A selection of nothing else keeps its one group.
const withoutWhitespaceBlocks = (groups: Text[][]): Text[][] => {
  if (groups.length < 2) return groups;
  const kept = groups.filter((group) => group.some((piece) => piece.data.trim() !== ''));
  return kept.length > 0 ? kept : groups;
};

type Ends = { first: Node; last: Node };

// Wraps one block's run of text, unless it is all in the format already.
const wrapGroup = (group: Text[], wrapper: HTMLElement, editor: HTMLElement | null): Ends | null => {
  const first = group[0];
  const last = group.at(-1);
  if (!first || !last) return null;
  // A part that is already in the format stays as it is, never nested.
  const tagName = wrapper.tagName.toLowerCase();
  if (group.every((piece) => closestFormat(piece, tagName, editor))) return { first, last };

  const run = document.createRange();
  run.setStartBefore(first);
  run.setEndAfter(last);
  const wrapped = wrapRun(run, wrapper.cloneNode(false) as HTMLElement);
  return { first: wrapped, last: wrapped };
};

export const wrapEachBlock = (
  range: globalThis.Range,
  wrapper: HTMLElement,
  editor: HTMLElement | null,
): Ends => {
  const parts = withoutWhitespaceBlocks(piecesByBlock(range, editor))
    .map((group) => wrapGroup(group, wrapper, editor))
    .filter((part): part is Ends => part != null);
  const first = parts[0]?.first ?? range.startContainer;
  const last = parts.at(-1)?.last ?? range.endContainer;
  return { first, last };
};
