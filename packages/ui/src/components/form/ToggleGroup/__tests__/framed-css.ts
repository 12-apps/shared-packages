/** The media query of a pointer that hovers. */
const HOVERS = /^\(hover:\s*hover\)$/;

/**
 * The declarations the page's style rules give an element in a state jsdom does
 * not compute (`:hover`, `:active`, a pseudo-element): the rules whose selector matches it
 * once that state is taken out, cascaded by specificity then order. A mouse is
 * assumed, so `@media (hover: hover)` rules count; `touch` leaves them out.
 */
export function ruleStyle(element: Element, state: '' | ':hover' | ':active' | '::before' | '::after' = '', touch = false): Record<string, string> {
  const found: { weight: number; style: CSSStyleDeclaration }[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    const rules = Array.from(sheet.cssRules).flatMap((rule) =>
      !touch && rule instanceof CSSMediaRule && HOVERS.test(rule.media.mediaText) ? Array.from(rule.cssRules) : [rule],
    );
    for (const rule of rules) {
      if (!(rule instanceof CSSStyleRule)) continue;
      for (const selector of rule.selectorText.split(',')) {
        const isPseudo = selector.includes('::');
        if (state.startsWith('::') ? !selector.includes(state) : isPseudo) continue;
        const whole = selector.replace(/::(before|after)/g, '');
        const bare = state.startsWith('::') || !state ? whole : whole.replaceAll(state, '');
        if (!bare.trim() || !element.matches(bare)) continue;
        found.push({ weight: (selector.match(/\.[\w-]+|\[[^\]]*\]|(?<!:):[\w-]+/g) ?? []).length, style: rule.style });
      }
    }
  }
  const result: Record<string, string> = {};
  for (const { style } of found.sort((a, b) => a.weight - b.weight)) {
    for (const property of Array.from(style)) result[property] = style.getPropertyValue(property);
    if (style.getPropertyValue('background')) {
      result.background = style.getPropertyValue('background');
      // The shorthand resets the longhand, which jsdom does not expand.
      result['background-color'] = style.getPropertyValue('background-color') || result.background;
    }
    if (style.getPropertyValue('flex')) result.flex = style.getPropertyValue('flex');
  }
  return result;
}
