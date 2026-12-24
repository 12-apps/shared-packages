import { darken, lighten, type Theme } from '@mui/material/styles/index.js';

import { resolveContrast } from '../tokens/contrast.core';
import { absoluteAway, keptOn, type MovedGrounds } from '../tokens/hold-contrast';
import { ABSOLUTE_INK } from '../tokens/ink.core';
import { surfaceAround } from '../tokens/page-around';

type AlertComponent = NonNullable<NonNullable<Theme['components']>['MuiAlert']>;
type Shades = { main: string; light: string };

/** How far MUI walks a role's `light` to write an Alert's words. */
const WORDS_STEP = 0.6;

/** The colours MUI gives an outlined Alert of `role`, each moved only where the surface's grounds left it worse than on the ones typed. */
const outlinedOn = (page: Theme, moved: MovedGrounds, { main, light }: Shades): object => {
  const { text, nonText } = resolveContrast(page.contrast);
  const words = (page.palette.mode === 'light' ? darken : lighten)(light, WORDS_STEP);
  const against = absoluteAway(moved.grounds[0] ?? words, ABSOLUTE_INK);
  return {
    color: keptOn(words, against, moved, text),
    borderColor: keptOn(light, against, moved, nonText),
    '& .MuiAlert-icon': { color: keptOn(main, against, moved, nonText) },
  };
};

/**
 * MUI's own `Alert` in a filled surface. Its root writes the paper, the words and the icon at once, so what stands
 * inside that root comes too late for them: the root itself is drawn with the theme of the `page` its paper belongs
 * to. `outlined` paints no paper, and is kept on the grounds of the `surface`.
 */
export const alertOnPage = (page: Theme, surface: Theme): AlertComponent => {
  const own: AlertComponent = page.components?.MuiAlert ?? {};
  const moved = surfaceAround(surface);
  const outlined = ({ ownerState }: { ownerState: { color?: string; severity?: string } }): object => {
    const role = (page.palette as unknown as Record<string, Shades | undefined>)[ownerState.color ?? ownerState.severity ?? 'success'];
    return moved && role ? outlinedOn(page, moved, role) : {};
  };
  const root = {
    ...page,
    components: { ...page.components, MuiAlert: { ...own, styleOverrides: { ...own.styleOverrides, outlined: [outlined, own.styleOverrides?.outlined] } } },
  };
  return { ...own, defaultProps: { ...own.defaultProps, theme: root } } as AlertComponent;
};
