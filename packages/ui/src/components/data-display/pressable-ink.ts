import type { InkTheme } from '../../tokens/ink-for';
import { fillOf, washOnPaint } from '../../tokens/painted-ground';
import { maybeOver } from '../../tokens/role-paint';
import { statedWord } from '../../tokens/words-on-fill';

/**
 * THE WORDS OF A ROW THAT PAINTS NOTHING AT REST, AND THE WASH IT GETS (FUT-8239).
 *
 * A row, or a text button, stands on what lies around it and lays a wash of the theme under a pointer, a press or a
 * selection. On the page its words are held with the wash and without. Inside a filled `Box` no ink may read on both, so
 * there the words are held on the fill and the wash gives way.
 */

/** `ink` as a word that reads at rest and under every one of `washes`. */
export const wordUnderWashes = (theme: InkTheme, ink: string, ...washes: readonly string[]): string =>
  statedWord(theme, ink, fillOf(theme) ? [] : [washes.flatMap((wash) => maybeOver(wash))]);

/** The wash to lay under `word`: `own` on the page and wherever the word reads on it, else `share` of the white or the black it reads on. */
export const washUnderWord = (theme: InkTheme, word: string, own: string, share: number): string =>
  washOnPaint(theme, { own, share, paints: (wash) => [wash], ink: () => word });
