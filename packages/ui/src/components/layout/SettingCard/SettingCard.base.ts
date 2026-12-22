import type { ReactNode } from 'react';

import type { SettingSwitchCopy } from '../../../copy';
import type { ColorValue } from '../../../tokens/vocabulary';

/**
 * The props both renderers take, with no MUI and no react-native in them. The
 * web adds `className` and `sx` (`SettingCard.types.ts`), native adds `style`
 * (`SettingCard.types.native.ts`).
 */

/**
 * What a save handler may return. A promise holds the card in its saving
 * state until it settles; a rejection is the failure path. A plain return is
 * a synchronous success.
 */
export type SettingSaveResult = void | Promise<unknown>;

/**
 * Turns whatever a rejected save threw into the sentence the card shows.
 * Return `undefined` to fall back to the copy's `saveFailed`. The card never
 * renders an `Error.message` on its own: that string is usually written for a
 * developer, in the developer's language.
 */
export type SettingErrorFormatter = (error: unknown) => string | undefined;

/** The heading level a card's title renders at, so it fits the page outline. */
export type SettingHeadingLevel = 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

/** What every card in the family shares, whichever renderer draws it. */
export interface SettingSurfaceBaseProps {
  /** The setting's name. Also the accessible name of the card's region. */
  title: string;
  /** The heading level of `title`. Defaults to `h3`. */
  headingLevel?: SettingHeadingLevel;
  /** A decorative glyph before the title. */
  icon?: ReactNode;
  /** A separately focusable action beside the heading, available in every card state. */
  titleAction?: ReactNode;
  /** Maps a rejected save to the sentence shown; see {@link SettingErrorFormatter}. */
  formatError?: SettingErrorFormatter;
  /** Root test id. Parts derive theirs from it (`<id>-edit`, `<id>-save`, …). */
  dataTestId?: string;
}

/** What a card driven by a switch adds: the persisted value and how a flip is saved. */
interface SettingSwitchBaseProps extends SettingSurfaceBaseProps {
  /** The saving and failure words. REQUIRED — no default copy. */
  copy: SettingSwitchCopy;
  /** Explanation under the title. Read to screen readers as the switch's description. */
  summary?: ReactNode;
  /** The persisted value. The switch shows the flip optimistically while it saves, then this again. */
  checked: boolean;
  /**
   * Persist a flip. The switch shows the new value and a saving state while a
   * returned promise is pending; a rejection reverts it and shows the error.
   */
  onChange: (checked: boolean) => SettingSaveResult;
  /** Disables the switch. */
  disabled?: boolean;
  /**
   * The house colour of the switch while it is on (FUT-6181). Defaults to
   * `primary`, the colour every switch had before the prop existed. A brand
   * whose primary means something else on a settings screen (a red that reads
   * as "danger") names another: `success`, `neutral`, …
   */
  color?: ColorValue;
}

/**
 * `card` draws the surface; `row` draws the same content flat, for a
 * dependent row inside a `SettingGroup` (a card inside a card reads as two
 * subjects).
 */
export type SettingToggleVariant = 'card' | 'row';

export interface SettingToggleBaseProps extends SettingSwitchBaseProps {
  /** Defaults to `card`. */
  variant?: SettingToggleVariant;
}

export interface SettingGroupBaseProps extends SettingSwitchBaseProps {
  /**
   * Why the dependent rows are inactive while the main switch is off —
   * "Turn on notifications to choose which ones you get". Shown only then.
   */
  inactiveHint: string;
  /** The dependent rows. Stay rendered while the main switch is off, dimmed and inert. */
  children: ReactNode;
}
