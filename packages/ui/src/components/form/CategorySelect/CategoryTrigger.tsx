'use client';

import type { CategorySelectCopy } from "../../../copy";
import Box from '@mui/material/Box/index.js';
import { useTheme, type SxProps, type Theme } from '@mui/material/styles/index.js';

import { CaretGlyph } from './CategoryIcons';
import {
  triggerChevronSx,
  triggerClearSx,
  triggerCountSx,
  triggerSx,
} from './CategorySelect.styles';
import { sxRem } from '../../../tokens/relative';
import { OnPageTheme } from '../../../provider/PageTheme';

interface CategoryTriggerProps {
  /** The words this renders. REQUIRED — this package ships no default copy. */
  copy: CategorySelectCopy;
  /** Text shown when nothing is selected. */
  placeholder: string;
  /** Resolved label when there IS a selection (single mode shows "Pai › Filha"). */
  selectionLabel?: string;
  /** Selection size — rendered as the count pill in multi-select. */
  count?: number;
  open: boolean;
  disabled?: boolean;
  fullWidth: boolean;
  onOpen: () => void;
  /** Absent when there is nothing to clear. */
  onClear?: () => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  dataTestId: string;
}

/**
 * The closed control.
 *
 * The clear (×) is a real button nested in the trigger button, so "remove the
 * filter" is one click from the closed state — without it, clearing means open,
 * find Clear, apply. Its click is stopped from reaching the trigger, which would
 * otherwise open the panel on the way out.
 */
/** The label's box: cut with an ellipsis, capped unless the trigger is full width. */
function triggerLabelSx(fullWidth: boolean): SxProps<Theme> {
  return {
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    maxWidth: fullWidth ? 'none' : sxRem(190),
    flex: fullWidth ? 1 : '0 1 auto',
    textAlign: 'left',
  };
}

export function CategoryTrigger({
  placeholder,
  selectionLabel,
  count,
  open,
  disabled,
  fullWidth,
  onOpen,
  onClear,
  triggerRef,
  dataTestId,
  copy,
}: CategoryTriggerProps): React.JSX.Element {
  const theme = useTheme();
  const hasSelection = Boolean(selectionLabel) || (count ?? 0) > 0;
  const label = selectionLabel ?? placeholder;
  return (
    <OnPageTheme paper={!hasSelection}>
      <Box
        component="button"
        type="button"
        ref={triggerRef}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid={`${dataTestId}-trigger`}
        onClick={onOpen}
        sx={(theme) => ({
          ...triggerSx(theme, hasSelection, open),
          width: fullWidth ? '100%' : 'auto',
        })}
      >
        {/* The label is cut with an ellipsis, so its title holds it whole (a long
            "Pai › Filha › Neta" path, FUT-8311). A full-width trigger takes its
            width instead of stopping at the compact cap. */}
        <Box
          component="span"
          title={label}
          sx={triggerLabelSx(fullWidth)}
        >
          {label}
        </Box>
        {count !== undefined && count > 0 && (
          <Box component="span" sx={triggerCountSx} data-testid={`${dataTestId}-count`}>
            {count}
          </Box>
        )}
        {hasSelection && onClear && (
          <Box
            component="span"
            role="button"
            tabIndex={0}
            aria-label={copy.clearSelection}
            data-testid={`${dataTestId}-clear-trigger`}
            sx={triggerClearSx}
            onClick={(event: React.MouseEvent) => {
              event.stopPropagation();
              onClear();
            }}
            onKeyDown={(event: React.KeyboardEvent) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              event.stopPropagation();
              onClear();
            }}
          >
            ×
          </Box>
        )}
        <CaretGlyph style={triggerChevronSx(theme, open) as React.CSSProperties} />
      </Box>
    </OnPageTheme>
  );
}
