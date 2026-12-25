import * as React from 'react';
import { Platform, type FocusEvent, type TextInput, type View } from 'react-native';

import type { SettingsShape } from './SettingsLayout.shape.native';
import { focusBox, focusControl, holdsFocus, isFocusLost, type PageElement } from '../../../platform/page-focus.native';

/** The parts of the shell that the focus leaves or goes to, as they come and go. */
export interface SettingsFocusParts {
  shell: React.RefObject<View | null>;
  toggle: React.RefObject<View | null>;
  back: React.RefObject<View | null>;
  panel: React.RefObject<View | null>;
  search: React.RefObject<TextInput | null>;
  /** The rows on screen, by item. */
  rows: React.RefObject<Map<string, View>>;
  /** For each part the shell takes away with the width: the rail, the way back and the chips. */
  holder: { onFocus: (event: FocusEvent) => void; onBlur: () => void };
  /**
   * What in those parts has the focus. React runs no blur handler for an
   * element it takes away, so it is still here just after that.
   */
  held: React.RefObject<PageElement | null>;
}

interface Place {
  shape: SettingsShape;
  activeItemId?: string;
  /** Every item, in the order they are drawn. The rows on screen can be fewer. */
  itemIds: string[];
}

/**
 * The panel is no control. A section that focused a part of itself keeps it
 * there. The page stays where it is: a panel taller than the window would be
 * scrolled to, and take what is above it out of sight.
 */
function focusPanel(panel: View | null): void {
  const box = panel as unknown as PageElement | null;
  if (box && !holdsFocus(box)) focusBox(box, { preventScroll: true });
}

/** The first of these rows that is on screen. */
function rowOf(rows: Map<string, View>, ids: (string | undefined)[]): View | undefined {
  const id = ids.find((one) => one !== undefined && rows.has(one));
  return id === undefined ? undefined : rows.get(id);
}

function focusOne(control: View | TextInput | null | undefined): void {
  if (control) focusControl(control as unknown as PageElement);
}

/** Into the list: the first of these rows that is there, else the first row, else the search field. */
function focusList({ rows, search }: SettingsFocusParts, { activeItemId, itemIds }: Place, first: (string | undefined)[]): void {
  focusOne(rowOf(rows.current, [...first, activeItemId, ...itemIds]) ?? search.current);
}

/**
 * The width changed and took the part that had the focus. In the wide layout
 * the open section's own row stands for it, below the breakpoint what brings
 * the navigation back, and the panel where there is neither.
 */
function focusStandIn({ toggle, back, panel, rows }: SettingsFocusParts, { shape, activeItemId }: Place): void {
  const control = shape.wide ? rowOf(rows.current, [activeItemId]) : (toggle.current ?? back.current);
  if (control) focusOne(control);
  else focusPanel(panel.current);
}

/** Whether a part of the shell was taken away with the focus in it, told once. */
function wasTaken(held: SettingsFocusParts['held']): boolean {
  if (!held.current || held.current.isConnected) return false;
  held.current = null;
  return true;
}

/** Whether the focus is on the panel or in it. */
function isInPanel({ panel }: SettingsFocusParts): boolean {
  const box = panel.current as unknown as PageElement | null;
  return box !== null && box.contains(box.ownerDocument.activeElement);
}

/** Whether the focus is on nothing, or in the shell: one that is elsewhere on the page is the person's. */
function mayMove(shell: PageElement): boolean {
  return isFocusLost(shell) || shell.contains(shell.ownerDocument.activeElement);
}

function newParts(): SettingsFocusParts {
  const held: SettingsFocusParts['held'] = { current: null };
  return {
    shell: React.createRef<View>(),
    toggle: React.createRef<View>(),
    back: React.createRef<View>(),
    panel: React.createRef<View>(),
    search: React.createRef<TextInput>(),
    rows: { current: new Map() },
    held,
    holder: {
      onFocus: (event) => {
        held.current = event.target as unknown as PageElement;
      },
      onBlur: () => {
        held.current = null;
      },
    },
  };
}

/** The `drilldown` below the breakpoint: into a section, or back to the list. Says whether it was one of the two. */
function followSection(parts: SettingsFocusParts, before: Place, now: Place, pressed: string | undefined): boolean {
  if (before.shape.list && now.shape.section) {
    focusPanel(parts.panel.current);
    return true;
  }
  if (!before.shape.section || !now.shape.list) return false;
  focusList(parts, now, [pressed, before.activeItemId]);
  return true;
}

/** The focus is lost: to what stands in for a part the width took, or to the panel a folded list opened. */
function followLoss(parts: SettingsFocusParts, now: Place, takenByWidth: boolean, pressed: string | undefined): void {
  if (takenByWidth) focusStandIn(parts, now);
  else if (now.shape.folded && pressed !== undefined) focusPanel(parts.panel.current);
}

/** Moves the focus for what changed between two drawings. `pressed` is the row chosen before the second. */
function followChange(parts: SettingsFocusParts, before: Place, now: Place, pressed: string | undefined): void {
  const shell = parts.shell.current as unknown as PageElement | null;
  const taken = wasTaken(parts.held);
  if (!shell || !mayMove(shell)) return;
  if (followSection(parts, before, now, pressed)) return;
  // The narrow index hides the panel, and the browser drops its focus only after this.
  if (now.shape.list && isInPanel(parts)) focusList(parts, now, []);
  if (isFocusLost(shell)) followLoss(parts, now, taken && before.shape.wide !== now.shape.wide, pressed);
}

/**
 * Clears the search from the button that goes away with it, and hands the focus
 * to the field, unless `clear` moved it: the host's own action is part of it.
 */
export function clearFromButton({ search }: SettingsFocusParts, clear: () => void): void {
  const field = Platform.OS === 'web' ? (search.current as unknown as PageElement | null) : null;
  const before = field?.ownerDocument.activeElement;
  clear();
  if (field && field.ownerDocument.activeElement === before) focusControl(field);
}

/**
 * Focus, in a browser, when the shell takes away the part that has it. A
 * section opened from the `drilldown`'s list or the `switcher`'s takes it to
 * the panel, and going back to the row that opened it, or to what the list shows
 * in its place. A width that takes away
 * the rail, the disclosure or the way back hands their focus to what stands in
 * for them, and one that hides the panel hands its focus to the list. A focus elsewhere on the page stays. A first mount and a device
 * move none, and a device's screen reader is sent nowhere.
 *
 * `rowPressed` is told which row was chosen, before the choice is drawn.
 */
export function useSettingsFocus(shape: SettingsShape, itemIds: string[], activeItemId?: string) {
  const [parts] = React.useState(newParts);
  const pressed = React.useRef<string>(undefined);
  const previous = React.useRef<Place>(undefined);

  // On every render: a part can go with any of them, and a still shape moves nothing.
  React.useLayoutEffect(() => {
    const before = previous.current;
    const now = { shape, activeItemId, itemIds };
    previous.current = now;
    if (Platform.OS !== 'web' || !before) return;
    followChange(parts, before, now, pressed.current);
    // The `drilldown` keeps its row for the way back.
    if (shape.folded || (before.shape.section && shape.list)) pressed.current = undefined;
  });

  const rowPressed = (id: string): void => {
    pressed.current = shape.wide ? undefined : id;
  };
  return { parts, rowPressed };
}
