import { rgbToHex } from '@mui/material/styles/index.js';

const matches = (element: Element, selector: string): boolean => {
  try {
    return element.matches(selector);
  } catch {
    return false; // a vendor's own pseudo-element, which jsdom refuses
  }
};

/**
 * The `color` a browser draws `element` in, as hex: of the rules that match it, the one naming the most classes, the
 * last of equals. jsdom's `getComputedStyle` takes the last of all, whatever it names.
 */
export function drawnColor(element: Element, property: 'color' | 'background-color' | 'border-color' = 'color'): string {
  const classes = (selector: string): number => selector.match(/\./g)?.length ?? 0;
  const { value } = Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => 'selectorText' in rule)
    // Every theme a test file drew is still in the page: only the rules that name a class of this element are worth matching.
    .filter(({ selectorText }) => [...element.classList].some((name) => selectorText.includes(name)))
    .flatMap(({ selectorText, style }) =>
      selectorText.split(/,(?![^(]*\))/).map((selector) => ({ selector: selector.trim(), value: style.getPropertyValue(property) })),
    )
    .filter((rule) => rule.value !== '' && matches(element, rule.selector))
    .reduce((won, rule) => (classes(rule.selector) >= classes(won.selector) ? rule : won));
  return rgbToHex(value).toLowerCase();
}
