import type * as React from 'react';

import type { BoxBelow } from './box-below-entry';
import type { BoxCorners } from './box-corners';
import type { BoxLengthExpression } from './box-expression';
import type { BoxGroupProps } from './box-group-props';
import type { BoxHalo } from './box-halo';
import type { BoxLookProps } from './box-look';
import type { BoxPx } from './box-px';
import type { BoxSpacingProps } from './box-spacing';
import type { BoxColumns, BoxTrack } from './box-track';
import type { UiPaletteKey, UiTheme } from '../../../tokens/theme';

export type { BoxMargin, BoxPadding, BoxSpacingProps } from './box-spacing';

/**
 * THE LAYOUT PRIMITIVE BOTH RENDERERS SHARE.
 *
 * Half of every screen in the origin apps is `@12-apps/ui/mui/Box` with an `sx`
 * — raw MUI, which no native renderer can ever answer to. This `Box` is the
 * one a screen meant for both platforms writes instead: a fixed set of layout
 * props on the spacing scale, resolved by `box-layout.ts` into the same
 * numbers on each side. `p={2}` is 16px on the web and 16dp on native, because
 * both are `theme.spacing(2)`.
 *
 * Spacing props are in SPACING UNITS, exactly as MUI's own `Box` reads them.
 */
export type BoxDirection = 'row' | 'column' | 'row-reverse' | 'column-reverse';
/** How a box sits among what is around it: in the line of text, on a line of its own, or with no box drawn. */
export type BoxFlow = 'inline' | 'block' | 'none';
export type BoxAlign = 'start' | 'center' | 'end' | 'stretch' | 'baseline';
export type BoxJustify = 'start' | 'center' | 'end' | 'between' | 'around' | 'evenly';
/**
 * `raised` and `sunken` are the host's named surfaces (`theme.uiSurfaces`): a
 * card's step lifted off the page, or a well sunk into it. The native theme has
 * no surfaces, so there `raised` paints `background.paper` and `sunken`
 * `background.default`, which is what the web paints when the host names none.
 * `selected` and `hover` are the theme's own `action.selected` and
 * `action.hover` grounds, exactly: a chosen row, a row under the pointer. `divider` is the theme's divider colour,
 * so the gaps between children read as lines. `soft-<signal>` is the signal's soft ground
 * (`softSignal`): its `main` at 8% flattened on the paper, opaque; `soft-danger` is the `error` signal.
 */
export type BoxBackground = 'default' | 'paper' | 'raised' | 'sunken' | 'transparent' | 'inverse' | 'inverse-opaque' | 'selected' | 'hover' | 'divider' | 'white' | 'always-light' | 'soft-success' | 'soft-warning' | 'soft-danger' | 'soft-info' | UiPaletteKey;
export type BoxRadius = keyof UiTheme['radius'];

/** A palette role, the body ink (`text`) or the secondary ink (`text-secondary`), for {@link BoxTint}. */
export type BoxTintColor = UiPaletteKey | 'text' | 'text-secondary';

/**
 * A see-through wash of a colour: the colour's `main` (the theme's ink for
 * `text` and `text-secondary`) at `alpha`, 0 to 1, over whatever is behind the box. A status pill
 * or a warning band, which a solid `bg` would turn into a block. Draw its
 * text with `Text`'s `ink="onTint"` in the same colour.
 */
export interface BoxTint {
  color: BoxTintColor;
  alpha: number;
}
/** A scroll margin: spacing units like `mt`, or a CSS length expression ({@link BoxLengthExpression}). */
export type BoxScrollMargin = number | BoxLengthExpression;

/** `revealKey` with a say in where the box goes: `nearest`, as the bare key, moves it by only what it needs. */
export interface BoxReveal {
  key: string | number;
  align?: 'nearest' | 'start';
}
/** What both renderers accept as a size: px, a percentage, or `auto`. */
export type BoxDimension = number | 'auto' | `${number}%`;
/** A size of the box: a {@link BoxDimension}, or a measured `px(N)` ({@link BoxPx}) that keeps its px at any text size. */
export type BoxSize = BoxDimension | BoxPx;
/** An offset from the containing box's edge: px, a percentage of it, or a measured `px(N)` ({@link BoxPx}). */
export type BoxOffset = number | `${number}%` | BoxPx;
export type BoxPosition = 'relative' | 'absolute' | 'fixed' | 'sticky' | 'static';
/** The viewport's height less this many px (never below 0), following a rotation or a resize. */
export interface BoxViewportHeight {
  viewportMinus: number;
}
/** A ceiling both renderers draw: px above 1, a fraction of the parent up to 1, a percentage, or what the viewport leaves. */
export type BoxMaxHeight = number | `${number}%` | BoxViewportHeight;
/**
 * A layer from the theme's `zIndex` scale, or a small number that orders
 * siblings inside one positioned box (a badge over its card, a bar over a
 * camera pane). `stackedOverlay` is the height a surface that must clear a
 * stack of sheets takes (`tokens/layers`, `zIndex.modal` + 100).
 */
export type BoxLayer = keyof UiTheme['zIndex'] | 'stackedOverlay' | number;
/** Which edge `bordered` draws, or `true` for all four. */
export type BoxBorderSide = 'top' | 'right' | 'bottom' | 'left';
/**
 * The border's colour: the theme's divider, the body ink (`text`), the secondary ink (`text-secondary`), a palette
 * slot (its `main`, or the step `borderStep` names), or `transparent` — a
 * border that keeps its room and draws nothing, so a frame drawn later (a
 * selected row's) does not move what is inside. `field` is the edge a resting
 * field draws (`tokens/field-edge.core`): the divider walked until it clears
 * 3:1 on paper, for a box that sits beside inputs as one (a chip, a magnifier).
 * `on-sunken` is the edge of a `raised` card on the `sunken` ground (the host's `uiSurfaces.borderOnSunken`, else the divider); `text-disabled` the disabled ink.
 */
export type BoxBorderColor = 'divider' | 'field' | 'on-sunken' | 'text' | 'text-secondary' | 'text-disabled' | 'transparent' | UiPaletteKey;
/** Which step of a palette slot a border draws: `main`, or the slot's `light` or `dark` step. */
export type BoxBorderStep = 'main' | 'light' | 'dark';
/**
 * Which fill a palette `bg` paints: `main`, the role's own colour, or `solid`,
 * the fill a native solid `Button` paints at rest (a brand's colour as typed, a
 * signal's stepped until its ink reads), for a badge or a pill whose text takes
 * `Text`'s `ink="onSolid"`.
 */
export type BoxBackgroundStep = 'main' | 'solid';
/** How thick `bordered` draws, in px: none (`0`), the hairline, a frame that reads from across a room, or a stripe down one edge. */
export type BoxBorderWidth = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 8;
/** The point a `scale` grows from: a corner, the middle of an edge, or the centre. */
export type BoxTransformOrigin =
  | 'center' | 'top' | 'bottom' | 'left' | 'right'
  | 'top left' | 'top right' | 'bottom left' | 'bottom right';
/** How `bordered` draws its line: unbroken, or dashed (a faint frame round a placeholder or a paper-only card). */
export type BoxBorderStyle = 'solid' | 'dashed';

/**
 * A ring drawn OUTSIDE the box's border, taking no room: a selected card, a
 * keyboard focus. `width` and `offset` in px; the colour as `borderColor`
 * reads it, `primary` by default.
 */
export interface BoxRing {
  width: number;
  color?: BoxBorderColor;
  /** How far outside the border the ring starts; `0` touches it. */
  offset?: number;
}

export interface BoxBaseProps extends BoxSpacingProps, BoxLookProps, BoxGroupProps {
  children?: React.ReactNode;
  /** Setting any of these four makes the box a flex container. */
  direction?: BoxDirection;
  align?: BoxAlign;
  justify?: BoxJustify;
  wrap?: boolean;
  /**
   * How the box sits among what is around it. `inline`: in the line of text (with a flex prop, an inline flex
   * box; native puts it at the start of its line). `block`: on a line of its own, for a `component` that is
   * inline by nature. `none`: no box is drawn and the children belong to the parent, so the box's own ground,
   * padding, gap and border draw nothing. Never `none` on an element with a role, a name or the focus: a
   * browser or a phone may drop them. `inert` still shuts off all the box holds.
   */
  flow?: BoxFlow;
  /**
   * On `component="ul"`, `"ol"`, `"dl"` or `"fieldset"`: without the bullets,
   * margin, padding and border the browser gives it. A list is still announced
   * as one, and any margin, padding or border the box names still draws. No effect on
   * native, where no element has a look of its own.
   */
  plain?: boolean;
  /** Where this box sits across its flex parent, overriding the parent's `align` for it alone. */
  alignSelf?: BoxAlign;
  flex?: number;
  /**
   * The three flex-item longhands, for what the `flex` number cannot say (a
   * box that takes the room but never shrinks below its content, a band that
   * gives way first). Setting any of them writes all three, the unset ones at
   * CSS's initial values (`0`, `1`, `auto`), so the web and Yoga — whose own
   * default `flexShrink` is `0` — agree; `flex` is then ignored.
   */
  grow?: number;
  shrink?: number;
  /**
   * px, a percentage, `auto` (the box's own size) or `min-content`: the box
   * starts at its longest word and then grows. In a row that wraps, a name with
   * `basis="min-content"`, `grow={1}`, `shrink={1}` and `minWidth={0}` folds beside
   * a value, which goes below only when that word no longer fits. Web only: native starts at 0.
   */
  basis?: BoxDimension | 'min-content';
  /** The floor a shrinking box stops at; `0` lets a flex child shrink below its content. Takes an expression as `height` does. */
  minHeight?: BoxSize | BoxLengthExpression;
  /** The floor a shrinking box stops at across; `0` lets a flex or grid child shrink below its content, `min-content` stops it at its longest word (web only: `BoxMinWidth`). */
  minWidth?: BoxSize | 'min-content';
  /**
   * The named area of the parent's grid this box sits in (`grid-area` on the
   * web). Native has no grid: the parent lays its children out in flex there,
   * so the name is not drawn; it never changes what the box itself looks like.
   */
  area?: string;
  /**
   * Scroll vertically when the content overflows the box, and only then — the
   * web's `overflowY: auto`; a `ScrollView` inside the box on native.
   *
   * `'end'` also KEEPS THE END IN VIEW: the box is scrolled to the bottom when
   * it is first laid out and again whenever it or its content changes size
   * (the keyboard shrinks it, an alert is added), without animation, even if
   * the person had scrolled up. On native it also sets
   * `keyboardShouldPersistTaps="handled"`, so a tap on a control presses it
   * while the keyboard is open; `scroll={true}` leaves that at React Native's
   * default.
   */
  scroll?: boolean | 'end';
  /**
   * A surface (`raised`/`sunken` included), `transparent`, a palette slot's
   * main colour, or one of two ink grounds (a dark band by day, a light one by
   * night), whose text takes `Text`'s `ink="inverse"`: `inverse` is the body
   * ink as the theme writes it, which may be translucent, for a band on the
   * page; `inverse-opaque` is that ink at 0.9 mixed into `background.paper`,
   * with no alpha, for a layer that floats over other content (a toast).
   * `divider` is the theme's divider colour as a ground: behind a grid or a row
   * with a `gap`, the gaps (and an empty cell) read as lines.
   * `white`, and `always-light`, its name by role, is white by day and by night. Theme inks do not read on it at night: it holds a code or an image, not `Text`. A `soft-<signal>` ground takes the inks Box.md names.
   */
  bg?: BoxBackground;
  /**
   * The step of a palette `bg` to fill with (see {@link BoxBackgroundStep}); `main` by default. Nothing for the
   * surfaces, the ink and soft grounds, `selected`, `hover`, `divider` and `transparent`, and nothing under a `tint`.
   */
  bgStep?: BoxBackgroundStep;
  /** A see-through wash (see {@link BoxTint}); wins over `bg`. */
  tint?: BoxTint;
  /**
   * A step of the theme's radius scale, or a corner in px (`12`) for one that
   * falls between the steps. A px corner is the host's own px, like the scale's.
   */
  radius?: BoxRadius | number;
  /** The corners that differ from `radius`, each a step of the scale or px: `corners={{ bottomLeft: 4 }}` is a speech bubble's. */
  corners?: BoxCorners;
  /**
   * A 1px border: all round (`true`), or one edge only (`'top'`, `'right'`,
   * `'bottom'`, `'left'`) — the line between one row of a list and the next.
   */
  bordered?: boolean | BoxBorderSide;
  /** The colour `bordered` draws in; the theme's divider by default. Nothing without `bordered`. */
  borderColor?: BoxBorderColor;
  /**
   * The step of a palette `borderColor` to draw (`'light'`: a stripe that reads on a dark ground); `main` by default.
   * Nothing for `divider`, `field`, `on-sunken`, the three inks and `transparent`.
   */
  borderStep?: BoxBorderStep;
  /** The alpha, 0 to 1, the border's colour (at its `borderStep`) is drawn at. Nothing for `divider`, `field`, `on-sunken` and `transparent`, nor without `bordered`; never on a ring. */
  borderAlpha?: number;
  /** How thick `bordered` draws, 0 to 6 or 8 px; 1 by default. `0` takes off the border a `BoxButton` has from the browser. Nothing without `bordered`. */
  borderWidth?: BoxBorderWidth;
  /** How `bordered` draws its line, `'solid'` by default. Nothing without `bordered`. */
  borderStyle?: BoxBorderStyle;
  /**
   * A grid of these columns (see {@link BoxColumns}). Setting `columns` or
   * `rows` makes the box a grid: `gap`, `rowGap` and `columnGap` space its
   * cells, and its rows pack at the top. Native has no grid: the box measures
   * its width and lays its children out in a wrapping row of cells, as
   * `Columns` does.
   */
  columns?: BoxColumns;
  /** The grid's rows, one track each, in order (web; see NATIVE-NOTES). */
  rows?: readonly BoxTrack[];
  /** The track every row the template does not name takes (`{ min: 118, max: 'auto' }`). */
  autoRows?: BoxTrack;
  /**
   * Names the box a container its descendants' `below` measure: the web's
   * `container-type: inline-size`; native measures the box's own width.
   */
  container?: string;
  /** What the box changes under a container width (see {@link BoxBelow}); a list for several. */
  below?: BoxBelow | readonly BoxBelow[];
  /** A ring outside the box (see {@link BoxRing}): a selected card. */
  outline?: BoxRing;
  /**
   * A brief success halo that confirms something done on the box, played ONCE: each time the prop goes from
   * `false` to `true`, and when the box mounts with it `true`. It grows a few px out of the box's edge in the
   * theme's `success` and fades to nothing, so leaving it `true` draws nothing more, and it takes no room. It
   * is not `outline`, which stays as it is. A person who asked for less motion sees no ring.
   */
  doneRing?: boolean;
  /**
   * A ring that stays around the box for as long as it is given: something on
   * it waits for a person. Its value comes from `@12-apps/ui/box-extras`
   * (`halo={breathingHalo('danger')}`), so an app that draws none ships none.
   * It takes no room and replaces a `doneRing`. With less motion it stands still.
   */
  halo?: BoxHalo;
  /** The ring drawn only while the box holds the KEYBOARD focus (`:focus-visible`; web). */
  focusRing?: BoxRing;
  /** How see-through the whole box is, from 0 (gone, still laid out) to 1 (the default); it wins over `inert`'s dim. */
  opacity?: number;
  /**
   * Draws the box this many times its size (`0.5` is half) without moving
   * anything around it: the layout keeps the unscaled box. About
   * `transformOrigin`, the centre by default.
   */
  scale?: number;
  /** The point `scale` grows from: `'top left'` keeps the top-left corner where it is. */
  transformOrigin?: BoxTransformOrigin;
  width?: BoxSize;
  /** Also a {@link BoxLengthExpression}, for what a bar leaves of the page (`calc(100dvh - var(--bar-height, 0px))`): web only, native leaves it out and warns in development. */
  height?: BoxSize | BoxLengthExpression;
  /** The ceiling a growing box stops at across. */
  maxWidth?: BoxSize;
  /**
   * The ceiling a growing box stops at down the page; `scroll` keeps the rest
   * in reach. A number above 1 is px (dp on native) and never follows the type
   * scale, as MUI reads it; 1 or less is that fraction of the parent.
   * `{ viewportMinus: 96 }` is the viewport's height less 96px. `minHeight`
   * wins when the two conflict.
   */
  maxHeight?: BoxMaxHeight;
  /** Width over height (`16 / 9`, `1`): the box's other side follows the one that is set. */
  aspectRatio?: number;
  /** `hidden` clips the children to the box (and its `radius`). */
  overflow?: 'hidden';
  /** Clip across only (a row that must not scroll sideways); native has one `overflow` and clips both. */
  overflowX?: 'hidden';
  /** Clip down only; native has one `overflow` and clips both. */
  overflowY?: 'hidden';
  /**
   * `relative` makes the box the frame its `absolute` children are placed in.
   * `fixed` places it against the viewport (web); native draws it `absolute`, against its parent.
   * `sticky` keeps the box in view at its offset while its parent scrolls past
   * (web); native has none, so the box is drawn in place and its offsets are
   * ignored.
   * `static` is a box in its own place, for one that is `sticky` only at times.
   */
  position?: BoxPosition;
  /** The four offsets at once; a side set on its own wins over it. */
  inset?: BoxOffset;
  /**
   * With `position="sticky"` it also takes a CSS length expression, for a layer
   * that sticks under a bar whose height the page keeps in a custom property:
   * `top="var(--bar-height, 0px)"` ({@link BoxLengthExpression}). Read only
   * there: on any other box, and on native, an expression writes nothing.
   */
  top?: BoxOffset | BoxLengthExpression;
  /**
   * A `sticky` box that takes no room in the flow: what follows starts where
   * the box does and scrolls under it, so a bar that comes and goes moves
   * nothing. It is pulled up by its own `height`, a number or `px(N)`, which it
   * needs; it wins over `mb`. Web only: native draws a sticky box in place, and
   * there it keeps its room (see NATIVE-NOTES). A `below` entry takes it too.
   */
  takesNoRoom?: boolean;
  right?: BoxOffset;
  bottom?: BoxOffset;
  left?: BoxOffset;
  zIndex?: BoxLayer;
  /**
   * Android's `elevation`, for a layer `zIndex` alone does not raise there: it orders the box above lower
   * elevations and draws the platform's shadow under a painted box. Unset (the default), nothing is written,
   * so a `zIndex` box draws as it always has. Ignored on the web and on iOS.
   */
  androidElevation?: number;
  /**
   * An empty box that widens the room a press takes: placed `absolute` inside a control, past its edges,
   * so a press beside the words lands on the control. A device hands a touch only to a view it really
   * draws, and draws none for a box that only lays out, so native keeps this one (`collapsable={false}`).
   * The web writes nothing: an empty element takes a click as it is.
   */
  pressLayer?: boolean;
  /**
   * A function kept on screen but out of reach: dimmed to the theme's disabled opacity (MUI's
   * `action.disabledOpacity`, 0.38), its text not selectable, nothing inside pressable or focusable, and
   * out of the accessibility tree: the web's `inert` and `aria-disabled`, native's `pointerEvents: 'none'`,
   * disabled state and `aria-hidden`. The box's own `opacity` wins: `opacity={0} inert` only holds the room.
   */
  inert?: boolean;
  /** Not drawn and out of the accessibility tree, but still mounted: what it holds keeps its state. */
  hidden?: boolean;
  /**
   * A box the screen moves the focus to from code (`ref.current.focus()`) — the message of a refused
   * save, so a screen reader reads it where the person pressed. It is never a Tab stop and draws no
   * focus ring: the box is a place to land, not a control. The web's `tabIndex={-1}` with no outline;
   * native `tabIndex={-1}`, not one screen-reader element: the controls it holds stay reachable.
   */
  focusable?: boolean;
  /**
   * How far below the scroller's top edge a box brought into view from code (`revealKey`, or the web's
   * `ref.current.scrollIntoView()`) stops, in spacing units like `mt`: a refused write's message keeps its
   * edge off the dialog's. The web's `scroll-margin-top`; on native what `revealKey` keeps.
   */
  scrollMarginTop?: number;
  /**
   * The same room under the box, for one that stands above a bar over the scroller's foot: it stops that far
   * above the bottom edge, and one closer to it than that is moved. The web's `scroll-margin-bottom`; on
   * native what `revealKey` keeps.
   */
  scrollMarginBottom?: number;
  /**
   * Brings the box into view in the scroller around it when it is first drawn with a key and each time the
   * key changes. The same key moves nothing, so count the attempts instead of passing the message: a second
   * refusal in the same words is seen too. A box fully in view moves nothing, and it takes no focus.
   *
   * `{ key, align: 'start' }` puts the box's top at the scroller's top edge instead (`scrollMarginTop` below
   * it), in view or not: a row the screen comes back to, whose content has to be seen and not only its head.
   */
  revealKey?: string | number | BoxReveal;
  /**
   * The room each control INSIDE the box keeps when the focus brings it into view, for a list that scrolls
   * under a bar that sticks to an edge: with it, Tab never stops on a button behind the bar. `top` and
   * `bottom` in spacing units like `mt`, or a CSS length expression when the bar's height is in a custom
   * property. A control's own `scrollMarginTop` wins. Web only: native scrolls no focused control into view.
   */
  controlsScrollMargin?: { top?: BoxScrollMargin; bottom?: BoxScrollMargin };
  testID?: string;
  dataTestId?: string;
}

/** Every prop {@link BoxBaseProps} owns, so a renderer can split them from its own. */
export const BOX_BASE_KEYS = [
  'p', 'px', 'py', 'pt', 'pr', 'pb', 'pl',
  'm', 'mx', 'my', 'mt', 'mr', 'mb', 'ml',
  'gap', 'rowGap', 'columnGap', 'direction', 'align', 'justify', 'wrap', 'flex', 'grow', 'shrink', 'basis',
  'flow', 'plain', 'text', 'hover', 'divided', 'share', 'hideWhenEmpty', 'alignSelf', 'bg', 'bgStep', 'tint', 'radius', 'corners', 'bordered', 'borderColor', 'borderStep', 'borderAlpha', 'borderWidth', 'borderStyle', 'transition', 'columns', 'rows', 'autoRows', 'container', 'below',
  'shadow', 'bgFade', 'outline', 'doneRing', 'halo', 'focusRing', 'cursor', 'opacity', 'grayscale', 'scale', 'transformOrigin', 'overflowX', 'overflowY', 'width', 'height', 'minHeight', 'minWidth', 'maxWidth', 'maxHeight', 'aspectRatio',
  'overflow', 'position', 'takesNoRoom', 'bleed', 'inset', 'top', 'right', 'bottom', 'left', 'zIndex', 'androidElevation', 'pressLayer', 'area', 'scroll', 'inert', 'focusable', 'scrollMarginTop', 'scrollMarginBottom', 'revealKey', 'controlsScrollMargin', 'testID', 'dataTestId',
] as const satisfies readonly (keyof Omit<BoxBaseProps, 'children'>)[];

/** An `inert` box's opacity where the theme names none (MUI's default `action.disabledOpacity`); the web reads the host theme's own. */
export const BOX_INERT_OPACITY = 0.38;
