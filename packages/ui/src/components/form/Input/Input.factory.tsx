import CircularProgress from '@mui/material/CircularProgress/index.js';
import InputAdornment from '@mui/material/InputAdornment/index.js';
import { styled, useTheme } from '@mui/material/styles/index.js';
import useForkRef from '@mui/material/utils/useForkRef.js';
import React from 'react';

import { webDisabledGround } from './Input.disabled-ground';
import { INPUT_LOADING } from './Input.metrics';
import type { TextFieldSlimComponent } from './text-field-slim.factory';
import { submitOnEnter } from './Input.submit';

import {
  browserControlSchemeStyles,
  filledStyles,
  floatingLabelStyles,
  disabledWordStyles,
  errorWordStyles,
  fieldPaints,
  fieldTints,
  glowStyles,
  inputBaseStyles,
  inputRadiusStyles,
  muiVariantFor,
  outlinedStyles,
  placeholderStyles,
  pulseStyles,
  SIZE_MAP,
  valueTypeStyles,
  warningStyles,
  type ValueType,
} from './Input.styles';
import { gradientLabelStyles } from './gradient-on-paper';
import type { InputProps, InputVariant } from './Input.types';
import { underlineStyles } from './Input.underline';
import { LabelledFieldContext } from '../FieldLabel';
import { useFocusOnMount } from '../../../platform/focus-on-mount';
import { splitTestId } from '../../../platform/test-id';
import { fieldControlStyles } from '../../../tokens/field-height';
import { markOnPaint } from '../../../tokens/painted-ground';
import { rem } from '../../../tokens/relative';
import type { SizeValue } from '../../../tokens/vocabulary';

/**
 * The field `Input` renders, styled, over whichever text field it is given.
 *
 * Always a `TextFieldSlim`, never MUI's `TextField` — see `text-field-slim.tsx`.
 * MUI's own `TextField` imports `Select` unconditionally, and through it `Menu`,
 * `Popover`, `Modal` and seven more component modules, so every screen with one
 * text box shipped a dropdown it can never render. Same composition, same DOM,
 * same prop routing; the select branch is the only thing missing.
 */
function styledField(TextField: TextFieldSlimComponent) {
  return styled(TextField, {
    // What the styles read travels in one prop: one name to keep off the field.
    shouldForwardProp: (prop) => prop !== 'look',
  })<{
    look: Pick<InputProps, 'variant' | 'floating' | 'glow' | 'pulse' | 'loading'> & {
      size: SizeValue;
      warning: boolean;
      valueType: ValueType;
    };
  }>(({ theme, look: { variant, size, floating, glow, pulse, loading, warning, valueType } }) => ({
    position: 'relative',
    // The theme's field height for this size (outlined family, one line).
    ...fieldControlStyles(theme, size),
    opacity: loading ? INPUT_LOADING.opacity : 1,

    ...(glow ? glowStyles(theme) : {}),
    ...(pulse ? pulseStyles(theme, size) : {}),
    ...(floating ? floatingLabelStyles(theme) : {}),

    '& .MuiInputBase-root': {
      transition: 'all 0.3s ease',
      ...inputRadiusStyles(theme, variant),
      ...inputBaseStyles(theme, variant, warning),
    },

    ...browserControlSchemeStyles(theme),
    '& .MuiOutlinedInput-root': outlinedStyles(theme, variant),
    '& .MuiFilledInput-root': {
      ...filledStyles(theme),
      ...underlineStyles(theme, { tints: (state) => fieldTints(theme, 'filled', state), disabled: webDisabledGround(theme, 'filled') }),
    },
    ...placeholderStyles(theme, fieldPaints(theme, variant), floating),
    ...errorWordStyles(theme, fieldPaints(theme, variant), floating),
    ...(variant === 'gradient' ? gradientLabelStyles(theme, fieldPaints(theme, variant), floating) : {}),
    ...disabledWordStyles(theme, webDisabledGround(theme, variant), floating),
    ...(warning ? warningStyles(theme, fieldPaints(theme, variant), floating) : {}),
    ...valueTypeStyles(valueType),
  }));
}

/** Only one adornment shows at a time: the spinner replaces the caller's while loading. */
const EndAdornment: React.FC<{ loading: boolean; endAdornment?: React.ReactNode; variant?: InputVariant }> = ({
  loading,
  endAdornment,
  variant,
}) => {
  const theme = useTheme();
  if (loading) {
    return (
      <InputAdornment position="end">
        <CircularProgress size={rem(theme, INPUT_LOADING.spinnerSize)} sx={{ color: markOnPaint(theme, theme.palette.primary, fieldPaints(theme, variant)) }} />
      </InputAdornment>
    );
  }

  if (!endAdornment) return null;

  return <InputAdornment position="end">{endAdornment}</InputAdornment>;
};

/** While loading the field is inert: no clicks, and disabled to assistive tech. */
const interactionProps = (
  loading: boolean,
  onClick: InputProps['onClick'],
  disabled?: boolean,
) => ({
  disabled: loading || disabled,
  onClick: loading ? undefined : onClick,
});

/**
 * The ARIA that describes the field has to sit on the `<input>`: the text
 * field puts every attribute it does not recognise on its root `FormControl`,
 * a `<div>` with no role, where a screen reader never reads it.
 *
 * `aria-label` has ridden `inputProps` since FUT-755. `aria-describedby` and
 * `aria-busy` fell through to the div until FUT-2619, so CepField's input
 * pointed at nothing while its lookup status lived in a live region beside it.
 *
 * `inputProps` are spread onto the `<input>` AFTER the `aria-describedby` MUI
 * writes for helper text, so a caller's ids REPLACE the helper text's: MUI's
 * `TextField` on its own keeps only one of the two. This joins both, helper
 * text first. The helper id is MUI's `<id>-helper-text` (the parity test pins
 * that spelling), which is why the field's id is fixed here rather than left
 * to the text field.
 */
function inputAriaOf(a: {
  id: string;
  helperText: React.ReactNode;
  label?: string;
  describedBy?: string;
  busy?: InputProps['aria-busy'];
}): Record<string, unknown> {
  const describedBy = [a.helperText ? `${a.id}-helper-text` : undefined, a.describedBy]
    .filter(Boolean)
    .join(' ');
  return {
    ...(a.label === undefined ? {} : { 'aria-label': a.label }),
    ...(a.describedBy === undefined ? {} : { 'aria-describedby': describedBy }),
    ...(a.busy === undefined ? {} : { 'aria-busy': a.busy }),
  };
}

/** The attributes a caller writes on the field that only the `<input>` can act on. */
type FieldAttributes = Pick<InputProps, 'inputMode' | 'readOnly' | 'maxLength' | 'pattern' | 'autoCapitalize'>;

/**
 * Top-level attributes for the `<input>` (or the `<textarea>` of a multiline
 * field). Left with the rest they reach the text field's root `<div>`, as in
 * MUI's `TextField`, where each does nothing:
 *
 * - `inputMode` raised no keypad (FUT-1440);
 * - `readOnly` rendered an input anyone could type into;
 * - `maxLength` refused nothing, so a caller that cut the text itself lost the
 *   last letter and the caret (FUT-7302);
 * - `pattern` validated nothing, so `:invalid` and `checkValidity()` passed any
 *   text (FUT-1440);
 * - `autoCapitalize` left a phone keyboard capitalising e-mails and codes
 *   (FUT-1440).
 *
 * One left out is not named at all. A caller's `inputProps` still win.
 */
function fieldAttributesOf(attributes: FieldAttributes): FieldAttributes {
  return Object.fromEntries(
    Object.entries(attributes).filter(([, value]) => value !== undefined),
  ) as FieldAttributes;
}

/**
 * The forwarded `ref` and the caller's `inputRef`, both on the `<input>`.
 *
 * `ref` used to reach the text field's ROOT `<div>`, against its declared
 * `HTMLInputElement`: a caller that called `focus()` or wrote `.value` on it
 * did nothing (FUT-1440). `inputProps.ref` is still MUI's own to fork.
 *
 * MUI's `useForkRef` merges them, so a React 19 callback ref's returned
 * cleanup runs on unmount, as it did for `inputRef` before (FUT-1440).
 * A third, the field's own, is what `focusOnMount` focuses.
 */
function useInputRef(
  ref: React.ForwardedRef<HTMLInputElement>,
  inputRef: InputProps['inputRef'],
  focusOnMount: boolean,
): React.RefCallback<HTMLInputElement> | null {
  const own = React.useRef<HTMLInputElement | null>(null);
  useFocusOnMount(focusOnMount, own, hasDocumentFocus);
  return useForkRef(ref, inputRef, own);
}

/** The web's answer to "has it the focus?": the document's focused element is it. */
const hasDocumentFocus = (input: HTMLInputElement): boolean => input.ownerDocument.activeElement === input;

/** The warning tone shows only while `error` is not set: error wins. */
const isWarning = (tone: InputProps['tone'], error: InputProps['error']): boolean =>
  tone === 'warning' && !error;

/**
 * The render function `createInput` hands `forwardRef`, over a given styled field.
 *
 * `aria-label` has to ride `inputProps` to reach the `<input>` (FUT-755).
 * Spread with the rest it lands on the FormControl DIV that the text
 * field renders as its root, which carries no role — so the field kept
 * no accessible name, and a source grep saying "this input is labelled"
 * disagreed with the DOM. The reports search box and the block-title
 * inputs were both named in source and anonymous to a screen reader.
 * `aria-describedby` and `aria-busy` are the same case: `inputAriaOf`.
 * So are `inputMode`, `readOnly`, `maxLength`, `pattern` and
 * `autoCapitalize`: `fieldAttributesOf`; a caller's `inputProps` still
 * win over those.
 */
function inputRenderer(
  StyledTextField: ReturnType<typeof styledField>,
): React.ForwardRefRenderFunction<HTMLInputElement, InputProps> {
  return (
    {
      variant = 'outlined',
      size = 'md',
      label,
      error,
      tone,
      helperText,
      startAdornment, endAdornment,
      align, weight, tabularNums,
      fullWidth = true,
      floating = false,
      glow = false,
      pulse = false,
      loading = false,
      onClick, onFocus, onBlur,
      'aria-label': ariaLabel,
      'aria-describedby': ariaDescribedBy,
      'aria-busy': ariaBusy,
      inputMode,
      inputProps,
      inputRef,
      focusOnMount,
      onSubmit,
      onKeyDown,
      ...rest
    },
    ref,
  ) => {
    const { testId: dataTestId, rest: { readOnly, maxLength, pattern, autoCapitalize, ...props } } = splitTestId(rest);
    const generatedId = React.useId();
    const id = props.id ?? generatedId;
    const fieldRef = useInputRef(ref, inputRef, focusOnMount === true);
    return (
      <LabelledFieldContext.Provider value={{ variant, floating }}>
        <StyledTextField
          inputRef={fieldRef}
          variant={muiVariantFor(variant)}
          look={{
            variant, size, floating, glow, pulse, loading, warning: isWarning(tone, error), valueType: { align, weight, tabularNums },
          }}
          label={label}
          error={error}
          helperText={helperText}
          fullWidth={fullWidth}
          {...interactionProps(loading, onClick, props.disabled)}
          onFocus={onFocus}
          onBlur={onBlur}
          onKeyDown={submitOnEnter(onSubmit, onKeyDown)}
          inputProps={{
            'data-testid': dataTestId,
            ...fieldAttributesOf({ inputMode, readOnly, maxLength, pattern, autoCapitalize }),
            ...inputProps,
            ...inputAriaOf({ id, helperText, label: ariaLabel, describedBy: ariaDescribedBy, busy: ariaBusy }),
          }}
          InputProps={{
            startAdornment: startAdornment && (
              <InputAdornment position="start">{startAdornment}</InputAdornment>
            ),
            endAdornment: <EndAdornment loading={loading} endAdornment={endAdornment} variant={variant} />,
          }}
          {...SIZE_MAP[size]}
          {...props}
          id={id}
        />
      </LabelledFieldContext.Provider>
    );
  };
}

/** The `Input` component every entry exports. */
export type InputComponent<P extends InputProps = InputProps> = React.ForwardRefExoticComponent<
  P & React.RefAttributes<HTMLInputElement>
>;

/**
 * `Input` over a given text field (FUT-1054). The generic entry passes the
 * field that renders any MUI variant; `./outlined` passes one that only ever
 * imports `OutlinedInput`. Everything else — styles, adornments, the ARIA
 * routing — is this one body, so the two cannot drift.
 */
export function createInput(TextField: TextFieldSlimComponent): InputComponent {
  const Input = React.forwardRef<HTMLInputElement, InputProps>(inputRenderer(styledField(TextField)));
  Input.displayName = 'Input';
  return Input;
}
