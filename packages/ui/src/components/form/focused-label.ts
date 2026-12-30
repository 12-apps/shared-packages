import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { InputVariant } from './Input/Input.base';
import { FILLED_WASH, INPUT_GRADIENT } from './Input/Input.metrics';
import { fieldLabelInk, type FieldWash } from '../../tokens/field-label';
import { absoluteInk } from '../../tokens/ink';
import { backOnPage } from '../../tokens/page-around';

/** The grey MUI's own `filled` field paints, for the fields that leave it as it is. */
const MUI_FILLED = { light: { of: 'black', share: 0.06 }, dark: { of: 'white', share: 0.09 } } as const;

/** What a focused field paints: one of our variants, or `mui-filled`, MUI's own `filled` left as it is. */
export type LabelledField = InputVariant | 'default' | 'mui-filled';

/** What a focused field paints under its own label. `glass` washes the paper with itself. */
const washOf = (theme: Theme, variant?: LabelledField): FieldWash | undefined => {
  const { palette } = theme;
  if (variant === 'mui-filled') {
    const { of, share } = MUI_FILLED[palette.mode];
    return { of: [absoluteInk(theme)[of]], share };
  }
  if (variant === 'filled') return { of: [palette.action.hover], share: FILLED_WASH.focused };
  if (variant === 'gradient') return { of: [palette.primary.main, palette.secondary.main], share: INPUT_GRADIENT.fill.focused };
  return undefined;
};

/** The parts of MUI a host theme can state a focused label's colour on: the label's own, and the fields that hold one. */
const LABELS = ['MuiFormLabel', 'MuiInputLabel'] as const;
const FIELDS = ['MuiTextField', 'MuiFormControl'] as const;

type Statement = (path: string) => boolean;

/** A rule on the ordinary focused label, not on the error or the disabled one. */
const focused: Statement = (path) => path.split(',').some((one) => one.includes('.Mui-focused') && !/\.Mui-(?:error|disabled)/.test(one));

/**
 * Whether a style may state a colour where `names` says the label is. What only MUI can answer, a function or a
 * `variants` list, counts as stated: the host keeps what it had, and is never repainted on a guess.
 */
const mayState = (style: unknown, names: Statement, path = ''): boolean => {
  if (typeof style === 'function') return true;
  if (Array.isArray(style)) return style.some((one) => mayState(one, names, path));
  if (typeof style !== 'object' || style === null) return false;
  return Object.entries(style).some(
    ([key, rule]) => key === 'variants' || (key === 'color' ? names(path) : mayState(rule, names, `${path} ${key}`)),
  );
};

/** Whether the host's theme may give the focused label a colour of its own. */
const hostStates = ({ components = {} }: Theme): boolean => {
  const states = (part: (typeof LABELS)[number] | (typeof FIELDS)[number], names: Statement): boolean => {
    const { styleOverrides = {}, variants = [] } = components[part] ?? {};
    return variants.length > 0 || Object.values(styleOverrides).some((style) => mayState(style, names));
  };
  return (
    LABELS.some((part) => states(part, focused)) || FIELDS.some((part) => states(part, (path) => focused(path) && /label/i.test(path)))
  );
};

/**
 * The label of a focused field, as a word. Error and disabled are left out, for MUI's own rules to win. A host theme
 * that states the focused label's colour, or may, keeps it: nothing is written then. A `floating` label lifts onto a
 * paper of its own, so no fill around the field is under it.
 */
export const focusedLabelStyles = (theme: Theme, variant?: LabelledField, floating?: boolean): CSSObject =>
  hostStates(theme)
    ? {}
    : {
        '& label.Mui-focused:where(.MuiInputLabel-root:not(.Mui-error):not(.Mui-disabled))': {
          color: fieldLabelInk(floating ? backOnPage(theme) : theme, washOf(theme, variant)),
        },
      };
