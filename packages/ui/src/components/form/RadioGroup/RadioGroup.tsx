import Box from '@mui/material/Box/index.js';
import FormHelperText from '@mui/material/FormHelperText/index.js';
import React, { forwardRef, useEffect, useRef } from 'react';

import { withDefaults } from '../../../utils/withDefaults';

import type { RadioOption, RadioGroupProps } from './RadioGroup.types';
import { CardRadios } from './RadioGroup.cards';
import { hasLongLabel } from './RadioGroup.metrics';
import { COLUMNS_CONTAINER, groupWord, isCompactCard } from './RadioGroup.styles';
import { RowRadios } from './RadioGroup.rows';
import {
  ButtonRadios,
  DefaultRadios,
  GroupLabel,
  SegmentRadios,
  testId,
} from './RadioGroup.variants';
import type { VariantProps } from './RadioGroup.variants';

const DEFAULTS = {
  variant: 'default',
  color: 'primary',
  size: 'md',
  error: false,
  glassLabel: false,
  glow: false,
  glass: false,
  gradient: false,
  direction: 'column',
  showDescriptions: true,
} satisfies Partial<RadioGroupProps>;

type ResolvedProps = RadioGroupProps & Required<Pick<RadioGroupProps, keyof typeof DEFAULTS>>;

const VARIANTS: Record<string, React.FC<VariantProps>> = {
  cards: CardRadios,
  buttons: ButtonRadios,
  segments: SegmentRadios,
  rows: RowRadios,
  default: DefaultRadios,
};

export const RadioGroup = forwardRef<HTMLDivElement, RadioGroupProps>((props, ref) => {
  const {
    variant, color, size, options, label, error, helperText, glassLabel,
    glow, glass, gradient, direction, showDescriptions, value, onChange, dataTestId, indicator,
    descriptionsFrom, focusChosen, columns,
    ...rest
  } = withDefaults(props, DEFAULTS) as ResolvedProps;
  const root = useRef<HTMLDivElement>(null);

  // Keyboard first: the chosen option takes focus when the group mounts.
  useEffect(() => {
    if (!focusChosen) return;
    root.current
      ?.querySelector<HTMLElement>('input[type="radio"]:checked, [role="radio"][aria-checked="true"]')
      ?.focus();
    // Only on mount (`focusChosen` is read once): a later choice is the person's own and already has focus.
  }, [focusChosen]);

  // One place that turns a click into the ChangeEvent MUI's onChange expects.
  // The cards, buttons and segments variants each had this written out.
  const handleSelect = (option: RadioOption) => {
    if (option.disabled || !onChange) return;
    const event = { target: { value: option.value } } as React.ChangeEvent<HTMLInputElement>;
    onChange(event, option.value);
  };

  const Variant = VARIANTS[variant] ?? DefaultRadios;
  const cards = variant === 'cards' && !isCompactCard(size) ? color : undefined;
  const pills = variant === 'buttons' ? color : undefined;

  return (
    <Box ref={root} data-testid={dataTestId} sx={columns !== undefined && hasLongLabel(options) ? COLUMNS_CONTAINER : undefined}>
      {label && (
        <GroupLabel glass={glassLabel} error={error} cards={cards} pills={pills} glow={glow} dataTestId={dataTestId}>
          {label}
        </GroupLabel>
      )}

      <Variant
        options={options}
        value={value}
        color={color}
        size={size}
        direction={direction}
        showDescriptions={showDescriptions}
        glass={glass}
        gradient={gradient}
        glow={glow}
        dataTestId={dataTestId}
        onSelect={handleSelect}
        groupRef={ref}
        onChange={onChange}
        rest={rest}
        label={label}
        indicator={indicator}
        descriptionsFrom={descriptionsFrom}
        columns={columns}
      />

      {helperText && (
        <FormHelperText
          error={error}
          sx={(theme) => ({ mt: 1, '&, &.Mui-error': { color: groupWord(theme, 'secondary', { error, cards, pills, glow }) } })}
          data-testid={testId(dataTestId, 'helper-text')}
        >
          {helperText}
        </FormHelperText>
      )}
    </Box>
  );
});

RadioGroup.displayName = 'RadioGroup';
