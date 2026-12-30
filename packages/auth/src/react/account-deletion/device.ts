import { useCompact } from "@12-apps/ui/layout/useCompact";

/** What the account-deletion screens do one way in a browser and another on a device; `device.native.ts` is the other. */

/** What a notice's link takes beside its address. */
export interface LinkPress {
  onClick?: (event: { preventDefault: () => void }) => void;
}

/** Leave for another page, when the host passed no `navigate`. */
export function leaveTo(url: string): void {
  globalThis.location.assign(url);
}

/** Whether a notice's link takes a line of its own: on a phone, so its tap area never covers the next row. */
export function useLinkOwnLine(): boolean {
  return useCompact(600);
}

/** In a browser the link is a plain anchor: the browser follows it. */
export function followLink(_href: string, _navigate: ((url: string) => void) | undefined): LinkPress {
  return {};
}
