import { hexToRgb } from '../tokens/color';

/**
 * The strings of a native tree that sit outside any `Text`. React Native
 * refuses them; react-native-web draws them in the View's own `div`, so finding
 * the words on screen proves nothing. It marks a `Text` with a `css-text-` class.
 */
export function textOutsideText(root: Element): string[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const bare: string[] = [];
  while (walker.nextNode()) {
    const { parentElement, textContent } = walker.currentNode;
    if (!parentElement?.className.includes('css-text-')) bare.push(textContent ?? '');
  }
  return bare;
}

/**
 * The `Text` whose own words are `words`, or `null` when they sit outside one —
 * what a slot's text child is checked with: it must exist, and draw in the slot's style.
 */
export function textRun(root: Element, words: string): HTMLElement | null {
  const texts = Array.from(root.querySelectorAll<HTMLElement>('[class*="css-text-"]'));
  return texts.find((text) => text.textContent === words) ?? null;
}

/** The parts of a run's drawn style a slot sets: what two runs are compared on. */
export function runLook(text: HTMLElement | null): Record<string, string> | null {
  if (text === null) return null;
  const { color, fontSize, fontWeight, lineHeight, fontFamily } = getComputedStyle(text);
  return { color, fontSize, fontWeight, lineHeight, fontFamily };
}

/** A palette colour as the DOM writes it in a resolved style (`#rrggbb` becomes `rgb(…)`). */
export function drawnColour(color: string): string {
  return color.startsWith('#') ? hexToRgb(color) : color;
}
