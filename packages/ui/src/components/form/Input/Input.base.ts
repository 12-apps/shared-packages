import type { HTMLInputTypeAttribute, ReactNode } from 'react';

import type { SizeValue } from '../../../tokens/vocabulary';
import type { TextAlign, TextWeight } from '../../typography/Text/Text.base';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR — and nothing else.
 *
 * No MUI and no react-native here on purpose: this file is in BOTH declaration
 * outputs (`dist/types` and `dist/types-native`), and a native consumer has no
 * `@mui/material` to resolve a type import against. See `Button.base.ts`.
 */
export type InputVariant = 'outlined' | 'filled' | 'glass' | 'underline' | 'gradient';
export type InputSize = SizeValue;
/** How the field flags its content: `error` is invalid, `warning` is in doubt but accepted. */
export type InputTone = 'error' | 'warning';

/**
 * The contract both renderers honour.
 *
 * `value`, `defaultValue` and the handlers are NOT here. Their NAMES are the
 * same on both sides, but a web `value` is `string | number | readonly
 * string[]` and a native one is a `string`, so each side inherits its own from
 * the element it wraps — the same rule `Button.base.ts` applies to `onClick`.
 *
 * `type` keeps the full `HTMLInputTypeAttribute` union rather than the seven
 * kinds a native field can honour: narrowing it would reject the `type="date"`
 * and `type="time"` call sites the web already has (FUT-729). A native `Input`
 * maps `text`, `search`, `email`, `tel`, `url`, `number` and `password` onto
 * the keyboard and secure-entry props and treats every other type as text.
 */
export interface InputBaseProps {
  /** The visual variant of the field. */
  variant?: InputVariant;

  /** A step of the house size scale. */
  size?: InputSize;

  /** What the field collects; on native it picks the keyboard and secure entry. */
  type?: HTMLInputTypeAttribute;

  /** The label above (native) or inside (web) the field. */
  label?: string;

  placeholder?: string;

  /** Paints the field, the label and the helper text in the danger hue. */
  error?: boolean;

  /**
   * `'warning'` paints the field, the label and the helper text in the warning
   * hue, for a value that is in doubt but still accepted. It is NOT announced as
   * invalid (no `aria-invalid`). `error` wins when both are set.
   */
  tone?: InputTone;

  /** The line under the field: the error message, or a hint. */
  helperText?: string;

  /** Content before the value — an icon, a currency symbol. */
  startAdornment?: ReactNode;

  /** Content after the value. Replaced by the spinner while `loading`. */
  endAdornment?: ReactNode;

  /**
   * Where the typed value and the placeholder sit across the field: `Text`'s own
   * `align`, for a column of amounts that ends on one edge. Unset is the platform's own start side.
   */
  align?: TextAlign;

  /** How heavy the typed value and the placeholder are drawn: `Text`'s own `weight`. Unset is the field's regular type. */
  weight?: TextWeight;

  /** Draw every digit of the typed value and the placeholder the same width, so an amount does not jitter as it is typed. */
  tabularNums?: boolean;

  /** Stretch to the width of the parent. Defaults to true, as MUI's does not. */
  fullWidth?: boolean;

  /** The label animates into the border rather than sitting over the field. */
  floating?: boolean;

  /** A halo of the primary hue around the field, stronger while focused. */
  glow?: boolean;

  /** A bar behind the field that pulses outward every two seconds. */
  pulse?: boolean;

  /** Fades the field, makes it inert and puts a spinner where the end adornment goes. */
  loading?: boolean;

  disabled?: boolean;

  readOnly?: boolean;

  /**
   * The field's name in a web form: what a form sends the value under, and what
   * a password manager reads. A device has no form, so natively it does nothing.
   */
  name?: string;

  required?: boolean;

  autoFocus?: boolean;

  /**
   * Takes the focus as the field mounts, and keeps asking frame after frame
   * (about half a second) until it has it once: unlike `autoFocus`, it holds
   * while a sheet or a popover the field sits in is still sliding in. Once it
   * has had the focus it never takes it back from where the person moved it.
   */
  focusOnMount?: boolean;

  /**
   * What the person's Enter means: on the web, a bare Enter keydown in the
   * field's own input (Shift, Ctrl, Alt or Meta+Enter is not a submit, nor an
   * Enter an input method is composing, `isComposing` or keyCode 229, nor one
   * from an adornment's button); on a device, the keyboard's return key
   * (`onSubmitEditing`). A multiline field never submits (its Enter is a new
   * line), and a read-only, disabled or loading field never does either. The
   * field keeps the focus, and on the web the Enter does not also submit a
   * form around it. With `type="search"` a device's keyboard labels that key
   * "search".
   */
  onSubmit?: () => void;

  maxLength?: number;

  testID?: string;

  dataTestId?: string;
}
