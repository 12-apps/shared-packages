import { createContext } from "react";

/**
 * What keeps a form's actions in view under its fields, as props for the boxes
 * of the card and of the form. Each renderer decides what they hold
 * (`./card-fit`): on the web nothing, because the actions stick to the window
 * (`../pages/signup-pin`); on a device, which has no sticky, a scroller for
 * the fields and the measures that size it.
 */
export interface CardFit {
  /** The box that fills the room the host gives the page. */
  page: object;
  /** The branding and the card, as tall as they are. */
  column: object;
  /** The box around the form's fields. */
  body: object;
  /** The fields themselves, as tall as they are. */
  fields: object;
  /** Whether some of the fields are scrolled away above the actions. */
  scrolls: boolean;
}

/** A form with no card around it, and every form on the web. */
export const NO_FIT: CardFit = { page: {}, column: {}, body: {}, fields: {}, scrolls: false };

export const CardFitContext = createContext<CardFit>(NO_FIT);
