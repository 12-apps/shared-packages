/**
 * THE INLINE BAR'S SEARCH, on the native renderer: the keyword box and the
 * magnifier it collapses to. The draft and its commit rule are the web's own
 * (`data-views-search-draft`), so a term reaches the grid on the same beat on
 * both; why the box is debounced and why the magnifier carries a dot is told in
 * `data-views-search.tsx`.
 */
import * as React from 'react';
import { Pressable, useWindowDimensions, type TextInput, type View, type NativeSyntheticEvent, type TextInputKeyPressEventData } from 'react-native';

import { useDataViewsCopy } from './data-views-copy-context';
import { useKeywordDraft } from './data-views-search-draft';
import { useFocusReport } from './data-views-search-open';
import { Icon } from '../../../icons/Icon.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { decomposeColor } from '../../../tokens/color';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import type { UiTheme } from '../../../tokens/theme';
import { Input } from '../../form/Input/Input.native';
import { Box } from '../../layout/Box/Box.native';
import type { MeasureProps } from './data-views-overflow.native';

/** The web box's floor and ceiling, in design px; see `boxWidth` in `data-views-search.tsx`. */
const BOX_MIN = 200;
const BOX_MAX = 384;
/** How far the clear X reaches past its 14px glyph, so the press area is 44px. */
const CLEAR_REACH = 15;

/** Props of {@link InlineKeyword}: the web box's. */
export interface InlineKeywordProps {
  /** Draw the magnifier, keeping the draft: see {@link InlineKeyword}. */
  collapsed?: boolean;
  /** The magnifier was pressed: the bar opens the box. */
  onOpen?: () => void;
  value: string;
  onChange: (value: string) => void;
  testId?: string;
  autoFocus?: boolean;
  /** Called on Escape with the box already empty: the collapsed bar closes it. */
  onEscape?: () => void;
  /** Take whatever width there is, with no minimum. */
  fill?: boolean;
  /** Measures the box, resting or `fill`, for the bar to price what it drew. */
  measureProps?: MeasureProps;
  /** The box gained or lost the focus: the bar keeps a focused box open (`SearchOpenState`). */
  onFocusChange?: (focused: boolean) => void;
  /**
   * Draw no magnifier inside the field. The takeover asks it: its "Fechar busca"
   * beside the box already says what the box is, and on a 320px phone the
   * magnifier took the last of the typed text's room (FUT-9141 review, F13).
   */
  iconless?: boolean;
}

/**
 * The bar's keyword box, on the native `Input`.
 *
 * Debounced as the web's is; the keyboard's search key commits at once, as
 * Enter does there. Escape reaches a native field only from a hardware
 * keyboard, so the X is the way a phone clears it.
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
  measureProps,
  onFocusChange,
  iconless = false,
}: InlineKeywordProps): React.JSX.Element {
  const copy = useDataViewsCopy();
  const { fontScale } = useWindowDimensions();
  const { draft, setDraft, commitNow } = useKeywordDraft(value, onChange);
  const field = React.useRef<TextInput>(null);
  const clear = React.useRef<View>(null);
  // The field and its ✕ are one box: the focus moving between them keeps it open.
  const focus = useFocusReport(onFocusChange, !collapsed, [field, clear]);
  if (collapsed) return <CollapsedSearch active={value !== ''} onOpen={() => onOpen?.()} testId={testId} />;

  const onKeyPress = (event: NativeSyntheticEvent<TextInputKeyPressEventData>): void => {
    if (event.nativeEvent.key !== 'Escape') return;
    if (draft === '') onEscape?.();
    setDraft('');
  };

  // Takes the free space and gives it up first, as the web's flex does; the
  // floor and ceiling grow with the reader's font size, as the web's rem does.
  return (
    <Box
      grow={1}
      shrink={1}
      minWidth={fill ? 0 : BOX_MIN * fontScale}
      maxWidth={fill ? '100%' : BOX_MAX * fontScale}
      {...measureProps}
    >
      <Input
        ref={field}
        testID={testId}
        size="sm"
        value={draft}
        autoFocus={autoFocus}
        onChangeText={setDraft}
        onKeyPress={onKeyPress}
        onFocus={focus.onFocus}
        onBlur={focus.onBlur}
        // The text the field holds, not `draft`: see `useKeywordDraft`.
        onSubmitEditing={(event) => {
          // It searches, and sends no form around it.
          event.preventDefault();
          commitNow(event.nativeEvent.text);
        }}
        returnKeyType="search"
        autoCorrect={false}
        placeholder={copy.search.placeholder}
        aria-label={copy.search.allColumnsLabel}
        startAdornment={iconless ? undefined : <Icon name="Search" size={16} color="neutral" />}
        endAdornment={
          draft ? (
            <ClearKeyword
              testId={testId}
              buttonRef={clear}
              onBlur={focus.onBlur}
              onClear={() => {
                setDraft('');
                // The focus goes back to the field, where the user is typing.
                field.current?.focus();
              }}
            />
          ) : undefined
        }
      />
    </Box>
  );
}
(InlineKeyword as InlineLevel).inlineLevel = true;

/** The in-field ✕ of {@link InlineKeyword}: clears the keyword without leaving the box. */
function ClearKeyword({
  testId,
  buttonRef,
  onBlur,
  onClear,
}: {
  testId?: string;
  buttonRef: React.RefObject<View | null>;
  onBlur: (event?: unknown) => void;
  onClear: () => void;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Pressable
      role="button"
      aria-label={copy.search.clear}
      testID={testId ? `${testId}-clear` : undefined}
      ref={buttonRef}
      // On react-native-web a press moves the focus onto the ✕; still inside the box, it keeps it open.
      onBlur={onBlur}
      onPress={onClear}
      hitSlop={CLEAR_REACH}
    >
      {({ pressed }) => (
        // The library's pressed ground behind the X, as a pressed icon button's.
        <Box p={0.25} radius="full" bg={pressed ? 'hover' : 'transparent'}>
          <Icon name="Close" size={14} color="neutral" />
        </Box>
      )}
    </Pressable>
  );
}

/** Props of {@link CollapsedSearch}: the web magnifier's. */
export interface CollapsedSearchProps {
  /** A search is applied: the magnifier says so with a dot. */
  active: boolean;
  onOpen: () => void;
  testId?: string;
}

/** Pressed, an idle magnifier takes the theme's `action.hover`; at rest, selected while a search is applied. */
function magnifierGround(active: boolean, pressed: boolean): 'hover' | 'selected' | 'paper' {
  if (active) return 'selected';
  return pressed ? 'hover' : 'paper';
}

/**
 * An applied magnifier under the finger goes heavier than its selected ground, as the library's selected controls do
 * (a neutral filled Chip, an enclosed tab): the body ink at the theme's selected alpha plus half its hover step. Half,
 * not the whole step, so the primary glyph keeps 3:1 on it at night (0.20 over 0.16 is 3.42:1, where the whole step's
 * 0.24 fell to 2.97:1); by day it is 0.10 over 0.08. Either way a step above `selected`, never below it.
 */
export function pressedSelectedTint(theme: UiTheme): { color: 'text'; alpha: number } {
  const alphaOf = (colour: string): number => decomposeColor(colour).values[3] ?? 1;
  return { color: 'text', alpha: alphaOf(theme.palette.action.selected) + alphaOf(theme.palette.action.hover) / 2 };
}

/** The search as a magnifier, a field-height square, carrying a dot while a search is applied. */
export function CollapsedSearch({ active, onOpen, testId }: CollapsedSearchProps): React.JSX.Element {
  const copy = useDataViewsCopy();
  const theme = useUiTheme();
  const side = fieldHeightPx(theme.fieldHeight);

  return (
    <Pressable
      role="button"
      aria-label={copy.search.open}
      aria-expanded={false}
      testID={testId ? `${testId}-collapsed` : undefined}
      onPress={onOpen}
    >
      {({ pressed }) => (
        <Box
          width={side}
          height={side}
          align="center"
          justify="center"
          radius="field"
          bordered
          borderColor={active ? 'primary' : 'field'}
          bg={magnifierGround(active, pressed)}
          tint={active && pressed ? pressedSelectedTint(theme) : undefined}
        >
          <Icon name="Search" size={18} color={active ? 'primary' : 'neutral'} ink={active ? 'onWash' : undefined} />
          {active ? (
            <Box
              testID={testId ? `${testId}-dot` : undefined}
              position="absolute"
              top={2}
              right={2}
              width={6}
              height={6}
              radius="full"
              bg="primary"
            />
          ) : null}
        </Box>
      )}
    </Pressable>
  );
}
(CollapsedSearch as InlineLevel).inlineLevel = true;
