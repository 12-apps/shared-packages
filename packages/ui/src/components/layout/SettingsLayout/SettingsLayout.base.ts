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
 * - `down` — something in it stopped working and the store has to act: a failure,
 *   not a to-do. Drawn in `error.main` (red), the same size as `attention`, and
 *   like it carries a VISIBLE word ({@link SettingsNavItem.statusText}) and a
 *   spoken label, so red is never the only thing that tells it from `attention`.
 * - `locked` — the plan does not include it, so it has no configuration state at
 *   all. Rendered as a padlock rather than a coloured dot for exactly that
 *   reason: a locked row is not "off", and colouring it grey would say it is.
 */
export type SettingsNavStatus = 'ok' | 'off' | 'new' | 'attention' | 'down' | 'locked';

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
   * Drawn for `attention` and `down` only, and ignored for every other status: those are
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

/**
 * Which width the rail appears at — and, in `drilldown`, where the whole shell
 * changes shape. Below it the list is the page and a chip strip carries the
 * sibling sections; at and above it the rail takes the left column.
 *
 * A raw pixel number is as valid as a breakpoint name, because a settings area's
 * structural switch is a design decision and not always one of five named
 * widths — 1024px, the tablet-landscape switch, is nowhere in MUI's defaults
 * (`lg` is 1200), and rounding to the nearest name would move 176px of
 * behaviour to keep a string tidy.
 */
export type SettingsRailBreakpoint = 'sm' | 'md' | 'lg' | 'xl' | number;

/**
 * How navigation behaves BELOW {@link SettingsLayoutBaseProps.railBreakpoint}.
 *
 * - `switcher` (default) — the rail folds into a collapsed disclosure stacked
 *   above the panel. Backwards-compatible, and right for a shell whose panel is
 *   always the point.
 * - `drilldown` — list first, then screen, with a way back. At the area's index
 *   the LIST is the page; inside a section the panel is the page and a scrollable
 *   chip strip carries its siblings. This is what every mobile settings app
 *   does, and what fits at 375px, where a 300px rail would leave 75px of content.
 */
export type SettingsNavVariant = 'switcher' | 'drilldown';

/**
 * How the rail is drawn once it has its own column: `divided` — a 300px column
 * ruled off from the panel; `card` — a 200px bordered card beside it.
 */
export type SettingsRailVariant = 'divided' | 'card';

/** The exit offered inside the empty-search state, so the dead end has a door. */
export interface SettingsEmptySearchAction {
  /** Button label, e.g. `"Limpar a busca"`. */
  label: ReactNode;
  /**
   * Extra work to do on top of clearing the field. The layout always clears its
   * own query; a host that mirrors the term elsewhere clears that here.
   */
  onClear?: () => void;
}

/**
 * What both renderers' `SettingsLayout` takes: an agnostic, data-driven two-pane
 * settings shell (search + grouped left rail, central panel). It renders
 * navigation from `groups` and the selected screen from `children`; the host
 * owns routing.
 */
export interface SettingsLayoutBaseProps {
  /** Heading shown above the search field (e.g. "Configuração"). */
  title?: ReactNode;
  /** Grouped navigation for the left rail. */
  groups: SettingsNavGroup[];
  /** Id of the currently-open item — highlighted in the rail. */
  activeItemId?: string;
  /** Fired with an item's id when a non-link item is chosen. */
  onSelectItem?: (id: string) => void;
  /** Placeholder for the search field. Defaults to `"Search settings"`. */
  searchPlaceholder?: string;
  /**
   * The term the search field opens with. Uncontrolled — the layout owns the
   * field from there, and typing (or the empty state's exit) changes it.
   *
   * For a host that deep-links into its own settings search (`?q=…`), and for a
   * story or a test that needs to OPEN in a filtered — or empty — state rather
   * than type its way there. A screen named for a state it cannot be opened in
   * is a screen nobody looks at in that state.
   */
  defaultQuery?: string;
  /** Shown when the search matches no items. Defaults to a generic string. */
  emptySearchLabel?: ReactNode;
  /**
   * A way OUT of the empty-search state, rendered inside it.
   *
   * Without one the search that matches nothing is a screen with no next step —
   * the operator's only move is to guess which characters to delete.
   */
  emptySearchAction?: SettingsEmptySearchAction;
  /** The central panel content (the selected configuration screen). */
  children: ReactNode;
  /** Prefix for `data-testid` attributes. Defaults to `"settings"`. */
  testIdPrefix?: string;
  /**
   * Give the rail and the panel a scrollbar EACH, instead of scrolling the
   * page (default `false`).
   *
   * Off by default because it only works where the host has already given this
   * component a definite height — a `100dvh` flex column with the settings area
   * as a `flex: 1; min-height: 0` child is the usual shape. Turned on without
   * that, the percentage heights below resolve against `auto` and the layout
   * collapses, which is why an opt-in beats a clever guess.
   *
   * What it buys, in a settings area with twenty-odd categories: the rail stops
   * scrolling away when you read down a long panel, so the thing you navigate
   * with is still there when you want it. It also makes the PANEL the scroll
   * container, which is what a `position: sticky` toolbar inside `children`
   * needs in order to pin below the host's header rather than at the top of the
   * document.
   */
  fillHeight?: boolean;
  /** Width at which the rail takes its own column. Defaults to `"md"`. */
  railBreakpoint?: SettingsRailBreakpoint;
  /** Narrow-width navigation shape. Defaults to `"switcher"`. */
  navVariant?: SettingsNavVariant;
  /**
   * Whether the rail carries its search field. Defaults to `true`.
   *
   * A settings area with twenty categories needs the field; an area of eight
   * rows a reader takes in at a glance is better without one, which is how a
   * storefront's own account area draws it. Off, the rail shows every group.
   */
  searchable?: boolean;
  /**
   * How the rail is drawn from `railBreakpoint` up. Defaults to `"divided"`
   * (a 300px column ruled off from the panel); `"card"` draws it as a 200px
   * bordered card. Below the breakpoint both look the same.
   */
  railVariant?: SettingsRailVariant;
  /**
   * True when the router is at the area's index rather than inside a section.
   *
   * `drilldown` only. It decides which of the two — the list or the panel — is
   * the page below the breakpoint. On the web both are always in the DOM and
   * only `display` moves, so the two widths cannot drift apart in what they
   * offer; native keeps the panel mounted and draws the list or not.
   */
  atIndex?: boolean;
  /** Where "back" goes in `drilldown`: the area's index. */
  indexHref?: string;
  /** Label on the back control. Defaults to `"Back"`. */
  backLabel?: string;
  /**
   * The navigation's accessible name while `title` is not plain text (a node,
   * or nothing). Defaults to `"Settings"`; a plain-string `title` names it
   * instead, whatever this says.
   */
  navigationLabel?: string;
  /**
   * The open section's own name.
   *
   * Supplying it turns the narrow-width back link into a compact header: a
   * square back button beside the section's name and, optionally, one line
   * about it. That buys back a row on the width with the least of them, and
   * makes the header answer "where am I?" — which the chip strip cannot, since
   * it scrolls and the marked chip can be off-screen.
   *
   * Optional so the plain text link stays the default: a header that grew a
   * title and a description on upgrade would move every existing consumer's
   * first field down the page without them asking.
   */
  sectionTitle?: string;
  /** One line under {@link sectionTitle}. Ignored without it. */
  sectionDescription?: string;
  /**
   * The sibling sections carried by the narrow-width chip strip — usually the
   * open item's own group.
   *
   * On the web the strip lives in the DOM at EVERY width and is hidden by CSS
   * above the breakpoint, alongside the rail that replaces it. That is the
   * whole point: navigation chosen by a JS media query is navigation that can
   * exist at one width and not the other, and nothing catches it. Native has no
   * media query: it draws the strip or the rail from the window's width.
   */
  sectionChips?: SettingsNavItem[];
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
  /** The signal the word is inked in: `warning` for `attention` (the default), `error` for `down`. */
  tone?: StatusTone;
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

/** The signal a status that asks the store to act is drawn in. */
export type StatusTone = 'warning' | 'error';

/**
 * The signal an item's word and chip are toned in, or `undefined` for a status
 * that asks nothing of the store: `attention` is amber, `down` red.
 */
export function statusTone(status: SettingsNavStatus | undefined): StatusTone | undefined {
  if (status === 'attention') return 'warning';
  if (status === 'down') return 'error';
  return undefined;
}

/**
 * The visible word an item carries beside its marker, or `undefined` for none.
 *
 * Only `attention` and `down` draw one. The other situations are background
 * information a rail repeats on most rows, and a word on each of them would be
 * the noise the word exists to stand out from.
 */
export function visibleStatusWord(
  item: Pick<SettingsNavItem, 'status' | 'statusText'>,
): string | undefined {
  if (statusTone(item.status) === undefined) return undefined;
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

/** A signal's two steps the word's ink starts from. */
export interface StatusSignal {
  readonly light: string;
  readonly dark: string;
}

/** The colours the visible word's ink is chosen from; both themes' palettes have them. */
export interface StatusWordPalette {
  readonly mode: 'light' | 'dark';
  readonly warning: StatusSignal;
  readonly text: { readonly primary: string };
}

/**
 * The word's ink: the darker step of `signal` (the palette's `warning` unless
 * given; a `down` word passes the theme's red) on a light surface, the lighter
 * on a dark one, since its `main` is tuned to be a FILL. A theme
 * whose step still reads under 4.5:1 on any surface the word sits on (MUI's
 * default `warning.dark`, #e65100, is 3.79:1 on white) gets it moved towards
 * black, or white in dark mode, until it passes on all of them, and falls back
 * to the body text colour if no step does. `surfaces` is a function because a
 * colour it cannot decompose throws there too.
 */
export function readableStatusInk(
  palette: StatusWordPalette,
  surfaces: () => readonly string[],
  signal: StatusSignal = palette.warning,
): string {
  const dark = palette.mode === 'dark';
  const start = dark ? signal.light : signal.dark;
  try {
    const grounds = surfaces();
    const passes = (ink: string): boolean =>
      grounds.every((ground) => getContrastRatio(ink, ground) >= STATUS_WORD_MIN_CONTRAST);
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
