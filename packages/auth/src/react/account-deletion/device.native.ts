import type { LinkPress } from "./device.base";

/** What makes a page's title its level-1 heading: `Text` has the role on a device, and no element to give it a level. */
export const TITLE_LEVEL = { "aria-level": 1 } as const;

/** An app has no page to leave: with no `navigate` from the host the screen stays where it is. */
export function leaveTo(_url: string): void {
  return undefined;
}

/** Every device is touched, so the link always takes a line of its own. */
export function useLinkOwnLine(): boolean {
  return true;
}

/** The host's own `navigate` opens the address; without one it goes to the OS, which can open only a whole URL. */
export function followLink(href: string, navigate: ((url: string) => void) | undefined): LinkPress {
  if (!navigate) return {};
  return {
    onClick: (event) => {
      event.preventDefault();
      navigate(href);
    },
  };
}
