import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { InputVariant } from './Input/Input.base';
import { fieldTints } from './Input/Input.styles';
import { frostedPaper } from './frosted-paper';
import { type DisabledGround, disabledFieldTints } from '../../tokens/disabled-field';
import { fieldLabelInk } from '../../tokens/field-label';
import { tintGiving } from '../../tokens/field-tint';
import { glassOf } from '../../tokens/glass';
import { absoluteInk } from '../../tokens/ink';
import { backOnPage } from '../../tokens/page-around';
import { remember } from '../../tokens/remember';

/** The grey MUI's own `filled` field paints at rest and focused, under the pointer, and disabled. */
const MUI_FILLED = { light: { of: 'black', rest: 0.06, hover: 0.09 }, dark: { of: 'white', rest: 0.09, hover: 0.13 }, disabled: 0.12 } as const;

export const muiFilledTint = (theme: Theme, state: 'rest' | 'hover'): string => {
  const { of, rest, hover } = MUI_FILLED[theme.palette.mode];
  return glassOf({ color: tintGiving(theme, absoluteInk(theme)[of], [rest, hover]), share: state === 'rest' ? rest : hover });
};

/** What a disabled one lies on: the grey MUI has for it, and the one it gives way to inside a filled `Box`. */
export const muiFilledDisabled = (theme: Theme): DisabledGround => {
  const own = glassOf({ color: absoluteInk(theme)[MUI_FILLED[theme.palette.mode].of], share: MUI_FILLED.disabled });
  const [typed, rest] = [muiFilledTint(backOnPage(theme), 'rest'), muiFilledTint(theme, 'rest')];
  return { own: [own], given: [typed === rest ? own : rest] };
};

/** That grey written, where it gives way on the fill of the `Box` around. MUI writes it anywhere else. */
export const muiFilledStyles = (theme: Theme): CSSObject => {
  const [own, rest] = [muiFilledTint(backOnPage(theme), 'rest'), muiFilledTint(theme, 'rest')];
  if (own === rest) return {};
  return {
    '& .MuiFilledInput-root': {
      backgroundColor: rest,
      '&:hover': { backgroundColor: muiFilledTint(theme, 'hover') },
      '&.Mui-focused': { backgroundColor: rest },
      '&.Mui-disabled': { backgroundColor: disabledFieldTints(theme, muiFilledDisabled(theme))[0] },
    },
  };
};

/** What a focused field paints: one of our variants, `frosted`, the paper of `frosted-field`, or `mui-filled`, MUI's own `filled`. */
export type LabelledField = InputVariant | 'default' | 'frosted' | 'mui-filled';

/** What a focused field paints under its own label, from what paints it. */
const paintsOf = (theme: Theme, variant?: LabelledField): readonly string[] => {
  if (variant === 'mui-filled') return [muiFilledTint(theme, 'rest')];
  if (variant === 'frosted') return [frostedPaper(theme)];
  return variant === 'default' ? [] : fieldTints(theme, variant, 'focused');
};

/**
 * The ordinary focused label. The `:where()` weighs nothing, so this weighs what MUI's own focused rule does and
 * whatever is written after it wins. A label given another role, in error or disabled is not the ordinary one.
 */
const FOCUSED = '&.Mui-focused:where(.MuiFormLabel-colorPrimary:not(.Mui-error):not(.Mui-disabled))';

const labelled = remember<Theme>(32);

/**
 * The theme the label of a field is drawn in: the host's, with the focused label as a word (FUT-8240). The rule sits
 * between MUI's own and the first one the host's theme writes, so a colour stated anywhere wins with nothing here
 * having to look for it: in the theme's overrides, variants or default props, in the label's `sx`, in a `color`. One
 * limit, MUI's own: a bare `& .Mui-focused` in the `sx` of the FIELD weighs the same and is usually written earlier, so
 * it loses here as on a plain `TextField`; `& label.Mui-focused` wins. A `floating` label lifts onto a paper of its own,
 * so no fill around the field is under it. Calculated once for a theme.
 */
export const labelledTheme = (theme: Theme, variant?: LabelledField, floating?: boolean): Theme =>
  labelled(
    `${variant}|${floating}`,
    () => {
      const color = fieldLabelInk(floating ? backOnPage(theme) : theme, paintsOf(theme, variant));
      const host = theme.components?.MuiFormLabel;
      const root = [{ [FOCUSED]: { color } }, host?.styleOverrides?.root].flat() as CSSObject[];
      const MuiFormLabel = { ...host, styleOverrides: { ...host?.styleOverrides, root } };
      return { ...theme, components: { ...theme.components, MuiFormLabel } };
    },
    theme,
  );
