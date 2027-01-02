/** `color` in the one spelling jsdom gives every colour, so two can be compared. */
export const spelled = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};

/** The colour inside a longer value: an `outline`, a shadow, a border written in one. */
export const colourIn = (value: string): string => spelled(/#[0-9a-f]+|rgba?\([^)]*\)/i.exec(value)?.[0] ?? '');

/** The colour a stylesheet gives `element` for `property` (`outline` and its like too) in a state jsdom never enters: `:hover`, `::-webkit-scrollbar-thumb`. */
export const paintedIn = (element: Element, state: string, property: string): string => {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).filter((rule): rule is CSSStyleRule => 'selectorText' in rule);
  const names = [...element.classList].map((name) => `.${name}${state}`);
  const values = rules.filter((rule) => rule.selectorText.split(/,\s*/).some((selector) => names.includes(selector))).map((rule) => rule.style.getPropertyValue(property));
  return colourIn(values.filter(Boolean).at(-1) ?? '');
};
