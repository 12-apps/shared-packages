/** The device's side of `platform.ts`: same names, and what a phone has no such thing for does nothing. */

/** Native draws no sticky box: the detail takes its own height and the page scrolls. */
export const PINS_DETAIL = false;

/**
 * React Native splits a word that does not fit its box, so words ask for their own width: they
 * and the button or chip beside them take a line each when the two do not fit on one.
 */
export const WORDS_BASIS = 'auto';

/** For the same reason a tab that does not fit beside the other moves under it. */
export const WRAPS_TABS = true;

/** React Native ships no clipboard: the host passes `copyText`, and without it the screen offers no copy. */
export const clipboardWrite = undefined;

const ignore = (): void => undefined;

/** Only a pinned pane needs the header's height, and nothing is pinned here. */
export const useHeight = (): [number, (node: unknown) => void] => [0, ignore];

/** No height is held while the next attempts load: there is no list beside the pane to jump. */
export const heightOf: (node: unknown) => number = () => 0;

/** A touch screen moves no keyboard focus between the list and the detail. */
export const focusInView: (node: unknown) => void = ignore;
export const focusInPlace: (node: unknown) => void = ignore;

/** No cap: a block that scrolls inside the page's own scroll is hard to leave on a phone. */
export const useWindowShare: (share: number) => number | undefined = () => undefined;

const NO_KEYS: Record<string, never> = {};

/** A tab is tapped: there are no arrow keys to answer. */
export const useTabKeys: (tabs: readonly string[], tab: string, onTab: (tab: never) => void) => Record<string, never> = () => NO_KEYS;
