import type { LinkPress } from "./device";

export type { LinkPress } from "./device";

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
