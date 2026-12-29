/**
 * The colour a paper is really painted in, read from the document's own rules.
 *
 * MUI lays a white wash over a raised paper in dark: `background-image:
 * var(--Paper-overlay)`, with the wash in the element's inline style. A
 * surface that wants none states the variable over it. jsdom neither resolves
 * the variable nor ranks rules by specificity, so this ranks the matching
 * rules itself, and blends the wash when it is still there. It reads a rule's text, as jsdom's own getters drop a gradient.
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
  [...css.matchAll(/[;{]\s*(-{0,2}[a-zA-Z][\w-]*)\s*:\s*([^;}]+)/g)].filter(([, name]) => names.includes(name ?? '')).at(-1)?.[2];

type Matched = Array<{ css: string; weight: number }>;
const matchedRules = new WeakMap<Element, { key: string; rules: Matched }>();

/**
 * The rules that match `element`, in cascade order. The document keeps the
 * rules of every earlier test, so each element walks them once, and again only
 * when a rule or one of its classes was added.
 */
function rulesOf(element: Element): Matched {
  const all = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]);
  const key = `${all.length} ${element.className}`;
  const known = matchedRules.get(element);
  if (known?.key === key) return known.rules;
  const rules = all.flatMap((rule) => {
    if (!(rule instanceof CSSStyleRule)) return [];
    const matched = rule.selectorText.split(',').filter((selector) => answers(element, selector));
    return matched.length === 0 ? [] : [{ css: rule.cssText, weight: Math.max(...matched.map(weightOf)) }];
  });
  matchedRules.set(element, { key, rules });
  return rules;
}

/** The value of the winning declaration of the first property of `names` a rule states, in cascade order. */
export function winning(element: Element, names: readonly string[]): string {
  const stated = rulesOf(element).flatMap(({ css, weight }) => {
    const value = statedIn(css, names);
    return value === undefined ? [] : [{ value, weight }];
  });
  // The sort is stable: of two rules as heavy, the later one stays last and wins.
  return stated.sort((one, other) => one.weight - other.weight).at(-1)?.value ?? '';
}

/** Whether MUI's wash is still drawn: a stylesheet's `none !important` beats the inline value. */
const isWashed = (paper: Element, image: string): boolean =>
  image.includes('--Paper-overlay') && !/^none\s*!important/.test(winning(paper, ['--Paper-overlay']));

/** The image the paper really draws: `none`, a gradient, or MUI's overlay variable. */
export function paintedImage(paper: Element): string {
  const image = winning(paper, ['background-image', 'background']);
  return image.includes('--Paper-overlay') && !isWashed(paper, image) ? 'none' : image;
}

/** `color` over `under`, by its own alpha. */
export const over = (under: string, color: string): string => blend(under, color, decomposeColor(color).values[3] ?? 1);

const COLOR = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/i;

/** The paper's own colour over `page`, then the wash MUI gives its elevation: what it was painted in before. */
export function washedGround(paper: HTMLElement, page: string): string {
  const ground = over(page, winning(paper, ['background-color', 'background']));
  const wash = COLOR.exec(paper.style.getPropertyValue('--Paper-overlay'))?.[0];
  return wash === undefined ? ground : over(ground, wash);
}

/** The paper's ground over `page`: its own colour, then MUI's wash where the paper still draws it. */
export const paintedGround = (paper: HTMLElement, page: string): string =>
  isWashed(paper, paintedImage(paper)) ? washedGround(paper, page) : over(page, winning(paper, ['background-color', 'background']));

/** The colour of the line around the paper, over `ground`: its outline, else its border, else none. */
export function paintedEdge(paper: Element, ground: string): string | undefined {
  const color = COLOR.exec(winning(paper, ['outline']))?.[0] ?? COLOR.exec(winning(paper, ['border', 'border-color']))?.[0];
  return color === undefined ? undefined : over(ground, color);
}
