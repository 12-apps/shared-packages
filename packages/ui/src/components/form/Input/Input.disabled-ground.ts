import type { InputVariant } from './Input.base';
import { disabledGround } from './Input.metrics';

import type { DisabledGround } from '../../../tokens/disabled-field';
import { glassOf } from '../../../tokens/glass';
import { absoluteInk } from '../../../tokens/ink';

/** The grey MUI's own `filled` field paints at rest and focused, under the pointer, and disabled. */
export const MUI_FILLED = { light: { of: 'black', rest: 0.06, hover: 0.09 }, dark: { of: 'white', rest: 0.09, hover: 0.13 }, disabled: 0.12 } as const;

type GroundTheme = Parameters<typeof disabledGround>[0] & Parameters<typeof absoluteInk>[0] & { palette: { mode: 'light' | 'dark' } };

/** The grey of a disabled `filled` field, which MUI writes over the tint of ours too. */
export const muiDisabledGrey = (theme: GroundTheme): string => glassOf({ color: absoluteInk(theme)[MUI_FILLED[theme.palette.mode].of], share: MUI_FILLED.disabled });

/** {@link disabledGround} on the web, where a disabled `filled` field lay on the grey of MUI and not on the tint of the theme. */
export const webDisabledGround = (theme: GroundTheme, variant?: InputVariant): DisabledGround => {
  const ground = disabledGround(theme, variant);
  return variant === 'filled' && ground.own.join() !== ground.given.join() ? { own: [muiDisabledGrey(theme)], given: ground.given } : ground;
};
