/**
 * The colour a paper is really painted in, read from the document's own rules.
 *
 * MUI lays a white wash over a raised paper in dark: `background-image:
 * var(--Paper-overlay)`, with the wash in the element's inline style. jsdom
 * neither resolves the variable nor ranks rules by specificity, so this ranks
 * the matching rules itself, and blends the wash when it is still there. It
 * reads a rule's text, as jsdom's own getters drop a gradient.
 */
import { blend, decomposeColor } from '../tokens/color';

/** Classes, attributes and pseudo-classes in the part of `selector` that matches: emotion writes nothing else. */
const weightOf = (selector: string): number => selector.match(/[.:[]/g)?.length ?? 0;

/** Whether `element` answers `selector`; a vendor pseudo-element jsdom cannot parse is never the paper's own rule. */
function answers(element: Element, selector: string): boolean {
  try {
    return element.matches(selector);
  } catch {
    return false;
  }
}

/** The last of `names` that a rule's own text declares. */
const statedIn = (css: string, names: readonly string[]): string | undefined =>
  [...css.matchAll(/[;{]\s*([a-z-]+)\s*:\s*([^;}]+)/g)].filter(([, name]) => names.includes(name ?? '')).at(-1)?.[2];

/** The value of the winning declaration of the first property of `names` a rule states, in cascade order. */
function winning(element: Element, names: readonly string[]): string {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]);
  const stated = rules.flatMap((rule) => {
    if (!(rule instanceof CSSStyleRule)) return [];
    const matched = rule.selectorText.split(',').filter((selector) => answers(element, selector));
    const value = matched.length === 0 ? undefined : statedIn(rule.cssText, names);
    return value === undefined ? [] : [{ value, weight: Math.max(...matched.map(weightOf)) }];
  });
  // The sort is stable: of two rules as heavy, the later one stays last and wins.
  return stated.sort((one, other) => one.weight - other.weight).at(-1)?.value ?? '';
}

/** `background-image` as the cascade leaves it: `none`, a gradient, or MUI's overlay variable. */
export const paintedImage = (paper: Element): string => winning(paper, ['background-image', 'background']);

/** The paper's ground over `page`: its own colour, then MUI's wash where the paper still draws it. */
export function paintedGround(paper: HTMLElement, page: string): string {
  const color = winning(paper, ['background-color', 'background']);
  const ground = blend(page, color, decomposeColor(color).values[3] ?? 1);
  if (!paintedImage(paper).includes('--Paper-overlay')) return ground;
  const wash = /rgba?\([^)]*\)/.exec(paper.style.getPropertyValue('--Paper-overlay'))?.[0];
  return wash === undefined ? ground : blend(ground, wash, decomposeColor(wash).values[3] ?? 1);
}
