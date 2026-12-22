import type { ReactNode } from 'react';

import { STATUS_WORD_INK_STEP, STATUS_WORD_INK_STEPS, STATUS_WORD_MIN_CONTRAST } from './SettingsLayout.metrics';
import { darken, getContrastRatio, lighten } from '../../../tokens/color';

/**
 * How an entry is doing, as a marker beside its label.
 *
 * The host RESOLVES this — the rail never derives it from the screen behind the
 * row. A settings shell cannot know whether "Endereço" counts as configured, and
 * a rail that guesses disagrees with the screen the moment the rule moves.
 *
 * - `ok` — set up and working.
 * - `off` — exists, switched off.
 * - `new` — never opened. Drawn as a hollow ring in the primary colour: not
 *   visiting a section yet is not a fault, so it is not red.
 * - `attention` — needs the viewer to act, and is neither late, failed nor money
 *   owed. Drawn in `warning.main` (amber), and the one status that carries a
 *   VISIBLE word beside its marker ({@link SettingsNavItem.statusText}), so a
 *   reader who cannot tell amber from the other dots still finds the row. The
 *   row stays where it is: the rail never reorders for a status.
 * - `locked` — the plan does not include it, so it has no configuration state at
 *   all. Rendered as a padlock rather than a coloured dot for exactly that
 *   reason: a locked row is not "off", and colouring it grey would say it is.
 */
export type SettingsNavStatus = 'ok' | 'off' | 'new' | 'attention' | 'locked';

/**
 * A single navigable configuration entry inside a {@link SettingsNavGroup}. The
 * `id` drives the active highlight and `data-testid`; `label` (plus optional
 * `keywords`) is what the rail search field matches against.
 */
export interface SettingsNavItem {
  /** Stable id — drives the active highlight + `data-testid`; never derived from `href`. */
  id: string;
  /** Visible label; also matched (case-insensitive) by the search field. */
  label: string;
  /** Optional leading icon. */
  icon?: ReactNode;
  /** Optional link target. The web draws a link only with a `linkComponent` too; native needs the `href` alone. */
  href?: string;
  /** Extra search terms so an item is findable beyond its visible label. */
  keywords?: string[];
  /** Host-resolved situation marker. Omit to render no marker at all. */
  status?: SettingsNavStatus;
  /**
   * What the marker MEANS, in the host's language — "Ligado", "Não visitado",
   * "Incluído no plano Pro". Rendered as text only a screen reader reaches, so
   * colour is never the sole carrier of the meaning. Required alongside
   * `status`: a marker nobody can name is decoration.
   */
  statusLabel?: string;
  /**
   * A short VISIBLE word beside the marker, in the host's language — "Pending".
   *
   * Drawn for `attention` only, and ignored for every other status: those are
   * background a rail repeats on most rows, and a word on each would bury the
   * one that needs action. Keep it to a word or two; the full sentence belongs
   * in `statusLabel`, which a screen reader hears instead of this (the word is
   * hidden from it, so nothing is read twice). Without a `statusLabel`, the word
   * becomes the hidden label too.
   */
  statusText?: string;
  /**
   * Render the entry as inert text rather than a control.
   *
   * For a row that is listed but not reachable from here. It is deliberately not
   * a disabled button: disabled says "you cannot", and the honest statement is
   * "not from this screen".
   */
  inert?: boolean;
}

/** A labelled category grouping related items in the left rail. */
export interface SettingsNavGroup {
  /** Stable id for the group header's `data-testid`. */
  id: string;
  /** Category header label (uppercased in the rail). */
  label: string;
  /** Optional one-line description shown under the header. */
  description?: string;
  /** The subcategories/items in this group. */
  items: SettingsNavItem[];
}

/** What both renderers' status marker takes. */
export interface SettingsStatusMarkerBaseProps {
  /** Which situation to draw. */
  status: SettingsNavStatus;
  /** What it means, in the host's language — the only carrier a screen reader gets. */
  label?: string;
  /** Test id of the marker element. */
  testId?: string;
}

/** What both renderers' visible status word takes. */
export interface SettingsStatusWordBaseProps {
  /** The word, in the host's language. */
  text: string;
  /** Test id of the word. */
  testId?: string;
  /** Lead the word with a middle dot, for a word that follows a label inline (the chip). */
  separated?: boolean;
}

/** What both renderers' section strip takes. */
export interface SettingsSectionChipsBaseProps {
  /** The sibling sections to offer — usually the open item's own group. */
  items: SettingsNavItem[];
  /** Which one is open. */
  activeItemId?: string;
  /** Accessible name of the strip, in the host's language. */
  ariaLabel: string;
  onSelectItem?: (id: string) => void;
  testIdPrefix: string;
}

/**
 * The visible word an item carries beside its marker, or `undefined` for none.
 *
 * Only `attention` draws one. The other situations are background information
 * a rail repeats on most rows, and a word on each of them would be the noise
 * the attention word exists to stand out from.
 */
export function visibleStatusWord(
  item: Pick<SettingsNavItem, 'status' | 'statusText'>,
): string | undefined {
  if (item.status !== 'attention') return undefined;
  const word = item.statusText?.trim();
  return word ? word : undefined;
}

/** What the marker MEANS for this item: its `statusLabel`, else the visible word. */
export function statusMeaning(item: Pick<SettingsNavItem, 'status' | 'statusLabel' | 'statusText'>): string | undefined {
  return item.status === undefined ? undefined : (item.statusLabel ?? visibleStatusWord(item));
}

/**
 * The strip's identity: it changes when a section is added, removed or moved,
 * not when the host rebuilds the array.
 *
 * Joined on NUL as the ESCAPE `'\u0000'`, which it must stay: a literal NUL
 * byte works the same and makes git treat this file as binary.
 */
export function chipIdsKey(items: readonly SettingsNavItem[]): string {
  return items.map((item) => item.id).join('\u0000');
}

/** The colours the visible word's ink is chosen from; both themes' palettes have them. */
export interface StatusWordPalette {
  readonly mode: 'light' | 'dark';
  readonly warning: { readonly light: string; readonly dark: string };
  readonly text: { readonly primary: string };
}

/**
 * The word's ink: the darker step of `warning` on a light surface, the lighter
 * on a dark one, since `warning.main` itself is tuned to be a FILL. A theme
 * whose step still reads under 4.5:1 on any surface the word sits on (MUI's
 * default `warning.dark`, #e65100, is 3.79:1 on white) gets it moved towards
 * black, or white in dark mode, until it passes on all of them, and falls back
 * to the body text colour if no step does. `surfaces` is a function because a
 * colour it cannot decompose throws there too. `min` is the theme's declared
 * `contrast.text`, 4.5 where it states none.
 */
export function readableStatusInk(
  palette: StatusWordPalette,
  surfaces: () => readonly string[],
  min: number = STATUS_WORD_MIN_CONTRAST,
): string {
  const dark = palette.mode === 'dark';
  const start = dark ? palette.warning.light : palette.warning.dark;
  try {
    const grounds = surfaces();
    const passes = (ink: string): boolean =>
      grounds.every((ground) => getContrastRatio(ink, ground) >= min);
    for (let step = 0; step <= STATUS_WORD_INK_STEPS; step += 1) {
      const shift = step * STATUS_WORD_INK_STEP;
      const ink = step === 0 ? start : dark ? lighten(start, shift) : darken(start, shift);
      if (passes(ink)) return ink;
    }
    // Nothing on the ramp passes: the body text colour, which the theme already pairs with the panel.
    return palette.text.primary;
  } catch {
    // A colour this cannot decompose (a CSS variable): trust the theme's step.
    return start;
  }
}
