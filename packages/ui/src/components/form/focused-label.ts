import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { InputVariant } from './Input/Input.base';
import { fieldTints } from './Input/Input.styles';
import { frostedPaper } from './frosted-paper';
import { fieldLabelInk } from '../../tokens/field-label';
import { glassOf } from '../../tokens/glass';
import { absoluteInk } from '../../tokens/ink';
import { backOnPage } from '../../tokens/page-around';
import { remember } from '../../tokens/remember';

/** The grey MUI's own `filled` field paints at rest, focused and under the pointer, for the fields that leave it as it is. */
const MUI_FILLED = { light: { of: 'black', rest: 0.06, hover: 0.09 }, dark: { of: 'white', rest: 0.09, hover: 0.13 } } as const;

export const muiFilledTint = (theme: Theme, state: 'rest' | 'hover'): string => {
  const grey = MUI_FILLED[theme.palette.mode];
  return glassOf({ color: absoluteInk(theme)[grey.of], share: grey[state] });
};

/** What a focused field paints: one of our variants, `frosted`, the paper of `frosted-field`, or `mui-filled`, MUI's own `filled` left as it is. */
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
