import { rgbToHex } from '@mui/material/styles/index.js';

/** `:where(…)`, one level of parentheses inside it. */
const WHERE = /:where\(((?:[^()]|\([^()]*\))*)\)/g;

const matches = (element: Element, selector: string): boolean => {
  try {
    return element.matches(selector.replace(WHERE, '$1')); // jsdom never matches a `:not()` inside a `:where()`
  } catch {
    return false; // a vendor's own pseudo-element, which jsdom refuses
  }
};

/**
 * The `color` a browser draws `element` in, as hex: of the rules that match it, the heaviest (classes, then elements;
 * `:where()` weighs nothing), the last of equals. jsdom's `getComputedStyle` takes the last of all, whatever it names.
 */
export function drawnColor(element: Element, property: 'color' | 'background-color' | 'border-color' = 'color'): string {
  const weight = (selector: string): number => {
    const counted = selector.replace(WHERE, '');
    return (counted.match(/\./g)?.length ?? 0) * 100 + (counted.match(/(?<![\w.#:-])[a-z]/gi)?.length ?? 0);
  };
  const { value } = Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => 'selectorText' in rule)
    // Every theme a test file drew is still in the page: only the rules that name a class of this element are worth matching.
    .filter(({ selectorText }) => [...element.classList].some((name) => selectorText.includes(name)))
    .flatMap(({ selectorText, style }) =>
      selectorText.split(/,(?![^(]*\))/).map((selector) => ({ selector: selector.trim(), value: style.getPropertyValue(property) })),
    )
    .filter((rule) => rule.value !== '' && matches(element, rule.selector))
    .reduce((won, rule) => (weight(rule.selector) >= weight(won.selector) ? rule : won));
  // `color: currentColor`, which MUI writes on the `<input>`, is the parent's colour.
  if (property === 'color' && /^currentcolor$/i.test(value) && element.parentElement) return drawnColor(element.parentElement);
  return rgbToHex(value).toLowerCase();
}
