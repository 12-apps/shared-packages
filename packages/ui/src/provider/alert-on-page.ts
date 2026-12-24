import { darken, lighten, type Theme } from '@mui/material/styles/index.js';

import { resolveContrast } from '../tokens/contrast.core';
import { tintOf, tintStep } from '../tokens/declared-role';
import { type MovedGrounds } from '../tokens/hold-contrast';
import { ABSOLUTE_INK } from '../tokens/ink.core';
import { surfaceAround } from '../tokens/page-around';
import { shadeOn } from '../tokens/role-shade';

type AlertComponent = NonNullable<NonNullable<Theme['components']>['MuiAlert']>;
type Shades = { main: string; light: string };

/** How far MUI walks a role's `light` to write an Alert's words. */
const WORDS_STEP = 0.6;

/** The colours MUI gives an outlined Alert of `role`: the page's, or the role's as typed where the page's read worse on the surface. */
const outlinedOn = (page: Theme, moved: MovedGrounds, role: Shades): object => {
  const { text, nonText } = resolveContrast(page.contrast);
  const words = (light: string): string => (page.palette.mode === 'light' ? darken : lighten)(light, WORDS_STEP);
  const light = tintStep(role, 'light');
  const on = (typed: string, shade: string, min: number): string => shadeOn({ typed, shade }, moved, min, ABSOLUTE_INK);
  return {
    color: on(words(light), words(role.light), text),
    borderColor: on(light, role.light, nonText),
    '& .MuiAlert-icon': { color: on(tintOf(role), role.main, nonText) },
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
