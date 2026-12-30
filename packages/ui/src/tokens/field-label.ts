import { isTranslucent, paintedOver, worstRatio } from './hold-contrast';
import { resolveContrast } from './contrast.core';
import { inkFor, plainSurfaces, type InkTheme } from './ink-for';
import { fillAround, isAsTyped } from './page-around';
import { remember } from './remember';
import { maybeOver, type PaintedRole, roleWord } from './role-paint';

/** What the label of a focused field reads of a theme: MUI's on the web, `UiTheme` on native. */
export type FieldLabelTheme = InkTheme & { palette: { primary: PaintedRole } };

const lifted = remember<string>(100);

/**
 * The ink of a label that stands half in its field and half out of it: held on what lies around and on every colour the
 * field `paints` over that, each as its painter draws it. Two grounds can be too far apart for one ink. Then it is the
 * first that takes no half under the theme's number and under what `typed`, the colour as the theme gives it, reads there:
 * the best on both, the one held on what lies around, else `typed`. Calculated once for a theme.
 */
export const labelInk = (theme: InkTheme, ink: string, typed: string, paints: readonly string[] = []): string =>
  lifted(`${ink}|${typed}|${paints.join()}`, () => {
    const fill = isAsTyped(theme) ? fillAround(theme) : undefined;
    const around = fill ? [fill] : [];
    // An opaque paint is a paper of its own: nothing of the brand around is left under that half.
    const as = fill && paints.every(isTranslucent) ? theme.paintedOn?.as : undefined;
    const under = paints.flatMap(maybeOver);
    const outside = inkFor(theme, { ink, on: around, as });
    if (under.length === 0) return outside;
    const min = resolveContrast(theme.contrast)[as ?? 'text'];
    const halves = paintedOver(under, fill ?? plainSurfaces(theme));
    const reads = (shade: string, half: string): number => worstRatio(shade, [half], min);
    const loses = (shade: string): boolean => halves.some((half) => reads(shade, half) < Math.min(min, reads(typed, half)));
    return [inkFor(theme, { ink, on: [...around, under], as }), outside].find((shade) => !loses(shade)) ?? typed;
  }, theme);

/**
 * THE LABEL OF A FOCUSED FIELD (FUT-8240). MUI paints it in `primary.main`, which is a fill and need not read as a
 * word. This is the theme's primary as a word, moved only as far as the contrast the theme declares for text asks; one
 * that already reads is returned byte for byte.
 */
export const fieldLabelInk = (theme: FieldLabelTheme, paints?: readonly string[]): string =>
  labelInk(theme, roleWord(theme.palette.primary), theme.palette.primary.main, paints);
