import FormHelperText from '@mui/material/FormHelperText/index.js';
import InputLabel from '@mui/material/InputLabel/index.js';
import MenuItem from '@mui/material/MenuItem/index.js';
import MuiSelect from '@mui/material/Select/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { joinIds } from './Select.aria';
import { formControlSize, SelectFieldControl, WRAPPED_OPTION } from './Select.styles';
import type { MenuSelectProps, SelectProps } from './Select.types';

import { splitTestId } from '../../../platform/test-id';
import { asFieldSize } from '../../../tokens/field-height';
import { backOnPage } from '../../../tokens/page-around';

/**
 * `wrapOptions` on a menu row. MUI gives the menu the field's width as its
 * minimum and grows it to the longest row; a row that asks for no width of its
 * own, and fills what it gets, leaves the menu at the field's.
 */
const WRAPPED_ROW = { ...WRAPPED_OPTION, width: 0, minWidth: '100%' } as const;

/** The menu is the page's paper, and so are its words: the field alone stands in the filled `Box` around it. */
const rowSx = (wrapOptions: boolean | undefined) => (theme: Theme) => ({
  color: backOnPage(theme).palette.text.primary,
  ...(wrapOptions && WRAPPED_ROW),
});

/**
 * Build the placeholder item plus one MenuItem per option. Returns a flat ARRAY
 * (not a Fragment): MUI `Select` enumerates its children with `React.Children`,
 * which does not descend into Fragments — a Fragment would hide every option.
 */
function renderMenuItems(
  options: SelectProps['options'],
  placeholder: string | undefined,
  dataTestId: string | undefined,
  wrapOptions: boolean | undefined,
): React.ReactNode[] {
  const sx = rowSx(wrapOptions);
  const optionTestId = (value: string | number): string =>
    dataTestId ? `${dataTestId}-option-${value}` : `option-${value}`;
  const items = options.map((option) => (
    <MenuItem
      key={option.value}
      value={option.value}
      disabled={option.disabled}
      sx={sx}
      data-testid={optionTestId(option.value)}
    >
      {option.label}
    </MenuItem>
  ));
  if (placeholder) {
    items.unshift(
      <MenuItem key="__placeholder__" value="" disabled sx={sx}>
        {placeholder}
      </MenuItem>,
    );
  }
  return items;
}

/**
 * `role="combobox"` sits on MUI's display DIV, not on the hidden
 * native input that `{...props}` reaches — so an `aria-label` passed
 * to this component never landed on the element carrying the role,
 * and MUI's `aria-labelledby` then fell back to that div's OWN id.
 * The control announced as its current value: a filter's field
 * select read "Status" instead of "Filtro 1 — campo".
 *
 * Forwarding it here names the right element. The explicit
 * `undefined` clears that self-referential `aria-labelledby`, which
 * would otherwise win — a labelledby always beats a label in the
 * accessible-name computation.
 */
function displayNaming(ariaLabel: string | undefined): SelectProps['SelectDisplayProps'] {
  return ariaLabel === undefined ? undefined : { 'aria-label': ariaLabel, 'aria-labelledby': undefined };
}

const MenuField = React.forwardRef<HTMLDivElement, SelectProps>(
  (
    {
      // `variant`/`size`/`glow`/`pulse` intentionally have no defaults: undefined
      // resolves to the default variant, MUI's medium size, and no glow/pulse —
      // keeping this render function under the complexity budget.
      variant,
      options,
      label,
      helperText,
      fullWidth = true,
      size,
      error,
      placeholder,
      glow,
      pulse,
      value,
      'aria-label': ariaLabel,
      wrapOptions,
      ...rest
    },
    ref,
  ) => {
    const { testId: dataTestId, rest: props } = splitTestId(rest);
    const labelId = React.useId();
    const helperTextId = React.useId();
    const selectId = React.useId();

    return (
      <SelectFieldControl
        fullWidth={fullWidth}
        size={formControlSize(size)}
        error={error}
        customVariant={variant}
        fieldSize={asFieldSize(size)}
        glow={glow} pulse={pulse}
        ref={ref}
        data-testid={dataTestId}
      >
        {label && (
          <InputLabel id={labelId} htmlFor={selectId}>
            {label}
          </InputLabel>
        )}
        <MuiSelect
          id={selectId}
          labelId={label ? labelId : undefined}
          label={label}
          displayEmpty={Boolean(placeholder)}
          data-testid={dataTestId ? `${dataTestId}-select` : 'select'}
          value={value ?? ''}
          {...props}
          aria-describedby={joinIds(helperText ? helperTextId : undefined, props['aria-describedby'])}
          SelectDisplayProps={displayNaming(ariaLabel)}
        >
          {renderMenuItems(options, placeholder, dataTestId, wrapOptions)}
        </MuiSelect>
        {helperText && (
          <FormHelperText id={helperTextId} error={error}>
            {helperText}
          </FormHelperText>
        )}
      </SelectFieldControl>
    );
  },
);

MenuField.displayName = 'MenuField';

/**
 * The menu select alone: it never becomes a search box, whatever the count.
 *
 * For a screen that pays for every byte it ships. `Select` imports the
 * searchable engine (MUI `Autocomplete`) to decide at render time, so every
 * bundle that renders one carries it, a two-option menu included. This module
 * imports no part of that engine, and `@12-apps/ui/form/MenuSelect` is an entry
 * of its own, so importing it cannot pull `Autocomplete` (or the `Chip` it
 * brings) into a bundle. Same props, events and test ids as `Select`, so a call site
 * can switch between the two without touching anything else.
 */
export const MenuSelect = React.forwardRef<HTMLDivElement, MenuSelectProps>((props, ref) => {
  // `Select` hands its whole props over, so the searchable path's own two can
  // still arrive at runtime: nothing for MUI's Select to receive.
  const {
    searchable: _searchable,
    noOptionsText: _noOptionsText,
    ...menuProps
  } = props as SelectProps;
  return <MenuField {...menuProps} ref={ref} />;
});

MenuSelect.displayName = 'MenuSelect';
