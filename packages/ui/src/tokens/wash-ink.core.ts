import { holdContrast, inkOn, laidOver, worstRatio } from './hold-contrast';
import { flatGrounds } from './page-grounds.core';

/** The part of either theme a wash is read on; `text` is the theme's own ratio for words. */
interface WashPage {
  page: Parameters<typeof flatGrounds>[0];
  paper: string;
  text: number;
  ends: Parameters<typeof holdContrast>[3];
}

/**
 * `ink` held at `text` on every wash of `tint` it is read on, over the grounds
 * of the page. The calculation `inkOnPrimaryWash` (web) and the native looks
 * share: it reads no theme of its own, so neither needs the other's.
 */
export function inkOnWashes({ page, paper, text, ends }: WashPage, ink: string, washes: readonly (readonly number[])[], tint: string): string {
  const behind = flatGrounds(page);
  const grounds = washes.flatMap((layers) =>
    behind.map((under) => layers.reduce((ground, alpha) => laidOver(ground, tint, alpha), under)),
  );
  const shown = worstRatio(ink, grounds, text) >= text ? ink : inkOn(ink, paper);
  return holdContrast(shown, grounds, text, ends);
}
