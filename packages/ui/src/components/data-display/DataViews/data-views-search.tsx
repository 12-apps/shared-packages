"use client";

/**
 * THE INLINE BAR'S SEARCH — the one control on the toolbar that cannot be
 * guessed from an icon's position, which is why it is the LAST thing the
 * degradation ladder takes away. See `data-views-overflow.ts`.
 */
import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import IconButton from "@mui/material/IconButton/index.js";
import InputAdornment from "@mui/material/InputAdornment/index.js";
import TextField from "@mui/material/TextField/index.js";
import type { Theme } from "@mui/material/styles/index.js";
import { useRef, type KeyboardEvent, type RefObject } from "react";

import { Box } from "../../../mui/Box";
import { asPage } from '../../../platform/as-page';
import { fieldRadiusPx } from "../../../tokens/field-radius";
import { useDataViewsCopy } from "./data-views-copy-context";
import { useKeywordDraft } from "./data-views-search-draft";
import { useFocusReport } from "./data-views-search-open";
import { fieldHeight, fieldTextFieldStyles } from "../../../tokens/field-height";
import { fieldEdge } from "../../../tokens/field-edge";
import { rem, sxRem } from "../../../tokens/relative";

/**
 * How wide the keyword box is allowed to be.
 *
 * The 200px floor is right while the box shares the row: a search you cannot
 * read six characters in is not a search. It is WRONG once the box has been
 * expanded out of its collapsed state on a narrow screen, where the cluster was
 * sized for a magnifier — the floor cannot be met there, so the row scrolled
 * sideways instead (154px of overhang at 320px). In that mode the box shrinks,
 * and if what is left would still be unreadable the bar hands it the whole
 * cluster instead (`searchTakeover`).
 */
function boxWidth(theme: Theme, fill: boolean): { flex: number; minWidth: number | string; maxWidth: string } {
  return { flex: 1, minWidth: fill ? 0 : rem(theme, 200), maxWidth: fill ? "none" : rem(theme, 384) };
}

/**
 * The bar's keyword box.
 *
 * DEBOUNCED rather than committed on Enter/blur. In server mode every commit is
 * a round trip, and a box that only fires on blur makes the operator press a
 * key they were not told about to see any result at all — they type, nothing
 * happens, and the list looks broken. 350ms is long enough that a word costs
 * one query, short enough to feel like live search.
 *
 * `Escape` clears; the X clears without leaving the box. Both exist because
 * clearing by selecting-and-deleting is three gestures for the most common
 * thing anyone does to a search box.
 *
 * `collapsed` draws it as the magnifier instead (step 4 of the ladder) WITHOUT
 * unmounting it: the draft and its debounce live here, so a term typed just
 * before the bar collapsed is still committed and is still in the box when it
 * opens again (FUT-9118).
 */
export function InlineKeyword({
  collapsed = false,
  onOpen,
  value,
  onChange,
  testId,
  autoFocus,
  onEscape,
  fill = false,
  onFocusChange,
}: {
  /** Draw the magnifier, keeping the draft: see above. */
  collapsed?: boolean;
  /** The magnifier was pressed: the bar opens the box. */
  onOpen?: () => void;
  value: string;
  onChange: (value: string) => void;
  testId?: string;
  autoFocus?: boolean;
  /** Called on Escape with the box already empty — the collapsed bar closes it. */
  onEscape?: () => void;
  /** Take whatever width there is, with no minimum — see {@link boxWidth}. */
  fill?: boolean;
  /** The box gained or lost the focus: the bar keeps a focused box open (`SearchOpenState`). */
  onFocusChange?: (focused: boolean) => void;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  const { draft, setDraft, commitNow } = useKeywordDraft(value, onChange);
  const field = useRef<HTMLInputElement>(null);
  const clear = useRef<HTMLButtonElement>(null);
  // The field and its ✕ are one box: the focus moving between them keeps it open.
  const focus = useFocusReport(onFocusChange, !collapsed, [field, clear]);
  if (collapsed) return <CollapsedSearch active={value !== ""} onOpen={() => onOpen?.()} testId={testId} />;

  return (
    <TextField
      size="small"
      value={draft}
      autoFocus={autoFocus}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      inputRef={field}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => keywordKey(event, { draft, setDraft, commitNow, onEscape, field: field.current })}
      placeholder={copy.search.placeholder}
      inputProps={{ "aria-label": copy.search.allColumnsLabel, "data-testid": testId }}
      InputProps={{
        startAdornment: (
          <InputAdornment position="start">
            <SearchIcon sx={{ fontSize: sxRem(16), color: "text.secondary" }} />
          </InputAdornment>
        ),
        endAdornment: draft ? (
          <InputAdornment position="end">
            <ClearKeyword
              testId={testId}
              buttonRef={clear}
              onBlur={focus.onBlur}
              onClear={() => {
                setDraft("");
                // Reached by Tab, the ✕ hands the focus back: the box is still where the user is typing.
                field.current?.focus();
              }}
            />
          </InputAdornment>
        ) : undefined,
      }}
      // Takes the free space and gives it up first — step 3 of the ladder,
      // which needs no flag because flex does it (see `computeSplit`). The
      // corner is the theme's field radius, so the box matches the pills beside it.
      sx={(theme) => ({ ...boxWidth(theme, fill), ...fieldTextFieldStyles(theme) })}
    />
  );
}

/**
 * A key in {@link InlineKeyword}: `Escape` clears, and with the box already
 * empty hands it to `onEscape`; the field's own Enter commits.
 */
function keywordKey(
  event: KeyboardEvent<HTMLDivElement>,
  box: {
    draft: string;
    setDraft: (draft: string) => void;
    commitNow: (keyword: string) => void;
    onEscape?: () => void;
    field: HTMLInputElement | null;
  },
): void {
  const { draft, setDraft, commitNow, onEscape, field } = box;
  if (event.key === "Escape") {
    event.preventDefault();
    if (draft === "") onEscape?.();
    setDraft("");
    return;
  }
  // Enter still commits IMMEDIATELY, ahead of the debounce — someone who
  // presses it has decided, and waiting out the timer reads as a stall.
  // Only the field's own Enter: on the ✕, reached by Tab, Enter is the
  // button's press, and cancelling it here left the keyword in place.
  if (event.key !== "Enter" || event.target !== field) return;
  event.preventDefault();
  // The BOX, not `draft` — see {@link useKeywordDraft}.
  commitNow(event.target instanceof HTMLInputElement ? event.target.value : draft);
}

/** The in-field ✕ of {@link InlineKeyword}: clears the keyword without leaving the box. */
function ClearKeyword({
  testId,
  buttonRef,
  onBlur,
  onClear,
}: {
  testId?: string;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onBlur: (event?: unknown) => void;
  onClear: () => void;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <IconButton
      size="small"
      aria-label={copy.search.clear}
      data-testid={testId ? `${testId}-clear` : undefined}
      ref={buttonRef}
      // A press keeps the focus in the field: moved onto the ✕, a box held
      // open only by the focus was the magnifier before the click landed.
      onMouseDown={(event) => event.preventDefault()}
      onBlur={onBlur}
      onClick={onClear}
      sx={{ p: 0.25 }}
    >
      <CloseIcon sx={{ fontSize: sxRem(14) }} />
    </IconButton>
  );
}

/**
 * Step 4 of the ladder: the search as a magnifier.
 *
 * Carries a dot when a search is APPLIED. Collapsing a control that is
 * currently filtering the list, with nothing saying so, is how an operator ends
 * up staring at 3 rows of 214 and reading it as missing data.
 */
export const CollapsedSearch = asPage(function CollapsedSearch({
  active,
  onOpen,
  testId,
}: {
  active: boolean;
  onOpen: () => void;
  testId?: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <IconButton
      size="small"
      onClick={onOpen}
      aria-label={copy.search.open}
      aria-expanded={false}
      data-testid={testId ? `${testId}-collapsed` : undefined}
      sx={{
        position: "relative",
        width: fieldHeight,
        height: fieldHeight,
        border: 1,
        borderRadius: fieldRadiusPx,
        borderColor: (theme) => (active ? theme.palette.primary.main : fieldEdge(theme)),
        color: active ? "primary.main" : "text.secondary",
        bgcolor: active ? "action.selected" : "background.paper",
      }}
    >
      <SearchIcon sx={{ fontSize: sxRem(18) }} />
      {active && (
        <Box
          component="span"
          sx={{
            position: "absolute",
            top: sxRem(2),
            right: sxRem(2),
            width: sxRem(6),
            height: sxRem(6),
            borderRadius: "50%",
            bgcolor: "primary.main",
          }}
        />
      )}
    </IconButton>
  );
}, ({ active }) => ({ off: active }));

