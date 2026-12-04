import Box from '@mui/material/Box/index.js';
import type { MouseEvent } from 'react';
import { forwardRef, useRef } from 'react';

import { useAsyncSwitch } from './SettingCard.hooks';
import { flatStyles, rowTapStyles, surfaceStyles, withCallerSx } from './SettingCard.styles';
import type { SettingToggleProps } from './SettingCard.types';
import { useSettingGroup } from './SettingGroup.context';
import { SettingSwitchBlock, useSettingSwitchIds } from './SettingSwitch';

/**
 * What handles its own tap inside a toggle's row: the switch and its label
 * (forwarding those again would flip twice) and any control a host put there —
 * a link, a button, a menu.
 */
const OWN_TAP =
  'label, input, select, textarea, button, summary, a[href], [contenteditable="true"], ' +
  '[role="button"], [role="link"], [role="menuitem"], [role="option"], [role="tab"], ' +
  '[role="checkbox"], [role="switch"], [tabindex]:not([tabindex="-1"])';

/**
 * Whether a click on the row is a tap on the setting itself (FUT-6181): not a
 * click a host control already answered, not one bubbled through a portal (a
 * menu's backdrop is outside the row in the DOM), and not the end of selecting
 * the words to copy them.
 */
const isRowTap = (event: MouseEvent<HTMLElement>): boolean => {
  if (event.defaultPrevented) return false;
  const row = event.currentTarget;
  const target = event.target;
  if (!(target instanceof Element) || !row.contains(target)) return false;
  const control = target.closest(OWN_TAP);
  if (control && row.contains(control)) return false;
  const selection = row.ownerDocument.getSelection();
  return !(selection && !selection.isCollapsed && row.contains(selection.anchorNode));
};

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
 * answers is forwarded to the switch's input as a click, so it takes exactly
 * the switch's path — ignored while disabled or saving. The row itself gets no
 * role and no tab stop: the switch stays the one control a keyboard or screen
 * reader meets.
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
        if (!inactive && isRowTap(event)) inputRef.current?.click();
      }}
      sx={withCallerSx(
        (theme) => ({ ...(card ? surfaceStyles(theme, false) : flatStyles(theme)), ...rowTapStyles(!inactive) }),
        sx,
      )}
    >
      <SettingSwitchBlock {...props} disabled={inactive} ids={ids} state={state} inputRef={inputRef} />
    </Box>
  );
});

SettingToggle.displayName = 'SettingToggle';
