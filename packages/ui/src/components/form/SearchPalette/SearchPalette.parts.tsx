import KeyboardReturnIcon from '@mui/icons-material/KeyboardReturn';
import SearchIcon from '@mui/icons-material/Search';
import Avatar from '@mui/material/Avatar/index.js';
import Box from '@mui/material/Box/index.js';
import Chip from '@mui/material/Chip/index.js';
import CircularProgress from '@mui/material/CircularProgress/index.js';
import InputBase from '@mui/material/InputBase/index.js';
import List from '@mui/material/List/index.js';
import ListItemButton from '@mui/material/ListItemButton/index.js';
import Paper from '@mui/material/Paper/index.js';
import Typography from '@mui/material/Typography/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import {
  CHIP_ROW,
  INPUT_ROW,
  LEAD_SIZE,
  MATCH_WEIGHT,
  MESSAGE_ROW,
  PALETTE_CARD,
  QUERY_FONT_SIZE,
  RESULT_ROW,
  SPINNER_SIZE,
  TRAILING_FONT_SIZE,
} from './SearchPalette.metrics';
import { splitMatch, type PaletteState } from './SearchPalette.state';
import type { SearchFilterChip, SearchPaletteProps, SearchResultLead } from './SearchPalette.types';
import { rem, sxRem } from '../../../tokens/relative';
import { raisedPaper } from '../../../utils/raised-paper';

/** Bold the first case-insensitive occurrence of `query` within `text`. */
export function highlight(text: string, query: string): React.ReactNode {
  const parts = splitMatch(text, query);
  if (!parts) return text;
  return (
    <>
      {parts.before}
      <Box component="span" sx={{ fontWeight: MATCH_WEIGHT }}>
        {parts.match}
      </Box>
      {parts.after}
    </>
  );
}

/** The leading visual of a result row (image / avatar / icon). */
export function Lead({ lead }: { lead: SearchResultLead | undefined }): React.JSX.Element | null {
  if (!lead) return null;
  if (lead.kind === 'image') {
    return (
      <Box
        component="img"
        src={lead.src}
        alt={lead.alt ?? ''}
        sx={{ width: sxRem(LEAD_SIZE), height: sxRem(LEAD_SIZE), borderRadius: 1, objectFit: 'cover', flexShrink: 0 }}
      />
    );
  }
  if (lead.kind === 'avatar') {
    return (
      <Avatar src={lead.src} alt={lead.alt ?? ''} sx={{ width: sxRem(LEAD_SIZE), height: sxRem(LEAD_SIZE), fontSize: sxRem(13.6) }}>
        {lead.fallback}
      </Avatar>
    );
  }
  return (
    <Box sx={{ display: 'flex', width: sxRem(LEAD_SIZE), justifyContent: 'center', flexShrink: 0, color: 'text.secondary' }}>
      {lead.node}
    </Box>
  );
}

/** The search input row: leading icon, ghost overlay, the field, and a spinner. */
export function PaletteInput(props: {
  value: string;
  ghost: string;
  isLoading: boolean;
  autoFocus: boolean;
  placeholder: string;
  inputAriaLabel?: string;
  hasQuery: boolean;
  onChange: (v: string) => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
}): React.JSX.Element {
  const theme = useTheme();
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', ...INPUT_ROW }}>
      <SearchIcon fontSize="small" sx={{ color: 'text.secondary', flexShrink: 0 }} />
      <Box sx={{ position: 'relative', flex: 1, minWidth: 0 }}>
        {props.ghost && (
          <Box
            aria-hidden
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              pointerEvents: 'none',
              whiteSpace: 'pre',
              overflow: 'hidden',
              fontSize: sxRem(QUERY_FONT_SIZE),
            }}
          >
            <Box component="span" sx={{ visibility: 'hidden' }}>
              {props.value}
            </Box>
            <Box component="span" sx={{ color: 'text.secondary', opacity: 0.6 }}>
              {props.ghost}
            </Box>
          </Box>
        )}
        <InputBase
          fullWidth
          autoFocus={props.autoFocus}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          onKeyDown={props.onKeyDown}
          placeholder={props.placeholder}
          inputProps={{
            role: 'combobox',
            'aria-expanded': props.hasQuery,
            'aria-label': props.inputAriaLabel,
            'aria-autocomplete': 'list',
          }}
          sx={{ fontSize: sxRem(QUERY_FONT_SIZE) }}
        />
      </Box>
      {props.isLoading && <CircularProgress size={rem(theme, SPINNER_SIZE)} sx={{ flexShrink: 0 }} />}
    </Box>
  );
}

/** The toggleable filter-chip row. */
export function FilterChips(props: {
  filters: SearchFilterChip[];
  activeFilterIds: string[];
  onToggleFilter?: (id: string) => void;
}): React.JSX.Element {
  return (
    <Box
      data-testid="search-palette-filters"
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        ...CHIP_ROW,
        borderBottom: (theme) => `1px solid ${theme.palette.divider}`,
      }}
    >
      {props.filters.map((chip) => {
        const active = props.activeFilterIds.includes(chip.id);
        return (
          <Chip
            key={chip.id}
            label={chip.label}
            icon={chip.icon as React.ReactElement | undefined}
            onClick={() => props.onToggleFilter?.(chip.id)}
            variant={active ? 'filled' : 'outlined'}
            color={active ? 'primary' : 'default'}
            size="small"
            aria-pressed={active}
            data-testid={`search-palette-filter-${chip.id}`}
            sx={{ borderRadius: PALETTE_CARD.radiusUnits }}
          />
        );
      })}
    </Box>
  );
}

/** One rich result row. */
export function ResultRow(props: {
  index: number;
  active: boolean;
  query: string;
  lead: SearchResultLead | undefined;
  primary: string;
  secondary: string | undefined;
  trailing: React.ReactNode | undefined;
  onSelect: () => void;
  onHover: () => void;
}): React.JSX.Element {
  return (
    <ListItemButton
      role="option"
      aria-selected={props.active}
      selected={props.active}
      onMouseEnter={props.onHover}
      onMouseDown={(e) => e.preventDefault()}
      onClick={props.onSelect}
      data-testid={`search-palette-result-${props.index}`}
      sx={RESULT_ROW}
    >
      <Lead lead={props.lead} />
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="body2" noWrap sx={{ color: 'text.primary' }}>
          {highlight(props.primary, props.query)}
        </Typography>
        {props.secondary && (
          <Typography variant="caption" noWrap sx={{ display: 'block', color: 'text.secondary' }}>
            {props.secondary}
          </Typography>
        )}
      </Box>
      {props.trailing != null && (
        <Box sx={{ flexShrink: 0, color: 'text.secondary', fontSize: sxRem(TRAILING_FONT_SIZE) }}>{props.trailing}</Box>
      )}
    </ListItemButton>
  );
}

/** The "see all results — Press ENTER" footer row. */
export function SubmitAllFooter(props: {
  label: string;
  keyLabel: string;
  selected: boolean;
  onSelect: () => void;
  onHover: () => void;
}): React.JSX.Element {
  return (
    <ListItemButton
      selected={props.selected}
      onMouseEnter={props.onHover}
      onMouseDown={(e) => e.preventDefault()}
      onClick={props.onSelect}
      data-testid="search-palette-submit-all"
      sx={{ ...RESULT_ROW, borderTop: (theme) => `1px solid ${theme.palette.divider}` }}
    >
      <SearchIcon fontSize="small" sx={{ color: 'text.secondary', flexShrink: 0 }} />
      <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>
        {props.label}
      </Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: 'text.secondary' }}>
        <Typography variant="caption">{props.keyLabel}</Typography>
        <KeyboardReturnIcon sx={{ fontSize: sxRem(14) }} />
      </Box>
    </ListItemButton>
  );
}

/** What the body renderer reads: the palette's props and its resolved state. */
interface BodyProps<T> {
  props: SearchPaletteProps<T>;
  state: PaletteState<T>;
}

/** The results list (or the empty-query slot / no-results message) + footer. */
export function PaletteBody<T>({ props, state }: BodyProps<T>): React.JSX.Element | null {
  if (!state.hasQuery) {
    return props.emptyQueryContent ? (
      <Box data-testid="search-palette-empty-query">{props.emptyQueryContent}</Box>
    ) : null;
  }
  const empty = state.visible.length === 0;
  return (
    <>
      {!empty && (
        <List dense disablePadding role="listbox" data-testid="search-palette-results">
          {state.visible.map((item, index) => (
            <ResultRow
              key={props.getKey(item)}
              index={index}
              active={index === state.activeIndex}
              query={state.trimmed}
              lead={props.getLead?.(item)}
              primary={props.getPrimary(item)}
              secondary={props.getSecondary?.(item)}
              trailing={props.getTrailing?.(item)}
              onSelect={() => props.onSelect(item)}
              onHover={() => state.setActiveIndex(index)}
            />
          ))}
        </List>
      )}
      {empty && !props.isLoading && (
        <Box sx={MESSAGE_ROW} data-testid="search-palette-no-results">
          <Typography variant="body2" color="text.secondary">
            {props.noResultsLabel}
          </Typography>
        </Box>
      )}
      {state.showFooter && (
        <SubmitAllFooter
          label={props.submitAllLabel(state.trimmed)}
          keyLabel={props.submitKeyLabel}
          selected={state.activeIndex === state.footerIndex}
          onSelect={() => props.onSubmitAll?.(state.trimmed)}
          onHover={() => state.setActiveIndex(state.footerIndex)}
        />
      )}
    </>
  );
}

/**
 * The palette card: a flex column capped at the height its container allows, so
 * the input and the filter chips stay pinned while only the results scroll and a
 * long result set can never push the palette past the bottom of the viewport.
 */
export const PALETTE_CARD_SX = [
  ...raisedPaper(PALETTE_CARD.elevation),
  {
    width: '100%',
    maxWidth: sxRem(PALETTE_CARD.maxWidth),
    maxHeight: '100%',
    borderRadius: PALETTE_CARD.radiusUnits,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
  },
] as const;

/** The scrolling region of the card — the results, and nothing above them. */
export function PaletteScrollArea({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <Box sx={{ minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain' }}>{children}</Box>
  );
}

export { Paper };

/** Context for the keydown handler builder. */
interface KeyCtx {
  state: Pick<PaletteState<unknown>, 'ghost' | 'move' | 'commit'>;
  /** Completes the query to the top result; called only while there is a ghost. */
  acceptGhost: () => void;
  onClose?: () => void;
}

/** Build the input's keydown handler (nav / select / ghost-accept / close). */
export function createKeyDownHandler({ state, acceptGhost, onClose }: KeyCtx): (e: React.KeyboardEvent) => void {
  // A lookup keeps the handler itself flat (low complexity). Tab/→ is special —
  // it must only swallow the event when there is a ghost to accept, otherwise
  // Tab keeps its native focus behavior.
  const actions: Record<string, (() => void) | undefined> = {
    ArrowDown: () => state.move(1),
    ArrowUp: () => state.move(-1),
    Enter: state.commit,
    Escape: () => onClose?.(),
  };
  return (e) => {
    if ((e.key === 'Tab' || e.key === 'ArrowRight') && state.ghost) {
      e.preventDefault();
      acceptGhost();
      return;
    }
    const action = actions[e.key];
    if (!action) return;
    e.preventDefault();
    action();
  };
}
