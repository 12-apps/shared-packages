import Box from '@mui/material/Box/index.js';
import { forwardRef, useRef } from 'react';

import { OnPageTheme } from '../../../provider/PageTheme';
import { useAsyncSwitch } from './SettingCard.hooks';
import { flatStyles, rowTapStyles, surfaceStyles, withCallerSx } from './SettingCard.styles';
import type { SettingToggleProps } from './SettingCard.types';
import { useSettingGroup } from './SettingGroup.context';
import { SettingSwitchBlock, useSettingSwitchIds } from './SettingSwitch';
import { useRowTap } from './SettingToggle.tap';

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
 * focus then moves to the switch, as after a tap on its label. A double-click
 * flips once and leaves focus on the switch, and a tap on the word it selected
 * flips again; only a drag that selects words is left alone
 * (`./SettingToggle.tap.ts`). No second click is dispatched, so an ancestor (a
 * router link, an analytics listener) sees the one click the person made. The row itself gets no role and no tab stop: the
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
  const tap = useRowTap({ inactive, inputRef, flip: () => void state.flip(!state.shown) });

  return (
    <OnPageTheme paper={card}>
      <Box
        component={card ? 'section' : 'div'}
        ref={ref}
        aria-labelledby={ids.titleId}
        aria-busy={state.saving || undefined}
        data-variant={variant}
        data-testid={dataTestId}
        className={className}
        onMouseDown={tap.onMouseDown}
        onClick={tap.onClick}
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
    </OnPageTheme>
  );
});

SettingToggle.displayName = 'SettingToggle';
