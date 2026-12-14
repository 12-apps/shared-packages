/** The parts of a DOM mouse event a link reads; kept structural so this file needs no DOM lib. */
export interface ClickLike {
  readonly button?: number;
  readonly metaKey?: boolean;
  readonly altKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly shiftKey?: boolean;
  readonly defaultPrevented?: boolean;
}

/**
 * Whether a click on an anchor is the router's to handle: a plain primary
 * click nobody cancelled. A modified click (open in a new tab or window, save,
 * download) or a middle click stays the browser's, so the `href` does it.
 */
export function isRouterClick(event: ClickLike): boolean {
  if (event.defaultPrevented) return false;
  if ((event.button ?? 0) !== 0) return false;
  return !(event.metaKey || event.altKey || event.ctrlKey || event.shiftKey);
}

export const LINK_TEST_ID = 'link';
