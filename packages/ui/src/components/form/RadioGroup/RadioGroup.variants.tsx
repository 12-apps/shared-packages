import Box from '@mui/material/Box/index.js';
import ButtonBase from '@mui/material/ButtonBase/index.js';
import CardContent from '@mui/material/CardContent/index.js';
import FormControlLabel from '@mui/material/FormControlLabel/index.js';
import FormLabel from '@mui/material/FormLabel/index.js';
import Radio from '@mui/material/Radio/index.js';
import MuiRadioGroup from '@mui/material/RadioGroup/index.js';
import Typography from '@mui/material/Typography/index.js';
import { styled } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { hasLongLabel } from './RadioGroup.metrics';
import {
  buttonRadioSx,
  columnsSx,
  formLabelSx,
  markSx,
  optionSx,
  segmentButtonSx,
  segmentContainerSx,
} from './RadioGroup.styles';
import type { GroupWord, SurfaceFlags } from './RadioGroup.styles';
import type { RadioOption, RadioGroupProps } from './RadioGroup.types';
import type { RadioCardColours } from '../../../tokens/radio-paint';
import { muiSize } from '../../../tokens/vocabulary';
import type { RadioProps } from '@mui/material/Radio/index.js';

const StyledFormLabel = styled(FormLabel, {
  shouldForwardProp: (prop) => !['glass', 'error', 'cards', 'pills', 'glow'].includes(prop as string),
})<GroupWord>(({ theme, ...where }) => ({
  ...formLabelSx(theme, where),
}));

const StyledButtonRadio = styled(ButtonBase, {
  shouldForwardProp: (prop) =>
    !['selected', 'customColor', 'glass', 'gradient', 'customSize', 'animated'].includes(
      prop as string,
    ),
})<SurfaceFlags>(({ theme, ...flags }) => ({ ...buttonRadioSx(theme, flags) }));

const StyledSegmentContainer = styled(Box, {
  shouldForwardProp: (prop) => !['glass', 'customColor'].includes(prop as string),
})<{ glass?: boolean; customColor?: string }>(({ theme, glass, customColor }) => ({
  ...segmentContainerSx(theme, glass, customColor),
}));

const StyledSegmentButton = styled(ButtonBase, {
  shouldForwardProp: (prop) =>
    !['selected', 'customColor', 'customSize', 'animated', 'glass'].includes(prop as string),
})<SurfaceFlags>(({ theme, ...flags }) => ({ ...segmentButtonSx(theme, flags) }));


export interface VariantProps {
  options: RadioOption[];
  value?: unknown;
  color: NonNullable<RadioGroupProps['color']>;
  size: NonNullable<RadioGroupProps['size']>;
  direction: NonNullable<RadioGroupProps['direction']>;
  showDescriptions: boolean;
  glass: boolean;
  gradient: boolean;
  glow: boolean;
  dataTestId?: string;
  onSelect: (option: RadioOption) => void;
  /** Only the default variant hands its ref and extra props to MUI's group. */
  groupRef?: React.Ref<HTMLDivElement>;
  onChange?: RadioGroupProps['onChange'];
  rest?: Record<string, unknown>;
  /** The group's label, which names the cards variant's `radiogroup`. */
  label?: string;
  /** The cards variant draws a radio in each card (FUT-4477). */
  indicator?: boolean;
  /** `rows`: the width from which a pickable row shows its description. */
  descriptionsFrom?: number;
  /** `default` and `cards`: the options in this many equal columns. */
  columns?: number;
  /** The `rows` look paints a frame round each option, and its words are read there. */
  isFramed?: boolean;
}

/** `columns` as the group's own `sx`: a grid in place of the direction (see `columnsSx`). */
export const groupLayoutSx = (columns: number | undefined, options: readonly RadioOption[], flex: CSSObject) =>
  (theme: Theme): CSSObject =>
    columns === undefined ? flex : columnsSx(theme, columns, hasLongLabel(options));

/** `${dataTestId}-${suffix}`, or nothing when the caller supplied no id. */
export const testId = (base: string | undefined, suffix: string) =>
  base ? `${base}-${suffix}` : undefined;

/**
 * MUI's Radio has no `danger` (this component's palette calls the error colour
 * that) and no `neutral`, so the names are translated at the boundary.
 */
const muiRadioColor = (color: string) =>
  color === 'danger'
    ? 'error'
    : color === 'neutral'
      ? 'default'
      : (color as 'primary' | 'secondary' | 'success' | 'warning' | 'error');

/** An option's icon beside its label, the run every variant but `cards` uses. */
const OptionLabel: React.FC<{ option: RadioOption; testIdValue?: string }> = ({
  option,
  testIdValue,
}) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }} data-testid={testIdValue}>
    {option.icon}
    {option.label}
  </Box>
);

/** The option's own test id, on the native input (a `data-*` attribute is not in the input's props type). */
const optionInputProps = (option: RadioOption): RadioProps['inputProps'] => {
  const props: Record<string, string> = option.dataTestId ? { 'data-testid': option.dataTestId } : {};
  return props;
};

export const DefaultRadios: React.FC<VariantProps> = ({
  options,
  value,
  color,
  size,
  direction,
  showDescriptions,
  dataTestId,
  groupRef,
  onChange,
  rest,
  columns,
  isFramed = false,
}) => (
  <MuiRadioGroup
    ref={groupRef}
    value={value}
    onChange={onChange}
    {...rest}
    sx={[
      { gap: 1 },
      groupLayoutSx(columns, options, { flexDirection: direction }),
      // In a track the label keeps MUI's leading inset but not its trailing 16px, and may shrink.
      columns === undefined ? {} : { '& > .MuiFormControlLabel-root': { mr: 0, minWidth: 0 } },
    ]}
    data-testid={testId(dataTestId, 'group')}
  >
    {options.map((option, index) => (
      <FormControlLabel
        key={option.value}
        value={option.value}
        disabled={option.disabled}
        sx={(theme) => optionSx(theme, color, isFramed)}
        data-testid={testId(dataTestId, `option-${index}`)}
        control={
          <Radio
            color={muiRadioColor(color)}
            // MUI's own `Radio` types `size` as `'small' | 'medium'` only, but its
            // glyph (`RadioButtonIcon`, an `SvgIcon`) reads whatever `size` it is
            // given as its own `fontSize` and draws it at that step regardless —
            // `'large'` already renders at 35px (`SvgIcon.js`'s own
            // `fontSize: pxToRem(35)` for that step), MUI's public type just never
            // advertised it. Confined to this one call site rather than a module
            // augmentation, which would widen every consumer's `Radio` type.
            size={muiSize(size) as RadioProps['size']}
            data-testid={testId(dataTestId, `radio-${index}`)}
            inputProps={optionInputProps(option)}
            disableFocusRipple
            sx={(theme) => markSx(theme, color, isFramed)}
          />
        }
        label={
          <Box
            sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
            data-testid={testId(dataTestId, `label-${index}`)}
          >
            {option.icon}
            <Box>
              <Typography>{option.label}</Typography>
              {option.description && showDescriptions && (
                <Typography variant="caption">
                  {option.description}
                </Typography>
              )}
            </Box>
          </Box>
        }
      />
    ))}
  </MuiRadioGroup>
);

export interface CardBodyProps {
  /** A visible radio before the label, presentational: the card is the radio. */
  indicator?: boolean;
  /**
   * `xs`/`sm` cards: the card's own padding is the only padding, the gaps are
   * tighter and the label is body-sized, so four fit on a row in a form.
   */
  compact?: boolean;
  option: RadioOption;
  index: number;
  isSelected: boolean;
  color: string;
  /** What the card paints and writes with. */
  colours: RadioCardColours;
  showDescriptions: boolean;
  dataTestId?: string;
}

/** The compact (`xs`/`sm`) and roomy faces of a card's body. */
const BODY_LOOK_SX = {
  compact: {
    content: { p: 0, '&:last-child': { pb: 0 } },
    gap: 1.5,
    label: 'body2',
    description: 'caption',
    // The caption at a plain line-height, not the letter-spaced 1.66.
    descriptionSx: { mt: 0.25, lineHeight: 1.35, letterSpacing: 0 },
  },
  roomy: { content: { p: 2, '&:last-child': { pb: 2 } }, gap: 2, label: 'subtitle1', description: 'body2', descriptionSx: { mt: 0.5 } },
} as const;

/** The presentational radio mark of `indicator`: the card itself is the radio. */
const CardIndicator: React.FC<{ checked: boolean; color: string; ink: string }> = ({ checked, color, ink }) => (
  <Radio
    checked={checked}
    tabIndex={-1}
    aria-hidden
    disableRipple
    color={muiRadioColor(color)}
    size="small"
    sx={{ p: 0, mt: 0.25, pointerEvents: 'none', '&&, &&.Mui-checked': { color: ink } }}
    inputProps={{ 'aria-hidden': true, tabIndex: -1 }}
  />
);

/** A card's contents: the icon, the label, and the optional description under it. */
export const CardBody: React.FC<CardBodyProps> = ({
  option,
  index,
  isSelected,
  color,
  colours,
  showDescriptions,
  dataTestId,
  indicator,
  compact,
}) => {
  const look = compact ? BODY_LOOK_SX.compact : BODY_LOOK_SX.roomy;
  const described = Boolean(option.description) && showDescriptions;
  const inks = option.disabled
    ? { word: colours.offWord, icon: colours.offWord, mark: colours.offMark }
    : colours;
  return (
    // Over the wash that grows from the card's centre.
    <CardContent sx={{ ...look.content, position: 'relative', zIndex: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: look.gap }}>
        {indicator && <CardIndicator checked={isSelected} color={color} ink={inks.mark} />}
        {option.icon && (
          <Box sx={{ mt: 0.5, color: inks.icon }}>
            {option.icon}
          </Box>
        )}
        <Box sx={{ flex: 1 }}>
          <Typography
            variant={look.label}
            fontWeight={600}
            sx={{ color: inks.word }}
            data-testid={testId(dataTestId, `label-${index}`)}
          >
            {option.label}
          </Typography>
          {described && (
            <Typography variant={look.description} component="p" sx={{ ...look.descriptionSx, color: colours.note }} data-description="">
              {option.description}
            </Typography>
          )}
        </Box>
      </Box>
    </CardContent>
  );
};

export { OptionLabel };

export const ButtonRadios: React.FC<VariantProps> = ({
  options, value, color, size, direction, glass, gradient, dataTestId, onSelect,
}) => (
  <Box
    sx={{ display: 'flex', flexDirection: direction, gap: 1, flexWrap: 'wrap' }}
    data-testid={testId(dataTestId, 'container')}
  >
    {options.map((option, index) => (
      <StyledButtonRadio
        key={option.value}
        selected={value === option.value}
        customColor={color}
        glass={glass}
        gradient={gradient}
        customSize={size}
        animated
        disabled={option.disabled}
        data-testid={testId(dataTestId, `button-${index}`)}
        onClick={() => onSelect(option)}
      >
        <OptionLabel option={option} testIdValue={testId(dataTestId, `label-${index}`)} />
      </StyledButtonRadio>
    ))}
  </Box>
);

export const SegmentRadios: React.FC<VariantProps> = ({
  options, value, color, size, glass, dataTestId, onSelect,
}) => (
  <StyledSegmentContainer
    glass={glass}
    customColor={color}
    data-testid={testId(dataTestId, 'container')}
  >
    {options.map((option, index) => (
      <StyledSegmentButton
        key={option.value}
        selected={value === option.value}
        customColor={color}
        customSize={size}
        glass={glass}
        animated
        disabled={option.disabled}
        data-testid={testId(dataTestId, `segment-${index}`)}
        onClick={() => onSelect(option)}
      >
        <OptionLabel option={option} testIdValue={testId(dataTestId, `label-${index}`)} />
      </StyledSegmentButton>
    ))}
  </StyledSegmentContainer>
);

/** The group's own label, which can carry the glass treatment independently. */
export const GroupLabel: React.FC<GroupWord & {
  dataTestId?: string;
  children: React.ReactNode;
}> = ({ dataTestId, children, ...where }) => (
  <StyledFormLabel {...where} data-testid={testId(dataTestId, 'label')}>
    {children}
  </StyledFormLabel>
);
