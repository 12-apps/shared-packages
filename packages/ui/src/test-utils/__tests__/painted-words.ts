/**
 * WHAT EVERY WORD AND GLYPH ON THE PAGE READS AT, off the rules the renderer wrote.
 *
 * jsdom has no pointer and its `getComputedStyle` weighs no selector, so the cascade is read here: every rule that matches,
 * the heavier one last. A state is asked for by name, and `:hover` or `:focus-visible` then matches as if it were so.
 * Both renderers write a style sheet and inline styles, so one reading serves the web and native.
 */
import { alpha, decomposeColor } from '../../tokens/color';
import { paintedOver } from '../../tokens/hold-contrast';
import { exactSeen } from '../../tokens/__tests__/measure';

/** A pseudo-class that holds for every part asked about, or `held`: a press ripple of MUI lives in it. */
export type State = 'hover' | 'focus-visible' | 'active' | 'held';

interface Rule {
  selector: string;
  /** A class the element itself must carry, where the selector names one: what most rules are ruled out by. */
  named: string | undefined;
  weight: number;
  order: number;
  style: CSSStyleDeclaration;
}

/** A layer the element draws before or after what is in it. */
export type Pseudo = 'before' | 'after';

const PARTS = /::|:(before|after|placeholder|first-line|first-letter)\b/u;

/** `:where()` and what is in it, one pair of brackets deep: a browser gives it no weight. */
const WEIGHTLESS = /:where\((?:[^()]|\([^()]*\))*\)/gu;

/** Ids, then classes, attributes and pseudo-classes, then elements, as one number. */
const weightOf = (selector: string): number => {
  const weighed = selector.replace(WEIGHTLESS, '');
  const count = (pattern: RegExp): number => weighed.match(pattern)?.length ?? 0;
  return count(/#[\w-]+/gu) * 10_000 + count(/\.[\w-]+|\[[^\]]+\]|:(?!not|is|where|has)[\w-]+/gu) * 100 + count(/(?:^|[\s>+~])[a-z][\w-]*/gu);
};

/** How the library asks whether a press ripple lives in a part: jsdom answers no `:has()`, so those rules are read only for what is `held`. */
const HELD = /:has\(\.MuiTouchRipple-ripple:not\([^)]*\)\)/gu;
const HELD_WEIGHTLESS = new RegExp(`:where\\(${HELD.source}\\)`, 'gu');

const rulesIn = (list: CSSRuleList, held: boolean): CSSStyleRule[] =>
  [...list].flatMap((rule) => {
    if ('selectorText' in rule) return [rule as CSSStyleRule];
    const group = rule as CSSMediaRule;
    const applies = /hover:\s*hover|min-width:\s*0/u.test(group.media?.mediaText ?? '') || (held && rule.cssText.startsWith('@supports selector(:has'));
    return 'cssRules' in rule && applies ? rulesIn(group.cssRules, held) : [];
  });

/** The first class of a selector's last part, outside any `:not()` or `:is()`. */
const classOf = (selector: string): string | undefined => /\.(?!Mui-focusVisible)([\w-]+)/u.exec((selector.replace(/\([^)]*\)/gu, '').split(/[\s>+~]+/u).pop() ?? ''))?.[1];

/** Every rule of the page as it stands now, one per selector, the lightest first: the elements' own, or the ones of their `pseudo`. */
const rulesNow = (pseudo?: Pseudo, held = false): Rule[] =>
  [...document.styleSheets]
    .flatMap((sheet) => rulesIn(sheet.cssRules, held))
    .flatMap(({ selectorText, style }) => selectorText.split(/,(?![^(]*\))/u).map((selector) => ({ selector: selector.trim().replace(HELD_WEIGHTLESS, ''), style })))
    .flatMap(({ selector, style }) => {
      if (!pseudo) return PARTS.test(selector) ? [] : [{ selector, style }];
      const own = new RegExp(`::?${pseudo}$`, 'u');
      return own.test(selector) ? [{ selector: selector.replace(own, '') || '*', style }] : [];
    })
    .map(({ selector, style }, order) => ({ selector, style, order, named: classOf(selector.replace(HELD, '')), weight: weightOf(selector) }))
    .sort((a, b) => a.weight - b.weight || a.order - b.order);

const matches = (element: Element, { selector, named }: Rule): boolean => {
  if (named !== undefined && !element.classList.contains(named)) return false;
  try {
    return element.matches(selector);
  } catch {
    return false;
  }
};

/** A colour no ratio is read from: nothing painted. */
const CLEAR = /^(transparent|none|initial|unset|inherit|currentcolor)?$/iu;
const COLOUR = /rgba?\([^)]*\)|hsla?\([^)]*\)|#[\da-f]{3,8}\b/giu;

/** What one element states for each property asked, the last of `names` that is written. */
class Painted {
  private readonly rules: Rule[];
  private readonly known = new Map<Element, CSSStyleDeclaration[]>();

  constructor(states: readonly State[], private readonly pseudo?: Pseudo) {
    // A keyboard focus is also a class: MUI writes `.Mui-focusVisible` on the part it is on.
    const classes = states.includes('focus-visible') ? '|\\.Mui-focusVisible(?![\\w-])' : '';
    const held = new RegExp(`:(${states.join('|')})(?![\\w-])${classes}`, 'gu');
    this.rules = rulesNow(pseudo, states.includes('held')).map((rule) => (states.length ? { ...rule, selector: rule.selector.replace(HELD, '').replace(held, '').replaceAll(':where()', '') || '*' } : rule));
  }

  private stylesOf(element: Element): CSSStyleDeclaration[] {
    const known = this.known.get(element) ?? [...this.rules.filter((rule) => matches(element, rule)).map(({ style }) => style), ...(this.pseudo ? [] : [(element as HTMLElement).style])];
    this.known.set(element, known);
    return known;
  }

  /** The last value written for any of `names`, `!important` ones over the others. */
  stated(element: Element, ...names: string[]): string | undefined {
    const written = this.stylesOf(element).flatMap((style) => names.map((name) => ({ value: style.getPropertyValue(name), strong: style.getPropertyPriority(name) === 'important' })));
    const given = written.filter(({ value }) => value !== '');
    return (given.filter(({ strong }) => strong).pop() ?? given.pop())?.value;
  }

  inherited(element: Element, name: string): string | undefined {
    for (let at: Element | null = element; at; at = at.parentElement) {
      const value = this.stated(at, name);
      if (value && !/^(inherit|currentcolor)$/iu.test(value)) return value;
    }
    return undefined;
  }
}

/** One word or glyph: what it says, the ink and the grounds right under it, and the least it reads at. */
export interface Reading {
  words: string;
  ink: string;
  grounds: string[];
  ratio: number;
  /** The most any ink reads at there. */
  best: number;
  mark: boolean;
  /** Whether it is a control that is off, which no number is asked of. */
  off: boolean;
}

const chain = (element: Element): Element[] => (element.parentElement ? [...chain(element.parentElement), element] : [element]);

/** `color` under an opacity of `share`, whatever form it is written in. */
const faded = (color: string, share: number): string => (share === 1 ? color : alpha(color, (decomposeColor(color).values[3] ?? 1) * share));

const isOff = (element: Element): boolean => element.closest('[aria-disabled="true"], [disabled], .Mui-disabled, [data-off]') !== null;
const isHidden = (element: Element): boolean => element.closest('[hidden], title, style, script') !== null;
/** Nothing under a part that is laid out nowhere is seen, such as a folded panel's words. */
const isFolded = (painted: Painted, element: Element): boolean => chain(element).some((part) => painted.stated(part, 'display') === 'none');
/** A word at size 0, such as a dot's page number, paints nothing. */
const isSizeless = (painted: Painted, element: Element): boolean => /^0(px|rem)?$/u.test(painted.inherited(element, 'font-size') ?? '');
const ownWords = (element: Element): string => [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent ?? '').join('').trim();

/** The colours of each layer a part paints, the lowest first. */
const layersOf = (painted: Painted, part: Element): string[][] => {
  const stated = new Set([painted.stated(part, 'background', 'background-color'), painted.stated(part, 'background', 'background-image')]);
  return [...stated].map((layer) => (CLEAR.test(layer ?? '') ? [] : [...(layer?.match(COLOUR) ?? [])])).filter((colours) => colours.length > 0);
};

interface Under {
  grounds: string[];
  share: number;
}

const groundsOf = (painted: Painted, element: Element, page: string): Under =>
  chain(element).reduce<Under>(
    (under, part) => {
      const share = under.share * Number(painted.stated(part, 'opacity') ?? 1);
      const seen = (color: string): string => faded(color, share);
      return { share, grounds: layersOf(painted, part).reduce((below, colours) => paintedOver(colours.map(seen), below), under.grounds) };
    },
    { grounds: [page], share: 1 },
  );

const lowest = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));

const readOn = (ink: string, grounds: string[]): Pick<Reading, 'ink' | 'grounds' | 'ratio' | 'best'> => ({
  ink,
  grounds,
  ratio: lowest(ink, grounds),
  best: Math.max(lowest('#ffffff', grounds), lowest('#000000', grounds)),
});

/** What a glyph is drawn in: the colour its own strokes state, or else the one it inherits. */
const glyphInk = (painted: Painted, glyph: Element): string | undefined => {
  const given = [glyph, ...glyph.querySelectorAll('*')].flatMap((part) => ['stroke', 'fill'].map((name) => part.getAttribute(name) ?? ''));
  return given.find((color) => !CLEAR.test(color)) ?? (glyph.getAttribute('color') || painted.inherited(glyph, 'color'));
};

/** The page's rules as they stand now, to read many parts by. */
export const pageIn = (states: readonly State[] = [], pseudo?: Pseudo): Painted => new Painted(states, pseudo);

/** Every colour a written value names, in order. */
export const coloursOf = (value: string | undefined): string[] => [...(value?.match(COLOUR) ?? [])];

/** The page a part lies on: its ground, and the ink its words take when nothing nearer states one. */
interface Page {
  ground: string;
  ink: string;
}

/** Every word and glyph under `root`, as it reads over `page` by the rules `painted` holds. */
export const readingsUnder = (root: Element, page: Page, painted: Painted = pageIn()): Reading[] => {
  return [root, ...root.querySelectorAll('*')].flatMap((element) => {
    const mark = element.tagName.toLowerCase() === 'svg';
    const words = mark ? 'glyph' : ownWords(element);
    if (!words || isHidden(element) || isFolded(painted, element) || (!mark && isSizeless(painted, element))) return [];
    const { grounds, share } = groundsOf(painted, element, page.ground);
    const ink = (mark ? glyphInk(painted, element) : painted.inherited(element, 'color')) ?? page.ink;
    return [{ words, mark, off: isOff(element), ...readOn(faded(ink, share), grounds) }];
  });
};

/** How the line, ring or bar that `element` paints with one of `names` reads over what lies around it. */
export const lineOn = (element: Element, page: string, names: readonly string[], states: readonly State[] = []): Pick<Reading, 'ink' | 'grounds' | 'ratio' | 'best'> => {
  const painted = new Painted(states);
  const { grounds } = groundsOf(painted, element.parentElement ?? element, page);
  const inks = painted.stated(element, ...names)?.match(COLOUR) ?? [];
  const reads = inks.map((ink) => readOn(faded(ink, Number(painted.stated(element, 'opacity') ?? 1)), grounds));
  return reads.sort((a, b) => a.ratio - b.ratio)[0] ?? readOn('rgba(0, 0, 0, 0)', grounds);
};
