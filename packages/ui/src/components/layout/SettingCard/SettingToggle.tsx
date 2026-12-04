import Box from '@mui/material/Box/index.js';
import type { MouseEvent } from 'react';
import { forwardRef, useRef } from 'react';

import { useAsyncSwitch } from './SettingCard.hooks';
import { flatStyles, rowTapStyles, surfaceStyles, withCallerSx } from './SettingCard.styles';
import type { SettingToggleProps } from './SettingCard.types';
import { useSettingGroup } from './SettingGroup.context';
import { SettingSwitchBlock, useSettingSwitchIds } from './SettingSwitch';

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

/**
 * Whether a click on the row is a tap on the setting itself (FUT-6181): not a
 * click a host control already answered, not one bubbled through a portal (a
 * menu's backdrop is outside the row in the DOM), and not the end of selecting
 * words that are in the row — wherever the drag started.
 */
const isRowTap = (event: MouseEvent<HTMLElement>): boolean => {
  if (event.defaultPrevented) return false;
  const row = event.currentTarget;
  const target = event.target;
  if (!(target instanceof Element) || !row.contains(target)) return false;
  const control = target.closest(OWN_TAP);
  if (control && row.contains(control)) return false;
  return !selectsInside(row);
};

/**
 * Focus the switch after a row tap without drawing the keyboard ring: a tap
 * on the label focuses the switch too, and a mouse tap must not look like a
 * keyboard one. `focusVisible` is not in TypeScript's DOM types yet; a browser
 * without it ignores the key.
 */
const FOCUS_AFTER_TAP: FocusOptions & { focusVisible: boolean } = { preventScroll: true, focusVisible: false };

/**
 * A setting that is one switch and nothing else. There is no edit state:
 * flipping it IS the edit, and it saves at once.
 *
 * `onChange` may be async. The switch shows the new value while the promise is
 * pending, with a spinner and an announced "saving"; a rejection flips it back
 * to `checked` and shows the error under it.
 *
 * Inside a `SettingGroup` whose main switch is off, it renders disabled.
 *
 * The whole row is the tap target: a tap anywhere on it that no control inside
 * answers runs the switch's own flip — ignored while disabled or saving — and
 * focus then moves to the switch, as after a tap on its label. No second click
 * is dispatched, so an ancestor (a router link, an analytics listener) sees the
 * one click the person made. The row itself gets no role and no tab stop: the
 * switch stays the one control a keyboard or screen reader meets.
 */
export const SettingToggle = forwardRef<HTMLElement, SettingToggleProps>(function SettingToggle(props, ref) {
  const { checked, onChange, copy, formatError, disabled = false, variant = 'card', dataTestId, className, sx } = props;
  const group = useSettingGroup();
  const ids = useSettingSwitchIds();
  const state = useAsyncSwitch({ checked, onChange, formatError, fallback: copy.saveFailed });
  const inputRef = useRef<HTMLInputElement>(null);
  const card = variant === 'card';
  const inactive = disabled || group.inactive;

  return (
    <Box
      component={card ? 'section' : 'div'}
      ref={ref}
      aria-labelledby={ids.titleId}
      aria-busy={state.saving || undefined}
      data-variant={variant}
      data-testid={dataTestId}
      className={className}
      onClick={(event: MouseEvent<HTMLElement>) => {
        const input = inputRef.current;
        if (inactive || !input || !isRowTap(event)) return;
        // The switch's own handler, not a second click on its input: the
        // person's one click goes on up untouched, so every ancestor (React or
        // native, a router link included) sees exactly one click per tap.
        void state.flip(!state.shown);
        input.focus(FOCUS_AFTER_TAP);
      }}
      sx={withCallerSx(
        (theme) => ({
          ...(card ? surfaceStyles(theme, false) : flatStyles(theme)),
          ...rowTapStyles(!inactive && !state.saving),
        }),
        sx,
      )}
    >
      <SettingSwitchBlock {...props} disabled={inactive} ids={ids} state={state} inputRef={inputRef} />
    </Box>
  );
});

SettingToggle.displayName = 'SettingToggle';
