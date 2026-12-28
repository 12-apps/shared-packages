import { alpha, decomposeColor } from '../../../tokens/color';
import type { ButtonVariant, SoftGroundName } from './Button.base';
import { BOUNDARY_MIN_CONTRAST, LABEL_MIN_CONTRAST, exactRatio, litOver, stepUntilHeld, type Absolutes } from './Button.hover';

/**
 * A BUTTON ON A SOFT GROUND KEEPS ITS PAIRS AT AA (FUT-7256).
 *
 * A button with no fill of its own (`outline`, `text`, `ghost`, `glass`) is
 * read on whatever is under it, and its inks are held against the page, the
 * paper and the raised surface: the grounds it can know. A soft signal ground
 * (`Box`'s `bg="soft-success"`) is none of them. On a host's soft success
 * fill a primary outline label read 4.27:1 by day, and its hovered label and
 * edge fell further under the wash. No context carries a ground down the tree
 * on either renderer, so the button is told: `ground`, in `Box`'s own names.
 *
 * Renderer-free: the web's styles and native's paint both read this file.
 */

/** The palette signal a soft ground is tinted with. */
export const GROUND_SIGNAL: Record<SoftGroundName, 'success' | 'warning' | 'error' | 'info'> = {
  'soft-success': 'success',
  'soft-warning': 'warning',
  'soft-danger': 'error',
  'soft-info': 'info',
};

const GROUNDED_VARIANTS: ReadonlySet<ButtonVariant> = new Set<ButtonVariant>(['outline', 'text', 'ghost', 'glass']);

/** Whether `ground` changes this variant: one whose label sits on its own fill (`solid`, `gradient`) reads no ground. */
export const readsGround = (variant: ButtonVariant | string | undefined): boolean => GROUNDED_VARIANTS.has(variant as ButtonVariant);

/** What a button with no fill of its own paints, before the ground is known. */
export interface Grounded {
  /** The soft ground under the button, opaque. */
  ground: string;
  /** The label's ink as the variant chose it. */
  ink: string;
  /** The colour of the layer the button lays over the ground; unset, the label ink held on the bare ground (an outline's own wash). */
  tint?: string;
  /** How much of `tint` lies over the ground at rest (glass); 0 by default. */
  restAlpha?: number;
  /** How much of `tint` lies over the ground hovered (web) or pressed (native). */
  litAlpha: number;
  /** How much of `pressTint` a press lays over that again (the web's ripple); 0 by default. */
  pressAlpha?: number;
  /** The colour of the press; `tint` by default. */
  pressTint?: string;
  /** The border at rest, when the variant draws one that bounds the control. */
  edge?: string;
  /** The border hovered or pressed. */
  litEdge?: string;
}

export interface GroundedPaint {
  /** The label at rest: 4.5:1 on the ground, and on the wash and the press laid over it. */
  ink: string;
  /** The label hovered: 4.5:1 on the wash, and pressed on it. */
  litInk: string;
  /** The colour the wash is laid in. */
  tint: string;
  /** The colour a press is laid in. */
  pressTint: string;
  /** The border at rest: 3:1 on the ground, and on the wash and the press inside it. */
  edge?: string;
  /** The border hovered or pressed: 3:1 on the ground outside it and on the washed ground inside it. */
  litEdge?: string;
  /** Whether every pair above still holds with `brightness(factor)` over the button (`glow`). */
  holdsUnder: (factor: number) => boolean;
}

/** `#rgb`, `#rrggbb` (with or without alpha), or a comma-separated `rgb()`, `rgba()`, `hsl()`, `hsla()` of plain numbers. */
const READABLE = /^(#([\da-fA-F]{3,4}|[\da-fA-F]{6}|[\da-fA-F]{8})|rgba?\(\s*[\d.]+\s*(,\s*[\d.]+\s*){2,3}\)|hsla?\(\s*-?[\d.]+\s*(,\s*[\d.]+%\s*){2}(,\s*[\d.]+\s*)?\))$/u;

const isReadable = (color: string): boolean => READABLE.test(color);
/** A ground must be opaque too: what a translucent one is laid over is not known here. */
export const isGround = (color: string): boolean => isReadable(color) && (decomposeColor(color).values[3] ?? 1) >= 1;

/**
 * The first colour of `parts` that cannot be measured, or `undefined` when all
 * can: a CSS variable, a `color-mix()`, a named colour, a translucent ground.
 * Asked before {@link paintOnGround}, so the maths never meets one.
 */
export function unmeasuredColor({ ground, ink, tint, pressTint, edge, litEdge }: Grounded): string | undefined {
  if (!isGround(ground)) return ground;
  return [ink, tint, pressTint, edge, litEdge].find((color) => color !== undefined && !isReadable(color));
}

/**
 * The unrounded ratio `color` makes on `ground` under `layers` (the button's
 * own translucent paint, bottom first), as the browser paints it with
 * `brightness(factor)` over the button: the filter reaches the colour and the
 * layers, never the ground. Every colour must be readable: it throws otherwise.
 */
export function paintedRatio(color: string, ground: string, layers: readonly string[], factor = 1): number {
  const surface = layers.reduce((under, layer) => litOver(layer, factor, under), litOver(ground, 1, [0, 0, 0]));
  return exactRatio(litOver(color, factor, surface), surface);
}

/**
 * How far over its WCAG floor a grounded pair is held. The browser composites
 * a wash in its own rounding, up to one step of a channel from the arithmetic
 * here, which moved a pair held at exactly 3:1 to 2.97 on screen.
 */
const MARGIN = 0.08;
const LABEL_FLOOR = LABEL_MIN_CONTRAST + MARGIN;
export const EDGE_FLOOR = BOUNDARY_MIN_CONTRAST + MARGIN;

/** The layers a button can have over its ground, bottom first. */
type Layers = readonly string[];
const layer = (tint: string, amount: number): Layers => (amount > 0 ? [alpha(tint, amount)] : []);

/**
 * The inks and edges of a button on `ground`. Each starts as the variant's
 * own colour and moves only when it misses its ratio on a state it is painted
 * in, by the first step that holds, so a pair that already passed is unchanged.
 * Every colour must be readable: ask {@link unmeasuredColor} first.
 */
export function paintOnGround(parts: Grounded, absolutes: Absolutes): GroundedPaint {
  const { ground, ink, restAlpha = 0, litAlpha, pressAlpha = 0, edge, litEdge } = parts;
  const worst = (color: string, stacks: readonly Layers[], factor = 1): number =>
    Math.min(...stacks.map((layers) => paintedRatio(color, ground, layers, factor)));
  const hold = (color: string, stacks: readonly Layers[], floor: number): string =>
    stepUntilHeld(color, (candidate) => worst(candidate, stacks), floor, absolutes);

  const tint = parts.tint ?? hold(ink, [[]], LABEL_FLOOR);
  const pressTint = parts.pressTint ?? tint;
  const press = layer(pressTint, pressAlpha);
  const rest = layer(tint, restAlpha);
  const lit = layer(tint, litAlpha);
  // The rest colours are read on the wash too: a touch press, and the hover while it eases in.
  const atRest = [rest, lit, [...rest, ...press]];
  const washed = [lit, [...lit, ...press]];
  const outlined = [[], ...washed];

  const held = hold(ink, atRest, LABEL_FLOOR);
  const litInk = hold(held, washed, LABEL_FLOOR);
  const heldEdge = edge === undefined ? undefined : hold(edge, atRest, EDGE_FLOOR);
  const heldLitEdge = litEdge === undefined ? undefined : hold(litEdge, outlined, EDGE_FLOOR);
  const pairs: Array<[string | undefined, readonly Layers[], number]> = [
    [held, atRest, LABEL_FLOOR],
    [litInk, washed, LABEL_FLOOR],
    [heldEdge, atRest, EDGE_FLOOR],
    [heldLitEdge, outlined, EDGE_FLOOR],
  ];
  return {
    ink: held,
    litInk,
    tint,
    pressTint,
    ...(heldEdge === undefined ? {} : { edge: heldEdge }),
    ...(heldLitEdge === undefined ? {} : { litEdge: heldLitEdge }),
    holdsUnder: (factor) => pairs.every(([color, stacks, floor]) => color === undefined || worst(color, stacks, factor) >= floor),
  };
}

/** The `brightness()` of a glowing button on a ground: `look`, lowered by hundredths toward 1 (the paint as held) until every pair holds. */
export function glowOnGround(look: number, paint: GroundedPaint): number {
  for (let hundredths = Math.round(look * 100); hundredths > 100; hundredths -= 1) {
    if (paint.holdsUnder(hundredths / 100)) return hundredths / 100;
  }
  return 1;
}
