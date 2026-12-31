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
 * What a browser takes for `property` on `element`: of the rules that match it, the heaviest (classes and attributes, then elements;
 * `:where()` weighs nothing), the last of equals. jsdom's `getComputedStyle` takes the last of all, whatever it names.
 */
export function drawnValue(element: Element, property: string): string | undefined {
  const weight = (selector: string): number => {
    const counted = selector.replace(WHERE, '');
    return (counted.match(/[.[]/g)?.length ?? 0) * 100 + (counted.match(/(?<![\w.#:-])[a-z]/gi)?.length ?? 0);
  };
  return Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => 'selectorText' in rule)
    // Every theme a test file drew is still in the page: only the rules that name the tag, a class or a mark of this element are worth matching.
    .filter(({ selectorText }) => [element.tagName.toLowerCase(), ...element.classList, ...(Object.keys(element instanceof HTMLElement ? element.dataset : {}).length ? ['[data-'] : [])].some((name) => selectorText.includes(name)))
    .flatMap(({ selectorText, style }) =>
      selectorText.split(/,(?![^(]*\))/).map((selector) => ({ selector: selector.trim(), value: style.getPropertyValue(property) })),
    )
    .filter((rule) => rule.value !== '' && matches(element, rule.selector))
    .reduce<{ selector: string; value: string } | undefined>((best, rule) => (!best || weight(rule.selector) >= weight(best.selector) ? rule : best), undefined)?.value;
}

/** The `color` a browser draws `element` in, as hex. */
export function drawnColor(element: Element, property: 'color' | 'background-color' | 'border-color' = 'color'): string {
  const won = drawnValue(element, property);
  // The parent's colour: no rule names one, or it is `currentColor`, which MUI writes on the `<input>`.
  if (property === 'color' && /^(currentcolor|inherit)?$/i.test(won ?? '') && element.parentElement) return drawnColor(element.parentElement);
  if (won === undefined) throw new Error(`no rule writes the ${property} of <${element.tagName.toLowerCase()} class="${element.className}">`);
  return rgbToHex(won).toLowerCase();
}
