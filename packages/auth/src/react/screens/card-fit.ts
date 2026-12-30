import { NO_FIT, type CardFit } from "./card-fit.base";

/** The web's card: the browser pins the actions, so its boxes carry nothing. */
export function useCardFit(): CardFit {
  return NO_FIT;
}
