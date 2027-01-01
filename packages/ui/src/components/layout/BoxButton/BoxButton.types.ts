import type { FixedElementProps } from '../fixed-element.types';

/** The web `BoxButton`: every `Box` prop, `sx` included, and a `<button>`'s own attributes and events. */
export type BoxButtonProps = FixedElementProps<'button'> & {
  /**
   * `shade` dims the whole button under the pointer in a light theme and
   * lights it in a dark one, keeping its own ground and edge. Only where the
   * pointer hovers (`@media (hover: hover)`), never on a disabled button.
   */
  hover?: 'shade';
  /**
   * `link` draws the button as words in a sentence: no box of its own, the type
   * and the ink of what is around it, and `BoxLink`'s `soft` line under them.
   */
  appearance?: 'link';
};
