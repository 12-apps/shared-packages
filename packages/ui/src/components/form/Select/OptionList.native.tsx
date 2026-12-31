import * as React from 'react';
import { Keyboard, Platform, Pressable, ScrollView, Text as RNText, View, useWindowDimensions } from 'react-native';

import { isHeld, type HeldValue, type SelectItem } from './Select.helpers';
import { menuStyle, optionStyle, optionTextStyle, TICKED_ROW } from './Select.look.native';
import { SELECT_MENU } from './Select.metrics';
import type { SelectListProps, SelectValue } from './Select.types.native';
import type { AnchorOrigin } from '../../../platform/anchor-placement';
import { webAria, webRole } from '../../../platform/aria';
import { onEachFrame } from '../../../platform/each-frame.native';
import { moveKeyboardFocus } from '../../../platform/focus.native';
import { usePageLock } from '../../../platform/page-lock.native';
import { useAnchorRect } from '../../../platform/use-anchored-panel.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { Popover } from '../../data-display/Popover/Popover.native';
import { POPOVER_EDGE_GAP } from '../../data-display/Popover/Popover.metrics';

const UNDER: AnchorOrigin = { vertical: 'bottom', horizontal: 'left' };
const FROM_TOP: AnchorOrigin = { vertical: 'top', horizontal: 'left' };

interface OptionListProps extends SelectListProps {
  items: SelectItem[];
  value: HeldValue;
  /** Any number of rows may be chosen, and each says whether it is. */
  multiple: boolean;
  /** The field's accessible name, for the layer the list is drawn in. */
  label: string | undefined;
  triggerRef: React.RefObject<View | null>;
  /** The layer's own id; the listbox and the options keep theirs. */
  testID: string;
  testIdFor: (value: SelectValue) => string;
  onPick: (item: SelectItem) => void;
  /** A tap outside the list, Escape in a browser or Android's Back. */
  onClose: () => void;
}

/** The option the focus goes to when the list opens, as in MUI's menu: the chosen one, or the first that can be. */
function firstFocus(items: SelectItem[], value: HeldValue): number {
  const chosen = items.findIndex((item) => !item.disabled && isHeld(value, item.value));
  return chosen === -1 ? items.findIndex((item) => !item.disabled) : chosen;
}

/** A browser's box for a view; React Native's own types have none. */
interface Drawn {
  getBoundingClientRect: () => { x: number; y: number; width: number; height: number };
}

/** Where a browser draws the field now, or `''` while it draws none: a field hidden under its list leaves the list be. */
function drawnBox(field: View | null): string {
  if (field === null) return '';
  const { x, y, width, height } = (field as unknown as Drawn).getBoundingClientRect();
  return width === 0 && height === 0 ? '' : [x, y, width, height].join();
}

/**
 * Renders again when the field has moved, for the list measures it on a render.
 * In a browser its box is compared on every frame: a scroll that was going on
 * as the list opened, or what grows above the field, moves it with no event of
 * its own. On a device it moves as the soft keyboard goes, which would cover
 * the list and is put away.
 */
function useFieldFollowed(triggerRef: React.RefObject<View | null>): void {
  const [, again] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => {
    const hidden = Keyboard.addListener('keyboardDidHide', again);
    Keyboard.dismiss();
    return () => hidden.remove();
  }, []);
  React.useEffect(() => {
    // A device's view may have no `getBoundingClientRect`: React Native before 0.82 has none.
    if (Platform.OS !== 'web') return undefined;
    let last = drawnBox(triggerRef.current);
    return onEachFrame(() => {
      const box = drawnBox(triggerRef.current);
      if (box === '' || box === last) return;
      last = box;
      again();
    });
  }, [triggerRef]);
}

/**
 * Gives the focus back to the trigger as the list goes, without scrolling the
 * page to it. react-native-web's focus trap does it too, right after this and
 * with a scroll, and a trigger that has the focus already is not scrolled to.
 */
function useFocusBack(triggerRef: React.RefObject<View | null>): void {
  React.useEffect(() => () => {
    if (Platform.OS === 'web') moveKeyboardFocus(triggerRef.current, { preventScroll: true });
  }, [triggerRef]);
}

interface OptionRowProps extends SelectListProps {
  item: SelectItem;
  selected: boolean;
  multiple: boolean;
  theme: UiTheme;
  itemRef: React.Ref<View> | undefined;
  testID: string | undefined;
  onPick: (item: SelectItem) => void;
}

/**
 * How a row says whether it is chosen. A browser's `option` says both with
 * `aria-selected`. A device says "selected" and is silent on the rest, so where
 * any number may be chosen a row there is a `checkbox`, read checked or not checked.
 */
const chosenState = (multiple: boolean, selected: boolean): object =>
  multiple && Platform.OS !== 'web'
    ? { role: 'checkbox', 'aria-checked': selected }
    : { role: 'option', 'aria-selected': selected };

/** One row: its label, and its tick when it is chosen and the list ticks. */
function OptionRow({ item, selected, multiple, theme, itemRef, testID, onPick, tickChosen = false, touchRows = false }: OptionRowProps): React.JSX.Element {
  const text = optionTextStyle(theme);
  return (
    <Pressable
      ref={itemRef}
      {...chosenState(multiple, selected)}
      aria-disabled={item.disabled}
      disabled={item.disabled}
      testID={testID}
      onPress={() => onPick(item)}
      style={[optionStyle(theme, selected, item.disabled, touchRows), tickChosen ? TICKED_ROW.row : null]}
    >
      <RNText style={tickChosen ? [text, TICKED_ROW.label] : text}>{item.label}</RNText>
      {tickChosen && selected ? (
        <RNText style={[text, TICKED_ROW.tick]} aria-hidden accessibilityElementsHidden importantForAccessibility="no">
          {SELECT_MENU.tick.mark}
        </RNText>
      ) : null}
    </Pressable>
  );
}

/** Where the list opens, and the most it may take: never past the window's room. */
function listPlace({ placement, maxHeight }: SelectListProps, windowHeight: number) {
  const room = windowHeight - SELECT_MENU.maxHeightInset;
  const above = placement === 'top';
  return {
    anchorOrigin: above ? FROM_TOP : UNDER,
    transformOrigin: above ? UNDER : FROM_TOP,
    height: maxHeight === undefined ? room : Math.min(maxHeight, room),
  };
}

/**
 * The open list: MUI's `Menu`, over the page. The native `Popover` draws it in a
 * `Modal` and places it, so nothing on the page can cover or clip it. In a browser
 * the page stands still under it, as under MUI's. Mount it to open and unmount it
 * to close: the `Modal`, its focus trap and the page's lock go at once.
 */
export function OptionList(props: OptionListProps): React.JSX.Element {
  const { items, value, multiple, triggerRef, testIdFor, onPick, tickChosen, touchRows } = props;
  const theme = useUiTheme();
  const window = useWindowDimensions();
  const field = useAnchorRect(true, triggerRef);
  const [first] = React.useState(() => firstFocus(items, value));
  const firstRef = React.useRef<View>(null);
  useFieldFollowed(triggerRef);
  usePageLock();
  useFocusBack(triggerRef);
  const room = window.width - 2 * POPOVER_EDGE_GAP;
  const width = field === null ? undefined : Math.min(field.width, room);
  const place = listPlace(props, window.height);

  return (
    <Popover
      open
      variant="bare"
      anchorEl={triggerRef.current}
      anchorOrigin={place.anchorOrigin}
      transformOrigin={place.transformOrigin}
      maxWidth={window.width}
      onClose={props.onClose}
      aria-label={props.label}
      initialFocusRef={firstRef}
      testID={props.testID}
    >
      <View
        style={[menuStyle(theme, place.height), { width }]}
        {...webRole('listbox')}
        {...(multiple ? webAria({ 'aria-multiselectable': true }) : {})}
      >
        <ScrollView keyboardShouldPersistTaps="handled">
          {items.map((item, index) => (
            <OptionRow
              key={`${item.placeholder ? 'placeholder' : 'option'}-${item.value}`}
              item={item}
              selected={isHeld(value, item.value)}
              multiple={multiple}
              theme={theme}
              itemRef={index === first ? firstRef : undefined}
              testID={item.placeholder ? undefined : testIdFor(item.value)}
              onPick={onPick}
              tickChosen={tickChosen}
              touchRows={touchRows}
            />
          ))}
        </ScrollView>
      </View>
    </Popover>
  );
}
