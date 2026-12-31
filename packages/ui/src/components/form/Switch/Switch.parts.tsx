import Box from '@mui/material/Box/index.js';
import FormHelperText from '@mui/material/FormHelperText/index.js';
import MuiSwitch from '@mui/material/Switch/index.js';
import Typography from '@mui/material/Typography/index.js';
import { styled, useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { LABEL_GAP_UNITS, SWITCH_ICON_SIZES, TAP_TARGET_MIN } from './Switch.metrics';
import { switchSx, trackInk } from './Switch.styles';
import type { SwitchFlags } from './Switch.styles';
import { useTapArea } from './Switch.tap-load';
import type { SwitchProps } from './Switch.types';
import { sxRem } from '../../../tokens/relative';
import type { SizeValue } from '../../../tokens/vocabulary';
import { controlWord } from '../../../tokens/control-word';

const StyledSwitch = styled(MuiSwitch, {
  shouldForwardProp: (prop) =>
    ![
      'customVariant',
      'customColor',
      'customSize',
      'glow',
      'glass',
      'gradient',
      'trackWidth',
      'trackHeight',
      'onText',
      'offText',
      'loading',
      'ripple',
      'pulse',
      'tapSize',
    ].includes(prop as string),
})<SwitchFlags>(({ theme, ...flags }) => ({ ...switchSx(theme, flags) }));

/**
 * A top or bottom label stacks and aligns to the start; start/end sit the label
 * beside the control and centre it.
 */
const StyledLabelContainer = styled(Box, {
  shouldForwardProp: (prop) => !['labelPosition', 'error'].includes(prop as string),
})<{ labelPosition?: string; error?: boolean }>(({ theme, labelPosition, error }) => {
  const stacked = labelPosition === 'top' || labelPosition === 'bottom';

  return {
    display: 'flex',
    alignItems: stacked ? 'flex-start' : 'center',
    flexDirection:
      labelPosition === 'top' ? 'column' : labelPosition === 'bottom' ? 'column-reverse' : 'row',
    gap: theme.spacing(stacked ? LABEL_GAP_UNITS.stacked : LABEL_GAP_UNITS.beside),
    width: '100%',
    ...(error && { '& .MuiTypography-root': { color: controlWord(theme, 'error') } }),
  };
});

/**
 * A plain wrapper over the styled row. Exporting the styled component itself
 * needs a @mui/system reference tsc calls unportable (TS2742).
 */
const LabelContainer: React.FC<{
  labelPosition?: string;
  error?: boolean;
  children: React.ReactNode;
}> = ({ labelPosition, error, children }) => (
  <StyledLabelContainer labelPosition={labelPosition} error={error}>
    {children}
  </StyledLabelContainer>
);

export interface SwitchIconProps {
  icon: React.ReactNode;
  /** True when this icon is the one the current state should show. */
  shown: boolean;
  animated: boolean;
  size: string;
  side: 'on' | 'off';
  /** The ink that reads on the track in the state this icon is shown in. */
  ink: string;
}

/**
 * One of the two icons overlaid on the track. The on icon slides to the left
 * edge when checked and the off icon to the right when unchecked; they are
 * mirror images, so they share this component rather than being written twice.
 */
export const SwitchIcon: React.FC<SwitchIconProps> = ({
  icon,
  shown,
  animated,
  size,
  side,
  ink,
}) => {
  const isOn = side === 'on';
  // Centred while hidden; shown, the whole of it lies on the track its ink is held on, none past the edge.
  const across = shown ? '0' : isOn ? '-50%' : '50%';

  return (
    <Box
      sx={{
        position: 'absolute',
        top: '50%',
        ...(isOn ? { left: shown ? sxRem(4) : '50%' } : { right: shown ? sxRem(4) : '50%' }),
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        opacity: shown ? 1 : 0,
        transform: `translate(${across}, -50%) scale(${shown && animated ? 1 : 0.8})`,
        pointerEvents: 'none',
        zIndex: 2,
        color: ink,
        fontSize: sxRem(SWITCH_ICON_SIZES[size as SizeValue] ?? SWITCH_ICON_SIZES.md),
      }}
    >
      {icon}
    </Box>
  );
};

export interface SwitchControlProps extends SwitchFlags {
  checked?: boolean;
  onChange?: SwitchProps['onChange'];
  onIcon?: React.ReactNode;
  offIcon?: React.ReactNode;
  animated: boolean;
  size: string;
  dataTestId?: string;
  switchRef?: React.Ref<HTMLButtonElement>;
  /** The id the label points at — always set, so the input always has one. */
  inputId: string;
  /** The caller's own `inputProps`, merged rather than spread over (FUT-1905). */
  inputProps?: React.InputHTMLAttributes<HTMLInputElement>;
  /** The description's id, appended to whatever the caller described it by. */
  describedBy?: string;
  rest: Record<string, unknown>;
}

/** The control itself: the track, and the two icons that may sit over it. */
export const SwitchControl: React.FC<SwitchControlProps> = ({
  checked,
  onChange,
  onIcon,
  offIcon,
  animated,
  size,
  dataTestId,
  switchRef,
  inputId,
  inputProps,
  describedBy,
  rest,
  ...flags
}) => {
  const props = rest as Record<string, unknown> & { disabled?: boolean };
  const theme = useTheme();
  const disabled = Boolean(flags.loading || props.disabled);
  const tapArea = useTapArea({ tapSize: flags.tapSize, inputId, inert: disabled, dataTestId });

  return (
    <Box sx={{ position: 'relative', display: 'inline-flex' }}>
      {tapArea}
      <StyledSwitch
        ref={switchRef}
        {...flags}
        tapSize={tapArea ? flags.tapSize : undefined}
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        {...props}
        /*
          AFTER `props`, not before it (FUT-1905). `inputProps` used to be
          written first and `{...props}` spread over it, so a caller passing
          `inputProps` of its own silently replaced the whole object — losing
          the `data-testid` every spec finds this control by, and the `id` the
          label points at.

          The order inside is the contract. Everything the component DEFAULTS
          goes first, so a caller's own key still wins — that is what it could
          do before, and a fix for a clobber must not become a clobber the
          other way. Only the two the component OWNS come last: the `id`, which
          already resolved the caller's spelling of it (`switchIds`), and
          `aria-describedby`, which by then already CONTAINS whatever the
          caller passed, in either spelling.
        */
        inputProps={
          {
            'aria-label': props['aria-label'],
            'data-testid': dataTestId || 'switch',
            ...inputProps,
            id: inputId,
            'aria-describedby': describedBy,
          } as React.InputHTMLAttributes<HTMLInputElement>
        }
      />

      {onIcon && (
        <SwitchIcon
          icon={onIcon}
          shown={Boolean(checked)}
          animated={animated}
          size={size}
          side="on"
          ink={trackInk(theme, flags, { checked: true, disabled })}
        />
      )}
      {offIcon && (
        <SwitchIcon
          icon={offIcon}
          shown={!checked}
          animated={animated}
          size={size}
          side="off"
          ink={trackInk(theme, flags, { checked: false, disabled })}
        />
      )}
    </Box>
  );
};

/**
 * The helper line, which is where a validation message lands — so it is
 * `aria-describedby`'d like the description (FUT-1905).
 *
 * It carried no `id` and nothing pointed at it, which means an `error` state
 * announced as "checkbox, checked" and nothing else: the one sentence saying
 * WHY was on screen and outside the accessibility tree.
 */
export const SwitchHelper: React.FC<{
  helperText?: React.ReactNode;
  error?: boolean;
  dataTestId?: string;
  id?: string;
}> = ({ helperText, error, dataTestId, id }) =>
  helperText ? (
    <FormHelperText
      id={id}
      error={error}
      sx={{ mt: 1, '&&': { color: (theme) => controlWord(theme, error ? 'error' : 'secondary') } }}
      data-testid={dataTestId ? `${dataTestId}-helper` : 'switch-helper'}
    >
      {helperText}
    </FormHelperText>
  ) : null;

/**
 * The label, WIRED to the input it names (FUT-1905).
 *
 * It used to be a `<p>` rendered as the control's sibling, with no `for`, no
 * `id` on the input and no `aria-labelledby` — so a labelled `Switch` announced
 * as "checkbox, checked" with no name, and clicking the words did nothing. Every
 * `Switch` in a consumer app was affected, not one call site, and the workaround
 * each had to write was a hand-typed `aria-label` duplicating the text already
 * on screen.
 *
 * A real `<label for>` fixes the name and the pointer in the same stroke, and it
 * is also the answer to the TAP TARGET: no size in `SWITCH_SIZES` clears the
 * 40px floor (`xl` is 34px tall), so the control cannot be made big enough by
 * passing a bigger `size` — instead the label becomes the target, which is how
 * this is normally solved. Hence `display: flex` and `TAP_TARGET_MIN`: the
 * label fills its half of the row and is never shorter than the floor.
 *
 * The DESCRIPTION stays outside the label and is pointed at by
 * `aria-describedby` instead: inside it, a two-line explanation would be read
 * out as part of the control's name.
 */
const SwitchLabel: React.FC<{
  label: React.ReactNode;
  description?: React.ReactNode;
  error?: boolean;
  dataTestId?: string;
  /** The input's id. Omitted only where there is no input to point at. */
  htmlFor?: string;
  descriptionId?: string;
  disabled?: boolean;
}> = ({ label, description, error, dataTestId, htmlFor, descriptionId, disabled }) => (
  <Box sx={{ flex: 1, minWidth: 0 }}>
    <Typography
      component="label"
      htmlFor={htmlFor}
      variant="body2"
      fontWeight={500}
      sx={{
        color: (theme) => controlWord(theme, error ? 'error' : 'primary'),
        display: 'flex',
        alignItems: 'center',
        // The floor applies to the row the label shares with the control. A
        // description already makes the row taller than 40px, so forcing it
        // there would only add blank space.
        ...(description ? {} : { minHeight: sxRem(TAP_TARGET_MIN) }),
        // A disabled control's label toggles nothing, so it must not wear the
        // cursor that says it does.
        ...(htmlFor && !disabled ? { cursor: 'pointer' } : {}),
      }}
      data-testid={dataTestId ? `${dataTestId}-label` : 'switch-label'}
    >
      {label}
    </Typography>
    {description && (
      <Typography
        id={descriptionId}
        variant="caption"
        sx={{ color: (theme) => controlWord(theme, error ? 'error' : 'secondary'), display: 'block', mt: 0.5 }}
      >
        {description}
      </Typography>
    )}
  </Box>
);

/**
 * The control and its label in one row, or the control alone.
 *
 * Lives here rather than inline in `Switch.tsx` because the two branches only
 * differ in what surrounds the control — and the component that assembles them
 * was long enough that the wiring got hard to see between them.
 */
export const SwitchRow: React.FC<{
  label?: React.ReactNode;
  description?: React.ReactNode;
  labelPosition?: string;
  error?: boolean;
  dataTestId?: string;
  htmlFor: string;
  descriptionId?: string;
  disabled?: boolean;
  control: React.ReactNode;
}> = ({
  label,
  description,
  labelPosition,
  error,
  dataTestId,
  htmlFor,
  descriptionId,
  disabled,
  control,
}) => {
  if (!label) return <>{control}</>;

  return (
    <LabelContainer labelPosition={labelPosition} error={error}>
      {labelPosition === 'start' && control}

      <SwitchLabel
        label={label}
        description={description}
        error={error}
        dataTestId={dataTestId}
        htmlFor={htmlFor}
        descriptionId={descriptionId}
        disabled={disabled}
      />

      {labelPosition !== 'start' && control}
    </LabelContainer>
  );
};
