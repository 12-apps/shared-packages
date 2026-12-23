/**
 * THE INLINE BAR'S SEARCH, on the native renderer: the keyword box and the
 * magnifier it collapses to. The draft and its commit rule are the web's own
 * (`data-views-search-draft`), so a term reaches the grid on the same beat on
 * both; why the box is debounced and why the magnifier carries a dot is told in
 * `data-views-search.tsx`.
 */
import * as React from 'react';
import { Pressable, useWindowDimensions, type NativeSyntheticEvent, type TextInputKeyPressEventData } from 'react-native';

import { useDataViewsCopy } from './data-views-copy-context';
import { useKeywordDraft } from './data-views-search-draft';
import { Icon } from '../../../icons/Icon.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import { Input } from '../../form/Input/Input.native';
import { Box } from '../../layout/Box/Box.native';

/** The web box's floor and ceiling, in design px; see `boxWidth` in `data-views-search.tsx`. */
const BOX_MIN = 200;
const BOX_MAX = 384;
/** How far the clear X reaches past its 14px glyph, so the press area is 44px. */
const CLEAR_REACH = 15;

/** Props of {@link InlineKeyword}: the web box's. */
export interface InlineKeywordProps {
  value: string;
  onChange: (value: string) => void;
  testId?: string;
  autoFocus?: boolean;
  /** Called on Escape with the box already empty: the collapsed bar closes it. */
  onEscape?: () => void;
  /** Take whatever width there is, with no minimum. */
  fill?: boolean;
}

/**
 * The bar's keyword box, on the native `Input`.
 *
 * Debounced as the web's is; the keyboard's search key commits at once, as
 * Enter does there. Escape reaches a native field only from a hardware
 * keyboard, so the X is the way a phone clears it.
 */
export function InlineKeyword({
  value,
  onChange,
  testId,
  autoFocus,
  onEscape,
  fill = false,
}: InlineKeywordProps): React.JSX.Element {
  const copy = useDataViewsCopy();
  const { fontScale } = useWindowDimensions();
  const { draft, setDraft, commitNow } = useKeywordDraft(value, onChange);

  const onKeyPress = (event: NativeSyntheticEvent<TextInputKeyPressEventData>): void => {
    if (event.nativeEvent.key !== 'Escape') return;
    if (draft === '') onEscape?.();
    setDraft('');
  };

  // Takes the free space and gives it up first, as the web's flex does; the
  // floor and ceiling grow with the reader's font size, as the web's rem does.
  return (
    <Box grow={1} shrink={1} minWidth={fill ? 0 : BOX_MIN * fontScale} maxWidth={fill ? '100%' : BOX_MAX * fontScale}>
      <Input
        testID={testId}
        size="sm"
        value={draft}
        autoFocus={autoFocus}
        onChangeText={setDraft}
        onKeyPress={onKeyPress}
        // The text the field holds, not `draft`: see `useKeywordDraft`.
        onSubmitEditing={(event) => commitNow(event.nativeEvent.text)}
        returnKeyType="search"
        autoCorrect={false}
        placeholder={copy.search.placeholder}
        aria-label={copy.search.allColumnsLabel}
        startAdornment={<Icon name="Search" size={16} color="neutral" />}
        endAdornment={
          draft ? (
            <Pressable
              role="button"
              aria-label={copy.search.clear}
              testID={testId ? `${testId}-clear` : undefined}
              onPress={() => setDraft('')}
              hitSlop={CLEAR_REACH}
            >
              {({ pressed }) => (
                // The library's pressed ground behind the X, as a pressed icon button's.
                <Box p={0.25} radius="full" bg={pressed ? 'hover' : 'transparent'}>
                  <Icon name="Close" size={14} color="neutral" />
                </Box>
              )}
            </Pressable>
          ) : undefined
        }
      />
    </Box>
  );
}
(InlineKeyword as InlineLevel).inlineLevel = true;

/** Props of {@link CollapsedSearch}: the web magnifier's. */
export interface CollapsedSearchProps {
  /** A search is applied: the magnifier says so with a dot. */
  active: boolean;
  onOpen: () => void;
  testId?: string;
}

/** Pressed, the theme's `action.hover`, the library Chip's pressed ground; at rest, selected while a search is applied. */
function magnifierGround(active: boolean, pressed: boolean): 'hover' | 'selected' | 'paper' {
  if (pressed) return 'hover';
  return active ? 'selected' : 'paper';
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
        >
          <Icon name="Search" size={18} color={active ? 'primary' : 'neutral'} />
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
