'use client';

import SearchIcon from '@mui/icons-material/Search';
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import Checkbox from '@mui/material/Checkbox/index.js';
import Divider from '@mui/material/Divider/index.js';
import InputAdornment from '@mui/material/InputAdornment/index.js';
import ListSubheader from '@mui/material/ListSubheader/index.js';
import Menu from '@mui/material/Menu/index.js';
import MenuItem from '@mui/material/MenuItem/index.js';
import type { PopoverVirtualElement } from '@mui/material/Popover/index.js';
import TextField from '@mui/material/TextField/index.js';
import React, { useMemo, useState } from 'react';

import type {
  MultiSelectDropdownProps,
  MultiSelectExtraOption,
  MultiSelectOption,
} from './ContentToolbar.types';
import { filterOptions, isClearDisabled, triggerText } from './MultiSelectDropdown.base';
import { MULTI_SELECT } from './MultiSelectDropdown.metrics';
import { InlineTrigger, PillTrigger, StackedTrigger } from './MultiSelectTriggers';
import { useHeldPillFace } from './useHeldPillFace';
import { EN_US_CONTENT_TOOLBAR_LABELS } from '../../../copy/en-US.content-toolbar';
import { fieldTextFieldStyles } from '../../../tokens/field-height';
import { sxRem } from '../../../tokens/relative';
import { RAISED_POPUP } from '../../../utils/raised-paper';

/** One checkbox menu row with an optional trailing count. */
function CheckboxRow({
  label,
  count,
  checked,
  onToggle,
}: {
  label: string;
  count?: number;
  checked: boolean;
  onToggle: (next: boolean) => void;
}): React.JSX.Element {
  return (
    <MenuItem onClick={() => onToggle(!checked)} sx={{ gap: 1, whiteSpace: 'normal' }}>
      <Checkbox checked={checked} size="small" disableRipple sx={{ p: 0, pointerEvents: 'none' }} tabIndex={-1} />
      <Box component="span" sx={{ flex: 1, minWidth: 0, textAlign: 'left', overflowWrap: 'anywhere' }}>
        {label}
        {count != null && (
          <Box component="span" sx={{ color: 'text.secondary' }}>
            {' '}
            ({count})
          </Box>
        )}
      </Box>
    </MenuItem>
  );
}

/**
 * The trigger's box as it was when the menu opened. A pill that names its
 * selection can leave the row as the menu closes, and a menu that followed it
 * would go to the corner. Only a window of another width measures it again.
 */
function heldBox(trigger: HTMLElement): PopoverVirtualElement {
  let width = window.innerWidth;
  let box = trigger.getBoundingClientRect();
  return {
    nodeType: 1,
    getBoundingClientRect: () => {
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        box = trigger.getBoundingClientRect();
      }
      return box;
    },
  };
}

/**
 * Generic multi-select dropdown with checkboxes, counts, an optional "Options"
 * section, and a "Clear" action. Faithful MUI port of the reference toolbar's
 * "Content Type" control. The menu stays open while toggling options.
 */
export function MultiSelectDropdown<TValue extends string = string>({
  label,
  options,
  selected,
  onToggle,
  onClear,
  allLabel = EN_US_CONTENT_TOOLBAR_LABELS.all,
  clearLabel,
  clearText,
  extraOptionsHeading,
  extraOptions,
  searchable,
  searchPlaceholder = EN_US_CONTENT_TOOLBAR_LABELS.search,
  noResultsLabel = EN_US_CONTENT_TOOLBAR_LABELS.noResults,
  layout = 'inline',
  namesSelection,
  holdsStill = namesSelection,
  'data-testid': testId,
  onOpenChange,
}: MultiSelectDropdownProps<TValue>): React.JSX.Element {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | PopoverVirtualElement | null>(null);
  const [query, setQuery] = useState('');
  const open = Boolean(anchorEl);
  const stacked = layout === 'stacked';
  const { triggerLabel, names } = triggerText({ label, options, selected, allLabel, namesSelection });
  const still = holdsStill === true && layout === 'pill';
  const { pillFace, holdFace, releaseFace } = useHeldPillFace(label, still, { selectedCount: selected.size, names });
  // Reset the query each time the menu closes so it reopens showing everything.
  const close = (): void => {
    setAnchorEl(null);
    releaseFace();
    setQuery('');
    onOpenChange?.(false);
  };
  // Auto-enable search for long lists (e.g. many categories) unless overridden.
  const showSearch = searchable ?? options.length > MULTI_SELECT.autoSearchAbove;
  const clearDisabled = isClearDisabled(selected, extraOptions);

  const openMenu = (event: React.MouseEvent<HTMLElement>): void => {
    setAnchorEl(still ? heldBox(event.currentTarget) : event.currentTarget);
    holdFace();
    onOpenChange?.(true);
  };
  const triggerProps = { triggerLabel, open, onOpen: openMenu, testId };

  const renderTrigger = (): React.JSX.Element => {
    if (stacked) return <StackedTrigger label={label} {...triggerProps} />;
    if (layout === 'pill')
      return <PillTrigger clearLabel={clearLabel} label={label} {...pillFace} onClear={onClear} {...triggerProps} />;
    return <InlineTrigger label={label} {...triggerProps} />;
  };

  return (
    <>
      {renderTrigger()}
      <MultiSelectMenu
        extraOptionsHeading={extraOptionsHeading} clearText={clearText} anchorEl={anchorEl}
        open={open}
        close={close}
        options={options}
        selected={selected}
        onToggle={onToggle}
        extraOptions={extraOptions}
        clearDisabled={clearDisabled}
        onClear={onClear}
        showSearch={showSearch}
        query={query}
        onQueryChange={setQuery}
        searchPlaceholder={searchPlaceholder}
        noResultsLabel={noResultsLabel}
        matchAnchorWidth={stacked}
        testId={testId}
      />
    </>
  );
}

/** Sticky search box at the top of the menu; keydowns don't reach the Menu's typeahead. */
function MenuSearchField({
  query,
  onQueryChange,
  placeholder,
  testId,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  placeholder: string;
  testId?: string;
}): React.JSX.Element {
  return (
    <Box
      sx={{ position: 'sticky', top: 0, zIndex: 1, bgcolor: 'background.paper', px: 1, py: 0.75 }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <TextField
        autoFocus
        size="small"
        sx={fieldTextFieldStyles}
        fullWidth
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder={placeholder}
        inputProps={{ 'aria-label': placeholder, 'data-testid': testId ? `${testId}-search` : undefined }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon sx={{ fontSize: sxRem(MULTI_SELECT.search.icon) }} />
            </InputAdornment>
          ),
        }}
      />
    </Box>
  );
}

interface MultiSelectMenuProps<TValue extends string> {
  anchorEl: HTMLElement | PopoverVirtualElement | null;
  open: boolean;
  close: () => void;
  options: MultiSelectOption<TValue>[];
  selected: ReadonlySet<TValue>;
  onToggle: (value: TValue, checked: boolean) => void;
  extraOptions?: MultiSelectExtraOption[];
  clearDisabled: boolean;
  onClear: () => void;
  showSearch: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  searchPlaceholder: string;
  noResultsLabel: string;
  extraOptionsHeading: string;
  clearText: string;
  /** Match the menu width to the trigger and left-align it (stacked select). */
  matchAnchorWidth?: boolean;
  testId?: string;
}

/**
 * Menu placement. Default: anchored to the trigger's right (toolbar). When
 * `matchAnchorWidth` (stacked select), match the trigger width and left-align so
 * the menu sits flush under the full-width control.
 */
function resolveMenuPlacement(
  matchAnchorWidth: boolean | undefined,
  anchorEl: HTMLElement | PopoverVirtualElement | null,
): { anchorWidth: number | undefined; align: 'left' | 'right' } {
  if (!matchAnchorWidth) return { anchorWidth: undefined, align: 'right' };
  return { anchorWidth: anchorEl instanceof HTMLElement ? anchorEl.offsetWidth : undefined, align: 'left' };
}

/** The (optional) search box + checkbox list + optional "Options" section + a "Clear" footer. */
function MultiSelectMenu<TValue extends string>({
  anchorEl,
  open,
  close,
  options,
  selected,
  onToggle,
  extraOptions,
  extraOptionsHeading,
  clearText,
  clearDisabled,
  onClear,
  showSearch,
  query,
  onQueryChange,
  searchPlaceholder,
  noResultsLabel,
  matchAnchorWidth,
  testId,
}: MultiSelectMenuProps<TValue>): React.JSX.Element {
  const visibleOptions = useMemo(() => filterOptions(options, query), [options, query]);
  const { anchorWidth, align } = resolveMenuPlacement(matchAnchorWidth, anchorEl);
  return (
    <Menu
      sx={RAISED_POPUP}
      anchorEl={anchorEl}
      open={open}
      onClose={close}
      anchorOrigin={{ vertical: 'bottom', horizontal: align }}
      transformOrigin={{ vertical: 'top', horizontal: align }}
      // Keep focus on the search box (don't let the Menu grab the first item),
      // and stop MUI's typeahead from swallowing keystrokes meant for the input.
      autoFocus={!showSearch}
      disableAutoFocusItem
      slotProps={{
        // Cap the height so a long list (e.g. many categories) scrolls instead
        // of running off-screen; the sticky search box stays pinned on top.
        paper: { sx: { minWidth: anchorWidth ?? sxRem(MULTI_SELECT.menuMinWidth), width: anchorWidth, maxHeight: sxRem(MULTI_SELECT.menuMaxHeight) } },
        list: { sx: { pt: showSearch ? 0 : undefined, pb: 0 } },
      }}
    >
      {showSearch && (
        <MenuSearchField query={query} onQueryChange={onQueryChange} placeholder={searchPlaceholder} testId={testId} />
      )}
      {visibleOptions.length === 0 && showSearch ? (
        <MenuItem disabled data-testid={testId ? `${testId}-no-results` : undefined} sx={{ fontSize: sxRem(MULTI_SELECT.noResults.fontSize) }}>
          {noResultsLabel}
        </MenuItem>
      ) : (
        visibleOptions.map((option) => (
          <CheckboxRow
            key={option.value}
            label={option.label}
            count={option.count}
            checked={selected.has(option.value)}
            onToggle={(next) => onToggle(option.value, next)}
          />
        ))
      )}
      {extraOptions && extraOptions.length > 0
        ? [
            <Divider key="extra-divider" />,
            <ListSubheader key="extra-label" sx={{ px: 1, py: 0.75, fontSize: sxRem(MULTI_SELECT.heading.fontSize), fontWeight: MULTI_SELECT.heading.fontWeight }}>
              {extraOptionsHeading}
            </ListSubheader>,
            ...extraOptions.map((extra) => (
              <CheckboxRow key={extra.id} label={extra.label} checked={extra.checked} onToggle={(next) => extra.onCheckedChange(next)} />
            )),
          ]
        : null}
      <MenuClearFooter
        clearText={clearText} clearDisabled={clearDisabled} onClear={onClear}
        close={close} testId={testId}
      />
    </Menu>
  );
}

/** The bottom "Clear" footer that resets the selection and closes the menu. */
function MenuClearFooter({
  clearText,
  clearDisabled,
  onClear,
  close,
  testId,
}: {
  clearText: string;
  clearDisabled: boolean;
  onClear: () => void;
  close: () => void;
  testId?: string;
}): React.JSX.Element {
  return (
    <Box
      sx={{
        // Pin to the bottom of the scroll viewport so it stays visible while the
        // options list scrolls (mirrors the sticky search box on top).
        position: 'sticky',
        bottom: 0,
        zIndex: 1,
        display: 'flex',
        justifyContent: 'flex-end',
        borderTop: 1,
        borderColor: 'divider',
        bgcolor: 'background.paper',
        px: 1,
        py: 0.75,
      }}
    >
      <Button
        variant="text"
        size="small"
        color="inherit"
        data-testid={testId ? `${testId}-clear` : undefined}
        disabled={clearDisabled}
        onClick={() => {
          onClear();
          close();
        }}
        sx={{ minWidth: 0, px: 1, py: 0.25, fontSize: sxRem(MULTI_SELECT.clear.fontSize), fontWeight: MULTI_SELECT.clear.fontWeight, textTransform: 'none', color: 'text.secondary' }}
      >
        {clearText}
      </Button>
    </Box>
  );
}
