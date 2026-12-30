import { useContext } from "react";

import { CardFitContext } from "../screens/card-fit.base";

const ignore = (): void => undefined;
const IN_PLACE = {};

/**
 * A device's actions are already in view: the card sizes the fields above them
 * to scroll (`../screens/card-fit.native`). They are "pinned" while some of
 * those fields are scrolled away.
 */
export function useSignupPin(): { attach: (node: unknown) => void; place: object; pinned: boolean } {
  return { attach: ignore, place: IN_PLACE, pinned: useContext(CardFitContext).scrolls };
}
