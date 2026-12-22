import * as React from 'react';
import { Keyboard, Pressable, ScrollView, Text as RNText, View, useWindowDimensions } from 'react-native';

import type { SelectItem } from './Select.helpers';
import { menuStyle, optionStyle, optionTextStyle } from './Select.look.native';
import { SELECT_MENU } from './Select.metrics';
import type { SelectValue } from './Select.types.native';
import type { AnchorOrigin } from '../../../platform/anchor-placement';
import { webRole } from '../../../platform/aria';
import { usePageLock } from '../../../platform/page-lock.native';
import { useAnchorRect } from '../../../platform/use-anchored-panel.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Popover } from '../../data-display/Popover/Popover.native';
import { POPOVER_EDGE_GAP } from '../../data-display/Popover/Popover.metrics';

const UNDER: AnchorOrigin = { vertical: 'bottom', horizontal: 'left' };
const FROM_TOP: AnchorOrigin = { vertical: 'top', horizontal: 'left' };

interface OptionListProps {
  items: SelectItem[];
  value: SelectValue;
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

const isChosen = (item: SelectItem, value: SelectValue): boolean => String(item.value) === String(value);

/** The option the focus goes to when the list opens, as in MUI's menu: the chosen one, or the first that can be. */
function firstFocus(items: SelectItem[], value: SelectValue): number {
  const chosen = items.findIndex((item) => !item.disabled && isChosen(item, value));
  return chosen === -1 ? items.findIndex((item) => !item.disabled) : chosen;
}

/**
 * Puts the soft keyboard away, which would cover the list, and renders again
 * once it is gone: a page that made room for it has moved the field back, and
 * the list measures its field on a render.
 */
function useNoKeyboard(): void {
  const [, again] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => {
    const hidden = Keyboard.addListener('keyboardDidHide', again);
    Keyboard.dismiss();
    return () => hidden.remove();
  }, []);
}

/**
 * The open list: MUI's `Menu`, over the page. The native `Popover` draws it in a
 * `Modal` and places it, so nothing on the page can cover or clip it. In a browser
 * the page stands still under it, as under MUI's. Mount it to open and unmount it
 * to close: the `Modal`, its focus trap and the page's lock go at once.
 */
export function OptionList(props: OptionListProps): React.JSX.Element {
  const { items, value, triggerRef, testIdFor, onPick } = props;
  const theme = useUiTheme();
  const window = useWindowDimensions();
  const field = useAnchorRect(true, triggerRef);
  const [first] = React.useState(() => firstFocus(items, value));
  const firstRef = React.useRef<View>(null);
  useNoKeyboard();
  usePageLock();
  const room = window.width - 2 * POPOVER_EDGE_GAP;
  const width = field === null ? undefined : Math.min(field.width, room);
  const textStyle = optionTextStyle(theme);

  return (
    <Popover
      open
      variant="bare"
      anchorEl={triggerRef.current}
      anchorOrigin={UNDER}
      transformOrigin={FROM_TOP}
      maxWidth={window.width}
      onClose={props.onClose}
      aria-label={props.label}
      initialFocusRef={firstRef}
      testID={props.testID}
    >
      <View
        style={[menuStyle(theme, window.height - SELECT_MENU.maxHeightInset), { width }]}
        {...webRole('listbox')}
      >
        <ScrollView keyboardShouldPersistTaps="handled">
          {items.map((item, index) => {
            const selected = isChosen(item, value);
            return (
              <Pressable
                key={`${item.placeholder ? 'placeholder' : 'option'}-${item.value}`}
                ref={index === first ? firstRef : undefined}
                role="option"
                aria-selected={selected}
                aria-disabled={item.disabled}
                disabled={item.disabled}
                testID={item.placeholder ? undefined : testIdFor(item.value)}
                onPress={() => onPick(item)}
                style={optionStyle(theme, selected, item.disabled)}
              >
                <RNText style={textStyle}>{item.label}</RNText>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Popover>
  );
}
