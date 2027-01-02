import type * as React from 'react';

import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import type { BoxBorderColor, BoxBorderStyle } from '../../layout/Box/Box.base';
import type { BoxPx } from '../../layout/Box/box-px';
import type { TextSize } from '../../typography/Text/Text.base';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR — and nothing else.
 *
 * This file imports no MUI and no react-native, on purpose: it is in BOTH
 * declaration outputs (`dist/types` and `dist/types-native`), and a native
 * consumer has no `@mui/material` to resolve a type import against.
 */
export type ButtonVariant = 'solid' | 'outline' | 'ghost' | 'text' | 'glass' | 'gradient';

/** The label's weight. */
export type ButtonWeight = 'medium' | 'bold';

/**
 * The button as a progress bar (`Button`'s `progress`): `fraction` 0–1 fills it
 * left to right, `null` shows a spinner; `label` replaces the children and says
 * what the button is waiting for ("Sending photo · ~5 s").
 */
export interface ButtonProgress {
  fraction: number | null;
  label: string;
}

/**
 * What a button changes while its CONTAINER is narrower than `width` (design
 * px), as `Box`'s `below` reads it: `container` names the ancestor `Box` (its
 * `container` prop); unset, the nearest one answers. The height stays the
 * size's.
 */
export interface ButtonBelow {
  width: number;
  container?: string;
  /** `dense`, only under the width. */
  dense?: boolean;
  /**
   * The size of the svg in the `icon` slot under the width (`xs`: 16px). Web
   * only, and only an svg sized in em (an MUI `SvgIcon`, the lib's `Icon`): one
   * with a fixed `width` and `height` does not move. Native accepts it and
   * changes nothing (see `NATIVE-NOTES.md`).
   */
  iconSize?: SizeValue;
  /** The label's size under the width: a step of the type scale, or design px (`12`). */
  labelSize?: TextSize;
}

/**
 * A soft signal ground a button can be told it sits on: the names `Box`'s
 * `bg` paints them by, as `softGround` takes them.
 */
export type SoftGroundName = 'soft-success' | 'soft-warning' | 'soft-danger' | 'soft-info';

/**
 * The contract both renderers honour. Handlers are NOT here: their names are
 * the same on both sides (`onClick`, `onFocus`, `onBlur`) but their event types
 * are the renderer's own, so each side declares them beside its own extras.
 *
 * `Ground` and `OneLine` are the values of `@12-apps/ui/button-extras`, each
 * renderer's own: a button that uses neither does not ship what they do.
 */
export interface ButtonBaseProps<Ground = never, OneLine = never> {
  /**
   * The variant of the button
   */
  variant?: ButtonVariant;

  /**
   * The color of the button
   */
  color?: ColorValue;

  /**
   * The soft ground the button sits on, when it is not the page or the paper:
   * the `bg` of the `Box` around it (`<Box bg="soft-success">` holds
   * `<Button ground={softGround('soft-success')}>`, from
   * `@12-apps/ui/button-extras`). A button with no fill of its own
   * (`outline`, `text`, `ghost`, `glass`) then holds its label at 4.5:1 and
   * its edge at 3:1 on that ground, at rest and hovered or pressed, and its
   * keyboard ring takes the ground for its halo. A `solid` or `gradient`
   * button reads its own fill and is unchanged. No context carries a ground:
   * unset, the button is held against the page and the paper, as before.
   */
  ground?: Ground;

  /**
   * The size of the button
   */
  size?: SizeValue;

  /**
   * Whether the button is in loading state
   */
  loading?: boolean;

  /**
   * Icon to display in the button
   */
  icon?: React.ReactNode;

  /**
   * Position of the icon
   */
  iconPosition?: 'left' | 'right';

  /**
   * Whether the button should have a glow effect
   */
  glow?: boolean;

  /**
   * Whether the button should have a pulse animation
   */
  pulse?: boolean;

  /**
   * Whether to show ripple effect on click
   */
  ripple?: boolean;

  /**
   * Whether the button is in active state
   */
  active?: boolean;

  disabled?: boolean;

  /**
   * Fills the room across its container. Web: MUI's `fullWidth` (`width:
   * 100%`). Native: stretched in a column. In a row it fills only as a direct
   * child of a `Box` or `Stack` laid out as a row, where it grows from its
   * label's width into the room nothing else holds, and two such buttons share
   * that room. An `inline` button keeps its label's width in a row: it is not
   * filled. So does a button where a sibling asks for the room
   * (`flex` or `grow`) or is one the row cannot read (any component but `Box`,
   * `Stack`, `Text`, `Button` and React Native's `View`, `Text`, `Image`,
   * `Pressable` and `TextInput`, or a generator, `Set` or context), where it has
   * a `width` of its own, and in a row drawn by anything else (a bare `View`).
   */
  fullWidth?: boolean;

  /**
   * The button's own share of a row's free room, a `Box`'s `flex`: `1` starts
   * from nothing and takes what its neighbours leave, so none of them is
   * squeezed, where `fullWidth` asks for the whole row. Without it the button
   * is as wide as its label.
   */
  flex?: number;

  /**
   * A press leaves the keyboard focus where it was. On the web the button
   * cancels its `mousedown`'s default — the step that moves focus onto it —
   * so the field the person (or a card reader typing into it) was writing in
   * keeps the caret, while the click still fires and Tab and Enter still reach
   * the button as before. On native it does nothing: a press on a device does
   * not take the focus from a text input (see `NATIVE-NOTES.md`).
   */
  keepFocus?: boolean;

  /**
   * Underlines the label, keeping the button's own label type — its weight,
   * letter-spacing, line-height and ink — so a text action ("Desfazer") can
   * stay a plain string, which is also its accessible name. The line is drawn
   * in the label's ink, so it greys with a disabled button; while loading the
   * spinner stands over the label as usual. Web: `text-decoration: underline`,
   * hover included; native: `textDecorationLine: 'underline'` on the label.
   */
  underline?: boolean;

  /**
   * The label's weight: `medium` (the default, 500) or `bold`, the theme's
   * bold (MUI's `typography.fontWeightBold`, 700). For the one action a block
   * exists for, drawn heavier than the actions around it.
   */
  weight?: ButtonWeight;

  /**
   * A floor under the button's height, in design px: `40` keeps a 40px touch
   * target where a compact density or a host theme would draw the size
   * shorter. It never lowers the size's own height.
   *
   * `'px(40)'` is not a floor under the size but the height itself: 40px at
   * every density, type scale and size, taller only for a label that needs it.
   * An icon-only button is that wide at least, too.
   */
  minTapHeight?: number | BoxPx;

  /**
   * The label's size in place of the size's own: a step of the type scale, or
   * design px (`13`). It follows the type scale and the reader's text size, as
   * the size's own does. `below.labelSize` wins under its width. Nothing on an
   * `inline` button.
   */
  labelSize?: TextSize;

  /**
   * The inline padding on both sides in place of the size's own: design px
   * (`8`), or `'px(8)'` for exactly 8px at every density and type scale. It
   * wins over `dense` (`below.dense` wins under its width), and an icon-only
   * button, which has none of its own, draws it. Nothing on an `inline` button
   * nor with `tapSize`.
   */
  paddingX?: number | BoxPx;

  /**
   * The padding above and below the label, in design px (`6`), or `'px(6)'`
   * for exactly 6px at every density and type scale; the size's own is none.
   * The size's height (or `minTapHeight`) stays the floor, so it shows once
   * the label outgrows that floor: two lines, or text at 200%. It stands
   * beside `paddingX` and `dense`, on an icon-only button too. Nothing on an
   * `inline` button nor with `tapSize`.
   */
  paddingY?: number | BoxPx;

  /**
   * A text action that sits inside a line of text ("Loja 123 · Copiar
   * endereço"): on the web it takes the sentence's own type (`font: inherit`),
   * no padding and no minimum width, on the text's baseline. On a phone or a
   * touch screen (a viewport under `md`, or a coarse pointer) it takes its own
   * line instead, as wide as its label and 40px tall, so a fingertip reaches
   * it (docs RESPONSIVE §4.2); a separator before it leaves on the same rule
   * (`Box` `below` `{ phoneOrTouch: true, hidden: true }`). Native is always a
   * touch screen: its own 40px line, as wide as its label. Pair it with
   * `variant="text"` and, for a link's look, `underline`.
   */
  inline?: boolean;

  /**
   * The least width of an `inline` button where it takes its own 40px line (a
   * phone or a touch screen; always on native), in design px or `'px(N)'`:
   * `40` keeps a target a fingertip reaches under a name as short as "Sul",
   * the label centred in it (`labelAlign`). Beside a mouse the button stays as
   * wide as its label, and a label wider than it changes nothing. Nothing on a
   * button that is not `inline`, whose size has a minimum width of its own.
   */
  minTapWidth?: number | BoxPx;

  /**
   * Where the icon and the label sit in a button wider than they are:
   * `center` (the default) or `start`, for options read as a list. They move
   * together, a label on several lines aligns every line the same way, and the
   * place holds while loading.
   */
  labelAlign?: 'start' | 'center';

  /**
   * A label that does not fit breaks onto more lines inside the button, so a
   * long pt-BR action is read whole. Web: what the label already does, so it
   * changes nothing there. Native: the label gives way to the button's width
   * and wraps, where it is otherwise one line ending in an ellipsis. The
   * button needs a width to wrap in: give it one (`fullWidth`, or a parent
   * that caps it).
   */
  wrapLabel?: boolean;

  /**
   * `pill`: fully round ends, whatever the theme's field radius. The progress
   * fill, the pulse and the keyboard ring follow the same ends.
   */
  shape?: 'pill';

  /**
   * How the button's border line is drawn, as `Box`'s `borderStyle`: `dashed`
   * for an "add another" action. It shows where the variant draws a border
   * (`outline`, `glass`), at rest, hovered, held, disabled and loading.
   */
  borderStyle?: BoxBorderStyle;

  /**
   * The colour the button's border rests in, as `Box`'s `borderColor`:
   * `divider` draws it as quiet as the rules around it, in place of the
   * variant's own (the field border of a neutral `outline`). Shows where the
   * variant draws a border (`outline`, `glass`). Hovered, pressed, disabled and
   * loading keep the variant's.
   */
  borderColor?: Extract<BoxBorderColor, 'divider'>;

  /**
   * The button as a square of this many design px (`44`: a stepper's "+"),
   * with no padding and no minimum width, its label or icon centred. For a
   * one-character label or an icon whose square is not the size's own height.
   * It wins over `minTapHeight`, `fullWidth` and `dense`; an `inline` button
   * ignores it. Web: through the type scale; native: the number. `'px(40)'`:
   * exactly 40px on the web too, at every density and type scale.
   */
  tapSize?: number | BoxPx;

  /**
   * The size's inline padding one step down (`sm` draws 8px where it draws
   * 12px), for a labelled button in a tight row. The height, the type and the
   * minimum width stay the size's. Nothing on an icon-only or `inline` button,
   * which have no inline padding, nor with `tapSize`.
   */
  dense?: boolean;

  /**
   * One of several equal parts of a row or a grid (a day of the week, a
   * preset): the button is as wide as the place its parent gives it, with no
   * minimum width and no inline padding, so the places stay equal whatever the
   * labels say. Wins over `paddingX` and `dense`. Nothing with `tapSize` nor on
   * an `inline` button. The height stays the size's, `minTapHeight` included.
   */
  equalPart?: boolean;

  /**
   * What the button changes while a container is narrower than a width (see
   * {@link ButtonBelow}): dense padding, a smaller label and, on the web, a
   * smaller icon, for an action on a card that can be narrow. The web writes
   * one container query; native reads the container box's measured width. At
   * the width exactly nothing changes; with no container around the button,
   * nothing does either.
   */
  below?: ButtonBelow;

  /**
   * The label stays on one line. Web: `white-space: nowrap`, where a label
   * otherwise breaks when its button is squeezed, and the button clips it.
   * With `oneLine` (from `@12-apps/ui/button-extras`) in place of `true`, a
   * label its button is too narrow for first uses the side padding, then ends
   * in an ellipsis; the icon and the spinner keep their size. An element child
   * is not cut: give a `Text` its own `truncate`. Native: nothing to add in
   * either form, a label is already one line there, cut at the padding. It
   * wins over `wrapLabel` on both renderers.
   */
  noWrap?: boolean | OneLine;

  children?: React.ReactNode;

  /**
   * Test ID for testing purposes
   */
  dataTestId?: string;

  testID?: string;
}
