import React from 'react';

import {
  createKeyDownHandler,
  FilterChips,
  PALETTE_CARD_SX,
  PaletteBody,
  PaletteInput,
  PaletteScrollArea,
  Paper,
} from './SearchPalette.parts';
import { PALETTE_CARD } from './SearchPalette.metrics';
import { PALETTE_TEST_ID, resolveOpts, usePaletteState } from './SearchPalette.state';
import type { SearchPaletteProps } from './SearchPalette.types';

/**
 * A Gmail-style search palette (FUT-168): a single card with a search input,
 * a toggleable filter-chip row, a compact list of rich result rows (leading
 * image/avatar/icon + primary/secondary + trailing), and a "see all results"
 * footer. Fully app-agnostic — every label, filter, and row field is supplied
 * by the host through accessors, so it drops into any surface.
 *
 * Keyboard: ↑/↓ move the active row across the results and the footer, Enter
 * selects it (row → `onSelect`, footer → `onSubmitAll`), Esc calls `onClose`,
 * and Tab/→ accepts the inline ghost completion of the top result.
 *
 * Presentational pieces + the keydown builder live in `SearchPalette.parts`; the
 * rules the native build shares live in `SearchPalette.state`.
 */

export function SearchPalette<T>(props: SearchPaletteProps<T>): React.JSX.Element {
  const opts = resolveOpts(props);
  const state = usePaletteState(props);
  const top = state.visible[0];

  const onKeyDown = createKeyDownHandler({
    state,
    acceptGhost: () => {
      if (top) props.onChange(props.getPrimary(top));
    },
    onClose: props.onClose,
  });

  return (
    <Paper
      elevation={PALETTE_CARD.elevation}
      className={props.className}
      data-testid={props.dataTestId ?? PALETTE_TEST_ID}
      sx={PALETTE_CARD_SX}
    >
      <PaletteInput
        value={props.value}
        ghost={state.ghost}
        isLoading={opts.isLoading}
        autoFocus={opts.autoFocus}
        placeholder={props.placeholder}
        inputAriaLabel={props.inputAriaLabel}
        hasQuery={state.hasQuery}
        onChange={props.onChange}
        onKeyDown={onKeyDown}
      />
      {opts.filters.length > 0 && (
        <FilterChips
          filters={opts.filters}
          activeFilterIds={opts.activeFilterIds}
          onToggleFilter={props.onToggleFilter}
        />
      )}
      <PaletteScrollArea>
        <PaletteBody<T> props={props} state={state} />
      </PaletteScrollArea>
    </Paper>
  );
}

SearchPalette.displayName = 'SearchPalette';

export default SearchPalette;
