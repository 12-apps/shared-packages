import type { MouseEvent, RefObject } from 'react';
import { useRef } from 'react';

import { SETTING_CARD } from './SettingCard.metrics';

/** ARIA widget roles: an element wearing one answers its own tap. */
const WIDGET_ROLES = [
  'button', 'link', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'option', 'tab', 'checkbox', 'radio',
  'switch', 'combobox', 'slider', 'spinbutton', 'textbox', 'searchbox', 'treeitem', 'gridcell',
];

/**
 * What handles its own tap inside a toggle's row (FUT-6181): the switch and its
 * label (they already flip it; the row flipping too would flip twice), every native control, every
 * ARIA widget role, editable text, and ANY element with a `tabindex` — `-1`
 * included, because a roving-tabindex widget (a radio group, a menu, a grid)
 * keeps all but one of its items at `-1`. A host that makes something focusable
 * has made it a control; the row stays out of its way.
 */
const OWN_TAP = [
  'label', 'input', 'select', 'textarea', 'button', 'summary', 'a[href]', '[tabindex]',
  '[contenteditable]:not([contenteditable="false"])',
  ...WIDGET_ROLES.map((role) => `[role="${role}"]`),
].join(', ');

/** Whether some words of the row are selected — a drag inside it, or into it from outside. */
const selectsInside = (row: Element): boolean => {
  const selection = row.ownerDocument.getSelection();
  if (!selection || selection.isCollapsed) return false;
  return Array.from({ length: selection.rangeCount }, (_, index) => selection.getRangeAt(index)).some((range) =>
    range.intersectsNode(row),
  );
};

/** Where the press that a click ends went down, when it went down on this row. */
interface Press {
  x: number;
  y: number;
}

/**
 * Whether a click landed on the row itself: not one a host control already
 * answered (or prevented), and not one bubbled through a portal.
 */
const landsOnRow = (event: MouseEvent<HTMLElement>): boolean => {
  if (event.defaultPrevented) return false;
  const row = event.currentTarget;
  const target = event.target;
  if (!(target instanceof Element) || !row.contains(target)) return false;
  const control = target.closest(OWN_TAP);
  return !(control && row.contains(control));
};

/** What one click on the row does. */
type RowClick = 'flip' | 'focus' | 'ignore';

/**
 * Whether a click on the row is a tap on the setting itself (FUT-6181).
 *
 * - **Ignored:** a click a host control already answered, one bubbled through
 *   a portal (a menu's backdrop is outside the row in the DOM), and the end of
 *   a drag-select over the row's words.
 * - **Focus only:** the second (and third) click of a double-click that
 *   selected words of the row. The first click flipped; flipping again would
 *   undo it. Focus still goes back to the switch, which the double-click's own
 *   mousedown took away. Two quick clicks that select nothing (empty space, or
 *   a test's two `userEvent.click`s, which count up `detail`) flip twice, as
 *   two clicks on the label do.
 * - **Flip:** anything else. A drag-select is told by what THIS press did, not
 *   by whether the page holds a selection: a press that went down on the row
 *   and came up where it went down is a tap, even on a word a double-click left
 *   selected. Only a press that travelled and left words of the row selected —
 *   or a click with no press on the row at all (a drag from outside, or a
 *   synthetic click) that finds words selected — is a selection.
 */
const classify = (event: MouseEvent<HTMLElement>, press: Press | null): RowClick => {
  if (!landsOnRow(event)) return 'ignore';
  const row = event.currentTarget;
  if (event.detail >= 2 && selectsInside(row)) return 'focus';
  const stayed = press !== null && Math.hypot(event.clientX - press.x, event.clientY - press.y) <= SETTING_CARD.rowTapSlop;
  if (!stayed && selectsInside(row)) return 'ignore';
  return 'flip';
};

/**
 * Focus the switch after a row tap without drawing the keyboard ring: a tap
 * on the label focuses the switch too, and a mouse tap must not look like a
 * keyboard one. `focusVisible` is not in TypeScript's DOM types yet; a browser
 * without it ignores the key.
 */
const FOCUS_AFTER_TAP: FocusOptions & { focusVisible: boolean } = { preventScroll: true, focusVisible: false };

/**
 * The row's two handlers: `onMouseDown` remembers where a press on the row
 * went down, `onClick` decides what its click does (see {@link classify}) and
 * runs `flip` at most once. `inactive` (disabled, an inactive group, a save
 * pending) turns the row's tap off entirely.
 *
 * A tap that flips does not clear a selection a double-click left: the
 * browser collapses it on that same press, and a drag-select is never
 * touched, so the words stay copyable.
 */
export function useRowTap({
  inactive,
  inputRef,
  flip,
}: {
  inactive: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  flip: () => void;
}): { onMouseDown: (event: MouseEvent<HTMLElement>) => void; onClick: (event: MouseEvent<HTMLElement>) => void } {
  const press = useRef<Press | null>(null);

  return {
    onMouseDown: (event) => {
      press.current = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
    },
    onClick: (event) => {
      const started = press.current;
      press.current = null;
      const input = inputRef.current;
      if (inactive || !input) return;
      const outcome = classify(event, started);
      if (outcome === 'ignore') return;
      // The switch's own handler, not a second click on its input: the
      // person's one click goes on up untouched, so every ancestor (React or
      // native, a router link included) sees exactly one click per tap.
      if (outcome === 'flip') flip();
      input.focus(FOCUS_AFTER_TAP);
    },
  };
}
