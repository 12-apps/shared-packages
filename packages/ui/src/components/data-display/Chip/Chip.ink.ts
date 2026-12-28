import { heldText, inkOn, type Absolutes } from '../../form/Button/Button.hover';

/** A soft chip's ink on `wash`, held at 4.5:1 over each of `pages`; both renderers read it (FUT-7781). */
export const inkOnWash = (ink: string, wash: string, pages: () => readonly string[], absolutes: Absolutes): string =>
  heldText(ink, () => pages().map((page) => inkOn(wash, page)), absolutes);
