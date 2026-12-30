import type { ReactNode } from 'react';

import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR — and nothing else.
 *
 * This file imports no MUI and no react-native, on purpose: it is in BOTH
 * declaration outputs (`dist/types` and `dist/types-native`), and a native
 * consumer has no `@mui/material` to resolve a type import against.
 */
/**
 * `soft` is a status chip's look: the colour's tint for a ground and, for ink,
 * its dark step in light mode (warning's darkened a step further) and its light
 * step in dark mode (4.5:1 on the tint either way), so a row of states reads
 * without a row of solid blocks.
 */
export type ChipVariant = 'filled' | 'outlined' | 'soft';

/**
 * The house size scale, abbreviated like every other component's.
 *
 * `Avatar`, `Badge`, `Progress`, `Input`, `Modal` and `Dialog` all use `sm`/`md`;
 * this was `'small' | 'medium'`, MUI's spelling, and the sole outlier in the
 * package. That was not merely inconsistent — callers wrote `size="sm"` because
 * every neighbouring component taught them to, it type-checked against the old
 * `ChipSize` nowhere and reached MUI as an unknown value, and the chip silently
 * rendered at the default `medium`. Twelve of them are doing that today.
 *
 * All five stops, and `Chip.tsx` draws them: MUI gives a chip two heights, so
 * `xs`/`sm` map to small and `md` and up to medium. Offering fewer than five
 * here is what made callers write `size="sm"` against a type that did not have
 * it — the scale is the vocabulary, and a component that speaks a dialect of it
 * is the problem, not the solution.
 */
export type ChipSize = SizeValue;

/**
 * The colours a chip can draw — THE HOUSE VOCABULARY, identical to `ButtonProps`.
 *
 * `danger` and `neutral` are ours; the rest are MUI's own names already. That is
 * the same sentence `Button.tsx` carries, and deliberately so: `Button`, `Alert`,
 * `Text`, `Heading`, `Paragraph` and `Blockquote` all speak this vocabulary, so a
 * chip is the odd one out if it does not.
 *
 * This prop was `string`, and the widening was not free. `danger` — the house
 * word for the destructive meaning, and what every neighbouring component
 * accepts — reached MUI as an unknown value and fell back to the default grey.
 * The chip that most needed emphasis rendered without any, and nothing said so.
 *
 * The fix is NOT to reject `danger`. Rejecting it would punish a caller for
 * using the vocabulary the rest of the system taught them. The fix is for the
 * chip to speak it and translate at the MUI boundary, exactly as `Button` does.
 */
export type ChipColor = ColorValue;

/** The label weights a chip takes past its own: 700 and 800, `Text`'s `bold` and `extrabold`. */
export type ChipWeight = 'bold' | 'extrabold';

export interface ChipBaseProps {
  /** Text content displayed in the chip */
  label: string;

  /** Visual style variant */
  variant?: ChipVariant;

  /** Size of the chip */
  size?: ChipSize;

  /** Theme color token. See {@link ChipColor} for why this is a closed set. */
  color?: ChipColor;

  /** Source URL for avatar image */
  avatarSrc?: string;

  /** Custom avatar React node (overrides avatarSrc) */
  avatar?: ReactNode;

  /** Leading icon React node */
  icon?: ReactNode;

  /** Current selection state */
  selected?: boolean;

  /** Enables selection toggle capability */
  selectable?: boolean;

  /** Shows delete button */
  deletable?: boolean;

  /** Disables all interactions */
  disabled?: boolean;

  /**
   * Click/selection handler. The name is the web's on both sides; the native
   * chip also answers to `onPress`, as `Button` does.
   */
  onClick?: () => void;

  /**
   * The 40px tap-target floor for a chip that acts (docs: the touch floor):
   * on the web the chip draws at least 40px tall below the `sm` breakpoint and
   * at its own height above it; on native, a phone, the press area reaches
   * 40px round the pill (NATIVE-NOTES.md). A chip that does not act is left as is.
   */
  tapFloor?: boolean;

  /**
   * The label's weight: `bold` sets it in 700 (the prop and value `Button` and
   * `Link` take), `extrabold` in 800 (`Text`'s word for it), for a label read
   * from across a room. For a chip that names where a sequence stands (a step
   * list, a status) rather than one tag among many; unset, the chip's own weight.
   */
  weight?: ChipWeight;

  /**
   * The label's type size in design px, as `Text`'s px `size` takes it (`rem` on
   * the web, dp on native); unset, MUI's 13px. The pill grows round it only
   * when `inline`, whose height follows its label; a chip in a row keeps its
   * own height, so a size past it belongs on an inline chip.
   */
  labelSize?: number;

  /**
   * A label that does not fit breaks onto more lines inside the chip, which grows
   * with it, so a long pt-BR status is read whole; a word wider than the chip
   * breaks inside it. Unset, the label is one line ending in an ellipsis. The
   * chip needs a width to wrap in: a parent that caps it. The name and meaning
   * of `Button`'s and `Link`'s.
   */
  wrapLabel?: boolean;

  /**
   * Sets the chip in a running line of text rather than in a row of its own:
   * a pill as tall as its label, 10px from the word before
   * it and raised 4px off the baseline, the label unpadded inside 12px of side
   * padding. An OUTLINED inline chip draws its border 2px wide in the label's
   * own ink (the colour's `main`, a `neutral` chip's body ink), so the ring
   * reads as the word's frame. A status inside a sentence: "Pizza · Cancelado".
   */
  inline?: boolean;

  /**
   * Draws an OUTLINED chip's border dashed, in the colour's `main` (a `neutral`
   * chip in `text.secondary`) so it reads at 3:1 on the page: a tag for
   * something not live (a paper-only station, a draft), whose label says so
   * too: a dashed border reaches no assistive technology. Ignored on `filled`
   * and `soft`, which have no border to dash.
   */
  dashed?: boolean;

  /** Delete action handler */
  onDelete?: () => void;

  /**
   * The delete control's accessible name, on the web and on React Native;
   * defaults to `UI_LABELS['en-US'].common.delete`. Name the item it removes
   * (`"Remove <label>"`) when several chips sit side by side.
   */
  deleteLabel?: string;

  /** Test ID for component testing */
  dataTestId?: string;

  /** React Native's spelling of {@link ChipBaseProps.dataTestId}. */
  testID?: string;
}
