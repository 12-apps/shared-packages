/**
 * The lines a text element wrapped into, measured in the page: for each line,
 * the width of its words and the gap they leave on either side of the
 * element's box. Read from a DOM `Range` per word, so it answers the same
 * question on the web Storybook and on the native one (react-native-web
 * renders a `Text` as an element with the text node inside it).
 *
 * Words, not the whole text: react-native-web sets `white-space: pre-wrap`,
 * where the space a line breaks at stays at the line's end and hangs past it.
 * The browser aligns the glyphs without it, so measuring it would read a
 * centred line as off by one space.
 */
export interface LineBox {
  width: number;
  left: number;
  right: number;
}

function wordRects(element: HTMLElement): DOMRect[] {
  const document = element.ownerDocument;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const rects: DOMRect[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    // eslint-disable-next-line no-restricted-syntax -- bounded: the words of one story's text, each visited once
    for (const word of (node.textContent ?? '').matchAll(/\S+/g)) {
      const range = document.createRange();
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      rects.push(...Array.from(range.getClientRects()).filter((rect) => rect.width > 0));
    }
  }
  return rects;
}

export function lineBoxes(element: HTMLElement): LineBox[] {
  const box = element.getBoundingClientRect();
  const byLine = new Map<number, { left: number; right: number }>();
  for (const rect of wordRects(element)) {
    const key = Math.round(rect.top);
    const line = byLine.get(key);
    byLine.set(key, {
      left: Math.min(line?.left ?? rect.left, rect.left),
      right: Math.max(line?.right ?? rect.right, rect.right),
    });
  }
  return [...byLine.values()].map((line) => ({
    width: Math.round(line.right - line.left),
    left: Math.round(line.left - box.left),
    right: Math.round(box.right - line.right),
  }));
}
