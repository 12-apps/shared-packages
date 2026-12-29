import * as React from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { useCursorScroll } from './PickerSheet.cursor.native';
import {
  checkGlyphSize,
  closeButtonSize,
  closeButtonStyle,
  closeGlyphSize,
  createLabelStyle,
  emptyStyle,
  fillStyle,
  headStyle,
  kickerStyle,
  listContentStyle,
  listStyle,
  rowLabelStyle,
  rowMetaStyle,
  rowStyle,
  searchBoxStyle,
  searchFieldStyle,
  searchGlyphSize,
  searchGlyphStyle,
  titleStyle,
} from './PickerSheet.look.native';
import type { PickerSheetListState } from './PickerSheet.state';
import type { PickerSheetProps } from './PickerSheet.types';
import { Icon } from '../../../icons/Icon.native';
import { useAnnouncement } from '../../../platform/announce.native';
import { webAria, webKeepsFocus, webRole } from '../../../platform/aria';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { tapReach } from '../../../platform/tap-reach';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { roleSelectedMark } from '../../../tokens/role-paint';
import { placeholderInk } from '../Input/Input.metrics';

type HeadProps = Pick<PickerSheetProps, 'kicker' | 'title' | 'closeLabel' | 'onClose'> & { dataTestId: string };

/** Kicker over title, and the bordered close button. */
export function PickerSheetHead({ kicker, title, closeLabel, onClose, dataTestId }: HeadProps): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  return (
    <View style={headStyle(theme)}>
      <View style={fillStyle}>
        {kicker ? <Text style={kickerStyle(theme)}>{kicker}</Text> : null}
        <Text role="heading" {...webAria({ 'aria-level': 2 })} style={titleStyle(theme)}>
          {title}
        </Text>
      </View>
      <Pressable
        role="button"
        aria-label={closeLabel}
        testID={`${dataTestId}-close`}
        hitSlop={tapReach(closeButtonSize(theme))}
        onPress={onClose}
        style={({ pressed }) => closeButtonStyle(theme, { pressed, focused })}
        {...handlers}
      >
        <Icon name="Close" size={closeGlyphSize(theme)} />
      </Pressable>
    </View>
  );
}

interface SearchProps {
  state: PickerSheetListState;
  placeholder: string;
  label: string;
  listId: string;
  rowId: (index: number) => string;
  dataTestId: string;
}

/** The search field: a combobox over the list below it. It is not focused on open. */
export function PickerSheetSearch({ state, placeholder, label, listId, rowId, dataTestId }: SearchProps): React.JSX.Element {
  const theme = useUiTheme();
  const [focused, setFocused] = React.useState(false);
  const { activeIndex, view } = state;
  const expanded = view.rowCount > 0;
  return (
    <View style={searchBoxStyle}>
      <View style={searchGlyphStyle(theme)}>
        <Icon name="Search" size={searchGlyphSize(theme)} color={theme.palette.text.secondary} />
      </View>
      <TextInput
        value={state.query}
        onChangeText={state.setQuery}
        // The return key is heard here alone: react-native-web reports Enter to
        // `onKeyPress` too, and a row must be chosen once.
        onSubmitEditing={() => {
          if (activeIndex >= 0) state.choose(activeIndex);
        }}
        onKeyPress={(event) => {
          const { key } = event.nativeEvent;
          if (key !== 'ArrowDown' && key !== 'ArrowUp') return;
          event.preventDefault();
          state.moveCursor(key === 'ArrowDown' ? 1 : -1);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        blurOnSubmit={false}
        returnKeyType="search"
        autoComplete="off"
        autoCorrect={false}
        placeholder={placeholder}
        placeholderTextColor={placeholderInk(theme)}
        role="combobox"
        aria-label={label}
        aria-expanded={expanded}
        {...webAria({
          'aria-autocomplete': 'list',
          'aria-controls': expanded ? listId : undefined,
          'aria-activedescendant': activeIndex >= 0 ? rowId(activeIndex) : undefined,
        })}
        testID={`${dataTestId}-search`}
        style={searchFieldStyle(theme, focused)}
      />
    </View>
  );
}

interface RowProps {
  id: string;
  testID: string;
  selected: boolean;
  active: boolean;
  depth: number;
  onPress: () => void;
  /** Set on the row to keep in view alone. */
  pressRef: React.Ref<View> | undefined;
  children: React.ReactNode;
}

/** The press surface an item and the create row share. */
function Row({ selected, active, depth, pressRef, children, ...rest }: RowProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Pressable
      ref={pressRef}
      role="option"
      aria-selected={selected}
      {...rest}
      // In a browser a press would take the focus, and the caret, out of the search field.
      {...webKeepsFocus()}
      style={({ pressed }) => rowStyle(theme, { selected, active, pressed, depth })}
    >
      {children}
    </Pressable>
  );
}

interface ListProps extends Pick<PickerSheetProps, 'createLabel' | 'createMeta' | 'emptyText'> {
  state: PickerSheetListState;
  listId: string;
  rowId: (index: number) => string;
  dataTestId: string;
}

/** Shown when nothing matches and nothing can be created. */
function EmptyText({ text, dataTestId }: { text: string; dataTestId: string }): React.JSX.Element {
  const theme = useUiTheme();
  useAnnouncement(text, 'polite');
  return (
    <View
      {...webRole('status')}
      aria-live="polite"
      accessibilityLiveRegion="polite"
      testID={`${dataTestId}-empty`}
      style={emptyStyle(theme)}
    >
      <Text style={rowMetaStyle(theme)}>{text}</Text>
    </View>
  );
}

/** The matching items, then the create row; or the empty text when there is neither. */
export function PickerSheetList(props: ListProps): React.JSX.Element | null {
  const { state, listId, rowId, createLabel, createMeta, emptyText, dataTestId } = props;
  const { view, activeIndex, cursorShown, choose } = state;
  const theme = useUiTheme();
  const { listRef, contentRef, activeRowRef } = useCursorScroll(activeIndex, view.query);
  if (view.rowCount === 0) {
    const text = emptyText?.(view.query);
    return text ? <EmptyText text={text} dataTestId={dataTestId} /> : null;
  }
  const drawn = cursorShown ? activeIndex : -1;
  const searching = view.query.length > 0;
  const createIndex = view.items.length;
  const row = (index: number) => ({
    id: rowId(index),
    active: index === drawn,
    onPress: () => choose(index),
    pressRef: index === Math.max(activeIndex, 0) ? activeRowRef : undefined,
  });
  return (
    <ScrollView
      ref={listRef}
      id={listId}
      {...webRole('listbox')}
      // The first tap picks: without this it only puts the keyboard away.
      keyboardShouldPersistTaps="handled"
      testID={`${dataTestId}-list`}
      style={listStyle(theme)}
    >
      <View ref={contentRef} style={listContentStyle(theme)}>
        {view.items.map((item, index) => (
          <Row
            key={item.id}
            {...row(index)}
            testID={`${dataTestId}-item-${item.id}`}
            selected={item.selected ?? false}
            depth={searching ? 0 : (item.indent ?? 0)}
          >
            <View style={fillStyle}>
              <Text style={rowLabelStyle(theme)}>{item.label}</Text>
              {item.meta ? <Text style={rowMetaStyle(theme)}>{item.meta}</Text> : null}
            </View>
            {item.selected ? (
              <View testID={`${dataTestId}-check-${item.id}`}>
                <Icon name="Check" size={checkGlyphSize(theme)} color={roleSelectedMark(theme, theme.palette.primary)} />
              </View>
            ) : null}
          </Row>
        ))}
        {view.canCreate && createLabel ? (
          <Row {...row(createIndex)} testID={`${dataTestId}-create`} selected={false} depth={0}>
            <View style={fillStyle}>
              <Text style={createLabelStyle(theme)}>{createLabel(view.query)}</Text>
              {createMeta ? (
                <Text testID={`${dataTestId}-create-meta`} style={rowMetaStyle(theme)}>
                  {createMeta(view.query)}
                </Text>
              ) : null}
            </View>
          </Row>
        ) : null}
      </View>
    </ScrollView>
  );
}
