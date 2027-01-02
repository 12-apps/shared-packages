import { maybeOver } from '../../../tokens/role-paint';
import { statedMark } from '../../../tokens/words-on-fill';

type InkTheme = Parameters<typeof statedMark>[0];
type Layers = NonNullable<Parameters<typeof statedMark>[2]>;

/** Gives the ink of an icon for the layers over what the dashboard stands on. */
export type MarkOver = (over: Layers) => string;

/**
 * The one ink of a button that is only its icon: one that shows both on what lies around and on the `pressed` ground it
 * paints there, or, where no shade does, the ink at rest.
 */
export const triggerMark = (theme: InkTheme, mark: MarkOver, pressed: string): string => {
  const both = mark([maybeOver(pressed)]);
  return statedMark(theme, both) === both ? both : mark([]);
};

/** The `ink` of such a button once its ground gives way to the layers `there`: itself where it shows on them, else the one `mark` gives for them. */
export const markThere = (theme: InkTheme, mark: MarkOver, ink: string, there: Layers): string =>
  statedMark(theme, ink, there) === ink ? ink : mark(there);
