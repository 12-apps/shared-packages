'use client';

import CloseIcon from '@mui/icons-material/Close';
import ChevronDownIcon from '@mui/icons-material/KeyboardArrowDown';
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import Typography from '@mui/material/Typography/index.js';
import React, { useId } from 'react';

import type { PillNames } from './MultiSelectDropdown.base';
import { MULTI_SELECT } from './MultiSelectDropdown.metrics';
import { fieldRadiusPx } from '../../../tokens/field-radius';
import { fieldHeight } from '../../../tokens/field-height';
import { fieldEdge } from '../../../tokens/field-edge';
import { sxRem } from '../../../tokens/relative';
import { asPage } from '../../../platform/as-page';
import { OnPage } from '../../../platform/on-page';

export interface TriggerProps {
  label: string;
  triggerLabel: string;
  open: boolean;
  onOpen: (event: React.MouseEvent<HTMLElement>) => void;
  testId?: string;
}

/** Compact `Label:` text button for a horizontal toolbar (the default layout). */
export function InlineTrigger({ label, triggerLabel, open, onOpen, testId }: TriggerProps): React.JSX.Element {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: sxRem(MULTI_SELECT.inline.fontSize) }}>
      <Typography component="span" sx={{ color: 'text.secondary', fontSize: sxRem(MULTI_SELECT.inline.fontSize) }}>
        {label}:
      </Typography>
      <Button
        variant="text"
        size="small"
        color="inherit"
        data-testid={testId}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={onOpen}
        sx={{ minWidth: 0, height: fieldHeight, px: 1, gap: 0.5, borderRadius: fieldRadiusPx, color: 'text.primary', textTransform: 'none', fontWeight: MULTI_SELECT.inline.fontWeight }}
      >
        {triggerLabel}
        <ChevronDownIcon sx={{ fontSize: sxRem(MULTI_SELECT.inline.chevron) }} />
      </Button>
    </Box>
  );
}

/** Full-width, outlined select-style control with the label above (stacked layout). */
export function StackedTrigger({ label, triggerLabel, open, onOpen, testId }: TriggerProps): React.JSX.Element {
  // Name the button by label + value (aria-labelledby): a <button> isn't labelable.
  const baseId = useId();
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography id={`${baseId}-label`} component="label" sx={{ fontSize: sxRem(MULTI_SELECT.stacked.labelFontSize), fontWeight: MULTI_SELECT.stacked.labelFontWeight, color: 'text.secondary' }}>
        {label}
      </Typography>
      <OnPage>
        <Button
          variant="outlined"
          color="inherit"
          fullWidth
          data-testid={testId}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-labelledby={`${baseId}-label ${baseId}-value`}
          onClick={onOpen}
          endIcon={<ChevronDownIcon sx={{ fontSize: sxRem(MULTI_SELECT.stacked.chevron), color: 'text.secondary' }} />}
          sx={{
            justifyContent: 'space-between',
            height: fieldHeight,
            borderRadius: fieldRadiusPx,
            px: 1.5,
            color: 'text.primary',
            textTransform: 'none',
            fontWeight: MULTI_SELECT.stacked.fontWeight,
            fontSize: sxRem(MULTI_SELECT.stacked.fontSize),
            borderColor: fieldEdge,
            bgcolor: 'background.paper',
            '&:hover': { borderColor: 'text.primary', bgcolor: 'background.paper' },
          }}
        >
          <Box
            component="span" id={`${baseId}-value`}
            sx={{ flex: 1, minWidth: 0, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
          >
            {triggerLabel}
          </Box>
        </Button>
      </OnPage>
    </Box>
  );
}

/** Rounded outlined chip (`Label ▾`, `Label (N) ▾` when selected) for a filter row. */
/** The pill's own props, above the component so the signature stays short. */
export type PillTriggerProps = TriggerProps & {
  selectedCount: number;
  /** The selection by name, in place of its count (see `pillNames`). */
  names?: PillNames;
  onClear?: () => void;
  /**
   * The clear affordance's accessible name — the pill's own label is already
   * on screen, so this is the only thing a screen reader gets for the little
   * cross. REQUIRED: this package ships no default copy.
   */
  clearLabel: string;
};

/** What the pill reads: its label, then the selection by name or by count. */
function PillText({ label, selectedCount, names }: Pick<PillTriggerProps, 'label' | 'selectedCount' | 'names'>): React.JSX.Element {
  // Names are long, and a panel can be narrower than they are: one line, cut at its end.
  if (names)
    return (
      <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {names.text}
      </Box>
    );
  return (
    <>
      {label}
      {selectedCount > 0 ? ` (${selectedCount})` : ''}
    </>
  );
}

export const PillTrigger = asPage(function PillTrigger({
  label,
  open,
  onOpen,
  testId,
  selectedCount,
  names,
  onClear,
  clearLabel,
}: PillTriggerProps): React.JSX.Element {
  const active = selectedCount > 0;
  return (
    <Button
      variant="outlined"
      color="inherit"
      size="small"
      data-testid={testId}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label={names?.fullName}
      onClick={onOpen}
      // Clearing lives ON the pill: the filter and the way to remove it are one
      // control, so removing one does not mean finding it again in a second
      // list somewhere else on the page.
      startIcon={
        active && onClear ? (
          <Box
            component="span"
            role="button"
            tabIndex={0}
            aria-label={clearLabel}
            data-testid={testId ? `${testId}-clear` : undefined}
            onClick={(event: React.MouseEvent) => {
              // The pill's own click opens the menu; clearing must not.
              event.stopPropagation();
              onClear();
            }}
            onKeyDown={(event: React.KeyboardEvent) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              event.stopPropagation();
              onClear();
            }}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '50%',
              cursor: 'pointer',
              color: 'primary.main',
              '&:hover': { bgcolor: 'primary.main', color: 'primary.contrastText' },
            }}
          >
            <CloseIcon sx={{ fontSize: sxRem(MULTI_SELECT.pill.clear) }} />
          </Box>
        ) : undefined
      }
      endIcon={<ChevronDownIcon sx={{ fontSize: sxRem(MULTI_SELECT.pill.chevron) }} />}
      sx={{
        borderRadius: fieldRadiusPx,
        height: fieldHeight,
        maxWidth: names ? '100%' : undefined,
        px: 1.5,
        color: 'text.primary',
        fontWeight: MULTI_SELECT.pill.fontWeight,
        fontSize: sxRem(MULTI_SELECT.pill.fontSize),
        textTransform: 'none',
        borderColor: (theme) => (active ? theme.palette.primary.main : fieldEdge(theme)),
        bgcolor: active ? 'action.selected' : 'background.paper',
        '&:hover': { borderColor: active ? 'primary.main' : 'text.primary', bgcolor: active ? 'action.selected' : 'action.hover' },
      }}
    >
      <PillText label={label} selectedCount={selectedCount} names={names} />
    </Button>
  );
}, ({ selectedCount }) => ({ off: selectedCount > 0 }));
