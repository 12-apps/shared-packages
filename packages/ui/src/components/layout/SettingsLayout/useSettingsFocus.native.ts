import * as React from 'react';
import { Platform, type TextInput, type View } from 'react-native';

import type { SettingsShape } from './SettingsLayout.shape.native';
import { moveKeyboardFocus } from '../../../platform/focus.native';
import { focusBox, holdsFocus, type PageElement } from '../../../platform/page-focus.native';

/** The parts of the shell that the focus leaves or goes to, as they come and go. */
export interface SettingsFocusParts {
  toggle: React.RefObject<View | null>;
  back: React.RefObject<View | null>;
  panel: React.RefObject<View | null>;
  /** The rows on screen, by item. */
  rows: React.RefObject<Map<string, View>>;
  search: React.RefObject<TextInput | null>;
  /**
   * Whether the search field has the focus. React runs no blur handler for a
   * field it takes away, so this is still true just after it did.
   */
  searching: React.RefObject<boolean>;
}

interface Place {
  shape: SettingsShape;
  activeItemId?: string;
}

/** The panel is no control. A section that focused a part of itself keeps it there. */
function focusPanel(panel: View | null): void {
  const box = panel as unknown as PageElement | null;
  if (box && !holdsFocus(box)) focusBox(box);
}

/**
 * Focus, in a browser, when the part that has it goes away. Opening a section
 * of the `drilldown` takes it to the panel, and going back to the row that
 * opened it. A width that takes the search field away hands its focus to what
 * brings the navigation back. A first mount, the wide layout and a device move
 * none, and a device's screen reader is sent nowhere.
 *
 * `rowPressed` is told which row was chosen, before the choice is drawn.
 */
export function useSettingsFocus(shape: SettingsShape, activeItemId?: string) {
  const [parts] = React.useState<SettingsFocusParts>(() => ({
    toggle: React.createRef<View>(),
    back: React.createRef<View>(),
    panel: React.createRef<View>(),
    rows: { current: new Map() },
    search: React.createRef<TextInput>(),
    searching: { current: false },
  }));
  const pressed = React.useRef<string>(undefined);
  const previous = React.useRef<Place>(undefined);

  // On every render: the search field can go with any of them, and a still shape moves nothing.
  React.useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { shape, activeItemId };
    if (Platform.OS !== 'web' || !before) return;
    const { toggle, back, panel, rows, search, searching } = parts;
    const taken = searching.current && !search.current;
    if (taken) searching.current = false;
    if (before.shape.list && shape.section) focusPanel(panel.current);
    else if (before.shape.section && shape.list) {
      const row = [pressed.current, before.activeItemId].find((id) => id !== undefined && rows.current.has(id));
      pressed.current = undefined;
      if (row !== undefined) moveKeyboardFocus(rows.current.get(row));
    } else if (taken && before.shape.wide && !shape.wide) {
      const control = toggle.current ?? back.current;
      if (control) moveKeyboardFocus(control);
      else focusPanel(panel.current);
    }
  });

  const rowPressed = (id: string): void => {
    pressed.current = shape.list ? id : undefined;
  };
  return { parts, rowPressed };
}
