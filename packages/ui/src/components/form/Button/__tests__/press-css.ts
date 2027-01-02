import { inkOn, laidOver, worstRatio } from '../../../../tokens/hold-contrast';

/** What a plain MUI button paints while it is held, read off the rules the page carries: shared by the tests of its press. */

/** `rippleVisible`'s opacity in MUI's TouchRipple. */
const RIPPLE_OPACITY = 0.3;
const PRESS = '.MuiTouchRipple-ripple:not(.MuiTouchRipple-ripplePulsate)';

/** What the browser matches in a state, with each suffix's weight over the button's own class, and the `@media` it answers. */
export interface ButtonState {
  matches: Record<string, number>;
  media?: string;
}

const TOUCH = { '': 0, [`:has(${PRESS})`]: 2 };
export const REST: ButtonState = { matches: { '': 0 } };
export const TOUCHED: ButtonState = { matches: TOUCH };
export const CLICKED: ButtonState = { matches: { ...TOUCH, ':hover': 1, [`:where(:has(${PRESS})):hover`]: 1 }, media: 'hover: hover' };
/** A screen with no pointer leaves `:hover` on a button after the tap. */
export const TAPPED: ButtonState = { matches: { '': 0, ':hover': 1 }, media: 'hover: none' };

/** A rule, or the rules inside an `@supports` the browsers of today all answer, or inside the `@media` of the state. */
const applied = (media: string | undefined) => (rule: CSSRule): CSSRule[] => {
  const grouped = rule.cssText.startsWith('@supports') || (media !== undefined && /^@media \(([^)]*)\)/u.exec(rule.cssText)?.[1] === media);
  return grouped ? Array.from((rule as CSSGroupingRule).cssRules).flatMap(applied(media)) : [rule];
};

/** The value of `property` that wins among the rules `cls` emits at these suffixes: the heaviest, then the last. */
const winner = (cls: string, { matches, media }: ButtonState, property: string): string | undefined =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules).flatMap(applied(media)))
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.style.getPropertyValue(property) !== '')
    .map((rule) => ({ weight: matches[rule.selectorText.replace(`.${cls}`, '')], value: rule.style.getPropertyValue(property) }))
    .filter((rule): rule is { weight: number; value: string } => rule.weight !== undefined)
    .sort((one, other) => one.weight - other.weight)
    .pop()?.value;

const inside = ({ matches, media }: ButtonState, ...suffixes: string[]): ButtonState => ({
  matches: Object.fromEntries(suffixes.flatMap((suffix) => Object.entries(matches).map(([own, weight]) => [`${own}${suffix}`, weight]))),
  media,
});

export interface Held {
  ink: string;
  line: string;
  fill: string;
  ripple: string;
  /** Whether the ripple is laid under the word and not over it. */
  under: boolean;
}

/** What `button` paints in `state`. */
export const paintedIn = (button: Element, state: ButtonState): Held => {
  const cls = String(button.className.split(/\s+/u).find((name) => name.startsWith('css-')));
  const ink = String(winner(cls, state, 'color'));
  // MUI's own variable for the fill, which it sets under a mouse alone.
  const fill = winner(cls, state, 'background-color') ?? 'transparent';
  return {
    ink,
    line: winner(cls, state, 'border-color') ?? ink,
    fill: fill.startsWith('var(') ? 'transparent' : fill,
    ripple: winner(cls, inside(state, ` ${PRESS}`, ' .MuiTouchRipple-ripple'), 'color') ?? ink,
    under: winner(cls, inside(state, ' .MuiTouchRipple-root'), 'z-index') === '-1' && winner(cls, state, 'isolation') === 'isolate',
  };
};

/** The word of a held button over each colour it may stand on. */
export const heldReads = ({ ink, fill, ripple, under }: Held, grounds: readonly string[]): number =>
  Math.min(...grounds.map((ground) => {
    const filled = fill === 'transparent' ? ground : inkOn(fill, ground);
    if (ripple === 'transparent') return worstRatio(ink, [filled], 1);
    const washed = laidOver(filled, inkOn(ripple, filled), RIPPLE_OPACITY);
    return worstRatio(under ? ink : laidOver(inkOn(ink, filled), inkOn(ripple, filled), RIPPLE_OPACITY), [washed], 1);
  }));
