import Box from '@mui/material/Box/index.js';
import TextField from '@mui/material/TextField/index.js';
import { styled } from '@mui/material/styles/index.js';
import React, { forwardRef } from 'react';

import type { Theme } from '@mui/material/styles/index.js';

import { rem } from '../../../tokens/relative';
import { withDefaults } from '../../../utils/withDefaults';

import { startsGroup } from './InputOTP.core';
import { useOtpDigits } from './InputOTP.hooks';
import { OTP_FIT_GAP_PX, OTP_FIT_GROUP_GAP_PX, OTP_GROUP_GAP_PX } from './InputOTP.metrics';
import { otpSlotSx } from './InputOTP.styles';
import type { OtpSlotFlags } from './InputOTP.styles';
import type { InputOTPProps } from './InputOTP.types';

const StyledOTPInput = styled(TextField, {
  shouldForwardProp: (prop) =>
    !['customColor', 'customSize', 'glass', 'gradient', 'fitWidth'].includes(prop as string),
})<OtpSlotFlags>(({ theme, ...flags }) => ({ ...otpSlotSx(theme, flags) }));

/**
 * What tells a phone that a `numeric` code is digits (FUT-4144).
 *
 * The hook already refused letters, but nothing reached the `<input>` to say
 * so, and the courier's six-digit join code opened the letter keyboard.
 * `inputMode` picks the keypad; `pattern` is what iOS reads for the same; and
 * `one-time-code` on the FIRST slot lets the phone offer a code from an SMS —
 * the first slot, because it is the one that takes a paste and spreads it.
 * `alphanumeric` and `masked` are left exactly as they were.
 */
function keypadProps(variant: InputOTPProps['variant'], index: number): Record<string, string> {
  if (variant !== 'numeric') return {};
  return {
    inputMode: 'numeric',
    pattern: '[0-9]*',
    ...(index === 0 ? { autoComplete: 'one-time-code' } : {}),
  };
}

/**
 * One character per slot — except the numeric FIRST slot, which carries
 * `one-time-code`: the phone's SMS fill writes the whole code there in one
 * change, and a `maxLength` of 1 would cut it to one digit before the hook
 * could spread it.
 *
 * The code's length PLUS ONE: a phone that INSERTS the code at the caret keeps
 * the digit already there in front (`4` + `482913`), and the browser caps that
 * insertion at `maxlength` BEFORE the hook sees it. At the bare length it
 * arrived as `448291` — a wrong code that looks whole. One more character lets
 * the hook see the leading digit and drop it. A keystroke into the slot once
 * filled is still refused, by the hook, as `maxLength={1}` refused it.
 */
const slotMaxLength = (variant: InputOTPProps['variant'], index: number, length: number): number =>
  variant === 'numeric' && index === 0 ? length + 1 : 1;

const OTP_ROW_SX = { display: 'flex', gap: 1, justifyContent: 'center', alignItems: 'center' } as const;

/** `fit="width"`: the row takes its parent's width and the slots share it (`otpSlotSx`). */
const OTP_FIT_ROW_SX = {
  ...OTP_ROW_SX,
  width: '100%',
  gap: (theme: Theme) => rem(theme, OTP_FIT_GAP_PX),
} as const;

/**
 * `groupSize`'s separator (FUT-6875): an empty spacer that holds its width
 * while the slots share the rest, so `fit="width"` needs no arithmetic here.
 * Hidden from assistive tech: the group is one code, read as one.
 */
const separatorSx = (fit: InputOTPProps['fit']) =>
  ({
    flex: 'none',
    alignSelf: 'stretch',
    width: (theme: Theme) => rem(theme, fit === 'width' ? OTP_FIT_GROUP_GAP_PX : OTP_GROUP_GAP_PX),
  }) as const;

const DEFAULTS = {
  variant: 'numeric',
  color: 'primary',
  size: 'md',
  length: 6,
  value: '',
  glass: false,
  gradient: false,
  autoFocus: false,
  error: false,
  disabled: false,
} satisfies Partial<InputOTPProps>;

type ResolvedProps = InputOTPProps & Required<Pick<InputOTPProps, keyof typeof DEFAULTS>>;

export const InputOTP = forwardRef<HTMLDivElement, InputOTPProps>((props, ref) => {
  const {
    variant, color, size, length, value, onChange, onComplete,
    glass, gradient, autoFocus, error, disabled, dataTestId, fit, groupSize,
    ...rest
  } = withDefaults(props, DEFAULTS) as ResolvedProps;

  const { digits, inputRefs, handleInputChange, handleKeyDown, handlePaste } = useOtpDigits({
    variant,
    length,
    value,
    onChange,
    onComplete,
  });

  return (
    <Box
      ref={ref}
      data-testid={dataTestId}
      // A group, so the `aria-label` a caller gives the code names the six
      // slots together: on a plain `div` it named nothing anyone could reach.
      role="group"
      sx={fit === 'width' ? OTP_FIT_ROW_SX : OTP_ROW_SX}
      {...rest}
    >
      {digits.map((digit, index) => (
        <React.Fragment key={index}>
          {startsGroup(index, length, groupSize) && (
            <Box
              aria-hidden
              data-otp-separator=""
              data-testid={dataTestId ? `${dataTestId}-separator-${index}` : undefined}
              sx={separatorSx(fit)}
            />
          )}
          <StyledOTPInput
            ref={(el: HTMLDivElement | null) => {
              inputRefs.current[index] = el?.querySelector('input') || null;
            }}
            customColor={color}
            customSize={size}
            glass={glass}
            gradient={gradient}
            fitWidth={fit === 'width'}
            // `masked` keeps the digit in state and shows a bullet in its place.
            value={variant === 'masked' ? (digit ? '•' : '') : digit}
            onChange={(e) => handleInputChange(index, e.target.value)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            // Only the first slot takes a paste; it fills the rest itself.
            onPaste={index === 0 ? handlePaste : undefined}
            autoFocus={autoFocus && index === 0}
            error={error}
            disabled={disabled}
            inputProps={{
              maxLength: slotMaxLength(variant, index, length),
              style: { textAlign: 'center' },
              'data-testid': dataTestId ? `${dataTestId}-slot-${index}` : undefined,
              ...keypadProps(variant, index),
            }}
          />
        </React.Fragment>
      ))}
    </Box>
  );
});

InputOTP.displayName = 'InputOTP';
