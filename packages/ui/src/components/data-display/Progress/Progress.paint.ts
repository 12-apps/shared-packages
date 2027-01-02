import { maybeOver, type PaintedRole } from '../../../tokens/role-paint';
import { markHere, statedMark } from '../../../tokens/words-on-fill';

type InkTheme = Parameters<typeof statedMark>[0];

/** The arc of a dial: the role, held at the theme's `nonText` on what lies around, the page included, and on its `track` where it has one. */
export const arcPaint = (theme: InkTheme, role: PaintedRole, track = 'transparent'): string => markHere(theme, role, [maybeOver(track)]);

/** Holds each colour of a bar that fills by itself on what lies around it and on the `track` it runs in. */
export const heldOnTrack =
  (theme: InkTheme, track: string) =>
  (ink: string): string =>
    statedMark(theme, ink, [maybeOver(track)]);
