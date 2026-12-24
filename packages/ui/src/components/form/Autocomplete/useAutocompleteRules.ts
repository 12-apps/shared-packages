import type React from 'react';
import { useEffect, useId, useRef } from 'react';

import type { AutocompleteBaseProps } from './Autocomplete.base';
import {
  defaultGetKey,
  defaultGetLabel,
  defaultGetSuggestionType,
  defaultGetUrl,
  filterSuggestions,
  firstGhostSuggestion,
  type MatchMode,
} from './Autocomplete.helpers';
import { handleAutocompleteKey, type AutocompleteKeyEvent, type KeyContext } from './Autocomplete.keys';
import { setDeliberateClose, useAutocompleteState, type AutocompleteState, type Focusable, type Setter, type Timer } from './Autocomplete.state';

/**
 * THE AUTOCOMPLETE'S RULES, WITH NO RENDERER IN THEM.
 *
 * When the list opens, closes and stays closed, what a pick does, what the
 * ghost text says: `useAutocomplete.ts` puts a browser's events on them and
 * `Autocomplete.native.tsx` a device's, so the two never answer differently.
 */

// ---- effects (one tiny hook each; explicit params keep deps complete) --------

function useValueSync(value: string, setInputValue: Setter<string>, holds: () => boolean): void {
  const isHeld = useRef(holds);
  isHeld.current = holds;
  useEffect(() => {
    if (!isHeld.current()) setInputValue(value);
  }, [value, setInputValue]);
}

function useTimerCleanup(timerRef: React.RefObject<Timer | undefined>): void {
  useEffect(() => () => clearTimeout(timerRef.current), [timerRef]);
}

function useGhostFlagReset(justCompletedGhost: boolean, setJustCompletedGhost: Setter<boolean>): void {
  useEffect(() => {
    if (!justCompletedGhost) return;
    const timer = setTimeout(() => setJustCompletedGhost(false), 50);
    return () => clearTimeout(timer);
  }, [justCompletedGhost, setJustCompletedGhost]);
}

/**
 * A field that goes off closes its list as the person would: the flag keeps
 * every effect that opens one from doing it, then and when the field comes
 * back, until the next key or focus takes the flag away.
 */
function useLoadingOpen(
  isLoading: boolean,
  inputValue: string,
  disabled: boolean,
  userClosedDropdownRef: React.RefObject<boolean>,
  setUserClosedDropdown: Setter<boolean>,
  setOpen: Setter<boolean>,
  setActiveIndex: Setter<number>,
): void {
  useEffect(() => {
    if (isLoading && inputValue.trim().length > 0 && !disabled && !userClosedDropdownRef.current) setOpen(true);
    if (disabled) {
      setOpen(false);
      setActiveIndex(-1);
      setDeliberateClose({ userClosedDropdownRef, setUserClosedDropdown }, true);
    }
  }, [isLoading, inputValue, disabled, userClosedDropdownRef, setUserClosedDropdown, setOpen, setActiveIndex]);
}

/** Inputs to the auto-open check, all primitive/stable so effect deps stay complete. */
interface AutoOpenArgs {
  inputValue: string;
  isInputFocused: boolean;
  composition: boolean;
  justCompletedGhost: boolean;
  userClosedDropdownRef: React.RefObject<boolean>;
  activeIndex: number;
  setOpen: Setter<boolean>;
  setActiveIndex: Setter<number>;
}

/** Auto-open the dropdown once local filtering has a fresh result set. */
function maybeAutoOpen(a: AutoOpenArgs, hasResults: boolean): void {
  const canAutoOpen =
    a.inputValue.trim() &&
    a.isInputFocused &&
    !a.composition &&
    !a.justCompletedGhost &&
    !a.userClosedDropdownRef.current;
  if (!canAutoOpen) return;
  a.setOpen(true);
  if (hasResults && a.activeIndex === -1) a.setActiveIndex(0);
}

function useLocalFilter<T, F extends Focusable>(p: AutocompleteBaseProps<T>, s: AutocompleteState<T, F>): void {
  const propSuggestions = p.suggestions;
  const getLabel = p.getLabel ?? defaultGetLabel;
  const matchMode: MatchMode = p.matchMode ?? 'contains';
  const async = Boolean(p.async);
  const {
    inputValue, isInputFocused, composition, justCompletedGhost, userClosedDropdown, activeIndex,
    setFilteredSuggestions, setOpen, setActiveIndex, userClosedDropdownRef,
  } = s;
  useEffect(() => {
    const suggestions = propSuggestions ?? [];
    if (async || !inputValue) {
      setFilteredSuggestions(suggestions);
      return;
    }
    const filtered = filterSuggestions(suggestions, inputValue, matchMode, getLabel);
    setFilteredSuggestions(filtered);
    maybeAutoOpen(
      { inputValue, isInputFocused, composition, justCompletedGhost, userClosedDropdownRef, activeIndex, setOpen, setActiveIndex },
      filtered.length > 0,
    );
    // `userClosedDropdown` (state) stays a dependency so this effect still
    // reruns on every change of it, same as before — only the VALUE read
    // inside `maybeAutoOpen` moved to the ref (see `userClosedDropdownRef`'s
    // doc comment).
  }, [
    propSuggestions, inputValue, async, getLabel, matchMode, isInputFocused, composition,
    justCompletedGhost, userClosedDropdown, activeIndex, setFilteredSuggestions, setOpen, setActiveIndex,
    userClosedDropdownRef,
  ]);
}

function useGhostText<T, F extends Focusable>(p: AutocompleteBaseProps<T>, s: AutocompleteState<T, F>): void {
  const getLabel = p.getLabel ?? defaultGetLabel;
  const getType = p.getSuggestionType ?? defaultGetSuggestionType;
  const showGhost = p.showGhostText ?? true;
  const { inputValue, filteredSuggestions, isInputFocused, composition, setGhost } = s;
  useEffect(() => {
    if (!inputValue || !isInputFocused || composition || !showGhost) {
      setGhost('');
      return;
    }
    const first = firstGhostSuggestion(filteredSuggestions, inputValue, getLabel, getType);
    setGhost(first ? getLabel(first).slice(inputValue.length) : '');
  }, [inputValue, filteredSuggestions, isInputFocused, composition, showGhost, getLabel, getType, setGhost]);
}

// ---- selection (split by mode to keep each function under the complexity bar) -

function commitMultiSelect<T, F extends Focusable>(item: T, p: AutocompleteBaseProps<T>, s: AutocompleteState<T, F>, onChange: (v: string) => void): void {
  const getKey = p.getKey ?? defaultGetKey;
  const current = p.selectedItems ?? [];
  if (!current.some((sel) => getKey(sel) === getKey(item))) p.onSelectedItemsChange?.([...current, item]);
  s.setInputValue('');
  onChange('');
  setDeliberateClose(s, false);
}

/**
 * A single-select pick's own correction must land in the same tick as
 * `setInputValue(label)`, not up to `debounceMs` later — so it calls
 * `p.onChange` DIRECTLY rather than going through `debouncedOnChange`
 * (FUT-2860). `commitMultiSelect` is unaffected: it keeps calling the
 * debounced `onChange('')`, per the ticket's own decision.
 */
function commitSingleSelect<T, F extends Focusable>(item: T, p: AutocompleteBaseProps<T>, s: AutocompleteState<T, F>): void {
  const label = (p.getLabel ?? defaultGetLabel)(item);
  s.setInputValue(label);
  p.onChange(label);
}

/** Apply a pick: open a link suggestion, or commit a search one to the input. */
function commitPick<T, F extends Focusable>(
  item: T,
  linkUrl: string | null,
  p: AutocompleteBaseProps<T>,
  s: AutocompleteState<T, F>,
  onChange: (v: string) => void,
  openByDefault: (url: string) => void,
): void {
  if (linkUrl !== null) (p.openLink ?? openByDefault)(linkUrl, item);
  else if (p.multiple) commitMultiSelect(item, p, s, onChange);
  else commitSingleSelect(item, p, s);
}

function runSelectItem<T, F extends Focusable>(
  item: T,
  p: AutocompleteBaseProps<T>,
  s: AutocompleteState<T, F>,
  onChange: (v: string) => void,
  openByDefault: (url: string) => void,
): void {
  const url = (p.getUrl ?? defaultGetUrl)(item);
  const isLink = (p.getSuggestionType ?? defaultGetSuggestionType)(item) === 'link' && Boolean(url);
  // A single-select pick (search or link) ends the current search: the list
  // stays closed until the user types again. `multiple` mode is unchanged —
  // commitMultiSelect already clears inputValue and resets the flag itself,
  // so the empty-input branch of the filter effect keeps the list closed.
  const isSingleSelectPick = isLink || !p.multiple;
  // Cancel a still-pending keystroke debounce BEFORE dispatching the pick, so
  // no branch below — including `openLink`, which never touches `onChange`
  // at all — can leave it armed to fire the STALE pre-pick text later
  // (FUT-2779 #1). `commitMultiSelect` already clears it as a side effect of
  // calling the same `debouncedOnChange`; `commitSingleSelect` bypasses that
  // path entirely now (FUT-2860), so this cancel is what covers IT and a
  // `link` pick (which skips `onChange` entirely) alike.
  if (s.debounceRef.current) clearTimeout(s.debounceRef.current);
  s.debounceRef.current = undefined;
  commitPick(item, isLink ? (url as string) : null, p, s, onChange, openByDefault);
  s.setOpen(false);
  s.setActiveIndex(-1);
  p.onSelect?.(item);
  s.inputRef.current?.focus();
  // Set LAST so a re-fired `onFocus` cannot clear the flag. The close itself
  // relies on the input never blurring during a pick (the option's
  // `onMouseDown` preventDefault, and Enter keeps focus): `onFocus` reopens a
  // non-empty input directly, without reading this flag. The REF half is set
  // in the same synchronous tick as the pick, so an effect scheduled by an
  // earlier keystroke — and still pending when this runs — reads the
  // up-to-date value instead of the one it closed over (FUT-2780).
  if (isSingleSelectPick) setDeliberateClose(s, true);
}

function runRemoveItem<T, F extends Focusable>(item: T, p: AutocompleteBaseProps<T>, s: AutocompleteState<T, F>): void {
  const getKey = p.getKey ?? defaultGetKey;
  p.onSelectedItemsChange?.((p.selectedItems ?? []).filter((sel) => getKey(sel) !== getKey(item)));
  s.inputRef.current?.focus();
}

function buildKeyContext<T, F extends Focusable>(
  p: AutocompleteBaseProps<T>,
  s: AutocompleteState<T, F>,
  selectItem: (item: T) => void,
  onChange: (v: string) => void,
): KeyContext<T> {
  return {
    open: s.open, activeIndex: s.activeIndex, filteredSuggestions: s.filteredSuggestions,
    maxVisibleItems: p.maxVisibleItems ?? 10, allowFreeText: p.allowFreeText ?? true,
    inputValue: s.inputValue, ghost: s.ghost, isInputFocused: s.isInputFocused,
    multiple: Boolean(p.multiple), selectedItems: p.selectedItems ?? [],
    getLabel: p.getLabel ?? defaultGetLabel,
    getSuggestionType: p.getSuggestionType ?? defaultGetSuggestionType,
    setOpen: s.setOpen, setActiveIndex: s.setActiveIndex,
    setUserClosedDropdown: (closed: boolean) => setDeliberateClose(s, closed),
    setInputValue: s.setInputValue, setGhost: s.setGhost, setJustCompletedGhost: s.setJustCompletedGhost,
    debouncedOnChange: onChange, selectItem, onSelectedItemsChange: p.onSelectedItemsChange,
  };
}

/** What the two renderers do each in their own way. */
export interface AutocompletePlatform {
  /** Opens a `link` suggestion when the caller passes no `openLink`. */
  openLink: (url: string) => void;
  /**
   * Keep the text being typed when `value` comes back with an older one: while
   * a newer text still waits to be reported, the older one is an echo of what
   * this field already said, and the newer replaces it in a moment.
   */
  holdsNewerText?: boolean;
}

/** The view-model a renderer draws from and answers with. */
export interface AutocompleteRules<T, F extends Focusable> {
  id: string;
  listId: string;
  optionIdPrefix: string;
  state: AutocompleteState<T, F>;
  visibleSuggestions: T[];
  activeDescendant: string | undefined;
  /** The answer came back empty: there is a text, nothing is on its way and nothing matches. */
  showsNoResults: boolean;
  selectItem: (item: T) => void;
  removeSelectedItem: (item: T) => void;
  onKeyDown: (event: AutocompleteKeyEvent) => void;
  onText: (text: string) => void;
  onFocus: () => void;
  onBlur: () => void;
  onClickAway: () => void;
}

/** Focus that comes back at once, as after a tap on an option, never left: `onFocus` stops this timer. */
function leaveSoon<T, F extends Focusable>(s: AutocompleteState<T, F>): void {
  clearTimeout(s.blurRef.current);
  s.blurRef.current = setTimeout(() => s.setIsInputFocused(false), 150);
}

/** Wire state, effects, and (plain, per-render) handlers for either renderer. */
export function useAutocompleteRules<T, F extends Focusable>(
  p: AutocompleteBaseProps<T>,
  platform: AutocompletePlatform,
): AutocompleteRules<T, F> {
  const componentId = useId();
  const id = p.id || componentId;
  const optionIdPrefix = `${id}-option`;
  const s = useAutocompleteState<T, F>(p.value, p.suggestions ?? []);

  const debouncedOnChange = (val: string): void => {
    if (s.debounceRef.current) clearTimeout(s.debounceRef.current);
    s.debounceRef.current = setTimeout(() => {
      s.debounceRef.current = undefined;
      p.onChange(val);
    }, p.debounceMs ?? 150);
  };

  useValueSync(p.value, s.setInputValue, () => platform.holdsNewerText === true && s.debounceRef.current !== undefined);
  useTimerCleanup(s.debounceRef);
  useTimerCleanup(s.blurRef);
  useGhostFlagReset(s.justCompletedGhost, s.setJustCompletedGhost);
  useLoadingOpen(
    Boolean(p.isLoading),
    s.inputValue,
    Boolean(p.disabled),
    s.userClosedDropdownRef,
    s.setUserClosedDropdown,
    s.setOpen,
    s.setActiveIndex,
  );
  useLocalFilter(p, s);
  useGhostText(p, s);

  const visibleSuggestions = s.filteredSuggestions.slice(0, p.maxVisibleItems ?? 10);
  const selectItem = (item: T): void => runSelectItem(item, p, s, debouncedOnChange, platform.openLink);

  return {
    id,
    listId: `${id}-listbox`,
    optionIdPrefix,
    state: s,
    visibleSuggestions,
    showsNoResults: !p.isLoading && visibleSuggestions.length === 0 && Boolean(s.inputValue.trim()),
    activeDescendant: s.activeIndex >= 0 ? `${optionIdPrefix}-${s.activeIndex}` : undefined,
    selectItem,
    removeSelectedItem: (item: T): void => runRemoveItem(item, p, s),
    onKeyDown: (event): void =>
      handleAutocompleteKey(event, s.composition, buildKeyContext(p, s, selectItem, debouncedOnChange)),
    onText: (text: string): void => {
      s.setInputValue(text);
      debouncedOnChange(text);
      if (!s.open || s.filteredSuggestions.length === 0) s.setActiveIndex(-1);
      setDeliberateClose(s, false);
    },
    // Unconditionally reopens on a non-empty input, unguarded by
    // `userClosedDropdownRef` — plausible on a touch device that blurs the
    // input on `touchstart` before a tap's own `click`/`mousedown` reaches the
    // option (FUT-2779 #2). Checked under Playwright touch emulation
    // (`hasTouch`/`isMobile` context, both the `.tap()` API and raw CDP
    // `Input.dispatchTouchEvent` at the option's coordinates) against this
    // Chromium build: `document.activeElement` never left the input across
    // the touch, so the reopen never happened — not reproduced, left
    // unguarded per the ticket's decision rather than fixed blind.
    onFocus: (): void => {
      clearTimeout(s.blurRef.current);
      s.setIsInputFocused(true);
      setDeliberateClose(s, false);
      if (!s.inputValue.trim()) return;
      s.setOpen(true);
      if (s.filteredSuggestions.length > 0 && s.activeIndex === -1) s.setActiveIndex(0);
    },
    onBlur: (): void => leaveSoon(s),
    onClickAway: (): void => {
      s.setOpen(false);
      s.setActiveIndex(-1);
      setDeliberateClose(s, true);
    },
  };
}
