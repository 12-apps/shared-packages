import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { InputVariant } from './Input/Input.base';
import { FILLED_WASH, INPUT_GRADIENT } from './Input/Input.metrics';
import { fieldLabelInk, type FieldWash } from '../../tokens/field-label';

/** What a focused field paints under its own label. `glass` washes the paper with itself. */
const washOf = ({ palette }: Theme, variant?: InputVariant | 'default'): FieldWash | undefined => {
  if (variant === 'filled') return { of: [palette.action.hover], share: FILLED_WASH.focused };
  if (variant === 'gradient') return { of: [palette.primary.main, palette.secondary.main], share: INPUT_GRADIENT.fill.focused };
  return undefined;
};

/** The parts of MUI a host theme can state a focused label's colour on: the label's own, and the fields that hold one. */
const LABELS = ['MuiFormLabel', 'MuiInputLabel'] as const;
const FIELDS = ['MuiTextField', 'MuiFormControl'] as const;

/** Whether a style override, an object, a function or a list of either, states a colour under a selector `named` accepts. */
const statesColor = (style: unknown, theme: Theme, named: (selector: string) => boolean): boolean => {
  if (typeof style === 'function') return statesColor(style({ theme, ownerState: { focused: true, color: 'primary' } }), theme, named);
  if (Array.isArray(style)) return style.some((one) => statesColor(one, theme, named));
  if (typeof style !== 'object' || style === null) return false;
  return Object.entries(style).some(
    ([selector, rule]) => named(selector) && typeof rule === 'object' && rule !== null && 'color' in rule,
  );
};

/** Whether the host's theme gives the focused label a colour of its own, in any of MUI's spellings. */
const hostStates = (theme: Theme): boolean => {
  const states = (part: (typeof LABELS)[number] | (typeof FIELDS)[number], named: (selector: string) => boolean): boolean =>
    Object.values(theme.components?.[part]?.styleOverrides ?? {}).some((style) => statesColor(style, theme, named));
  const focused = (selector: string): boolean => selector.includes('.Mui-focused');
  return (
    LABELS.some((part) => states(part, focused)) ||
    FIELDS.some((part) => states(part, (selector) => focused(selector) && /label/i.test(selector)))
  );
};

/**
 * The label of a focused field, as a word. Error and disabled are left out, for MUI's own rules to win. A host theme
 * that states the focused label's colour keeps it: nothing is written then.
 */
export const focusedLabelStyles = (theme: Theme, variant?: InputVariant | 'default'): CSSObject =>
  hostStates(theme)
    ? {}
    : {
        '& label.Mui-focused:where(.MuiInputLabel-root:not(.Mui-error):not(.Mui-disabled))': {
          color: fieldLabelInk(theme, washOf(theme, variant)),
        },
      };
