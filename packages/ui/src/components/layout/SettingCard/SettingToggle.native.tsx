import * as React from 'react';
import { Pressable, type View } from 'react-native';

import { flatLook, surfaceLook } from './SettingCard.look.native';
import { useAsyncSwitch } from './SettingCard.save';
import { useTapTarget } from './SettingCard.tap.native';
import type { SettingToggleProps } from './SettingCard.types.native';
import { useSettingGroup } from './SettingGroup.context';
import { useGridPlace } from './SettingGrid.context.native';
import { SettingSwitchBlock } from './SettingSwitch.native';
import type { InlineLevel } from '../../../platform/inline-level';
import type { HintRuled } from '../../../platform/own-hint';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { textContent } from '../../../platform/text-children';
import { type TakesTooltipPress, type TooltipPressRuled, tooltipHold, type TooltipHoldRuled } from '../../../platform/tooltip-press';

/**
 * The native `SettingToggle`: one switch, whose flip saves at once. The web's
 * contract is on `SettingToggle.tsx`; this keeps it.
 *
 * The whole row is the tap target, and is no control of its own: it has no role
 * and no stop, so a keyboard or a screen reader meets the switch and nothing
 * else. The row is never `disabled`, which would announce it; it does nothing.
 */
export const SettingToggle = React.forwardRef<View, SettingToggleProps>(function SettingToggle(props, ref) {
  const { checked, onChange, copy, formatError, disabled = false, variant = 'card', style } = props;
  const theme = useUiTheme();
  const group = useSettingGroup();
  const titleId = `${React.useId()}-title`;
  const state = useAsyncSwitch({ checked, onChange, formatError, fallback: copy.saveFailed });
  const inactive = disabled || group.inactive;
  const { controlRef, target } = useTapTarget(state, inactive);
  // Off, the row has nothing of its own to do: a `Tooltip` around it is heard through it.
  const { tooltipPress } = props as SettingToggleProps & TakesTooltipPress;
  const testId = resolveTestId(props);
  const place = useGridPlace(ref, { fill: variant === 'card' });
  // The row and the switch each take their own touch.
  const hold = inactive ? undefined : tooltipHold(props);

  return (
    <Pressable
      ref={place.ref}
      {...target.props}
      {...(hold ?? tooltipPress)}
      testID={testId}
      style={[variant === 'card' ? surfaceLook(theme) : flatLook(theme), place.look, target.look, style]}
    >
      <SettingSwitchBlock {...props} disabled={inactive} state={state} titleId={titleId} testId={testId} controlRef={controlRef} hold={hold} />
    </Pressable>
  );
});

(SettingToggle as NoPressRuled<SettingToggleProps>).readsWhenOffAs = ({ checked }) => ({ role: 'switch', 'aria-checked': checked });
(SettingToggle as NoPressRuled<SettingToggleProps>).visibleTextWith = ({ title }) => title;
(SettingToggle as NoPressRuled<SettingToggleProps>).holdsOwnControlWith = ({ titleAction }) => Boolean(titleAction);
(SettingToggle as HintRuled<SettingToggleProps>).describingTextWith = ({ summary }) => textContent(summary) || undefined;
(SettingToggle as TooltipPressRuled).takesTooltipPressOff = true;
(SettingToggle as TooltipHoldRuled).takesTooltipHold = true;
(SettingToggle as InlineLevel).inlineLevel = false;
SettingToggle.displayName = 'SettingToggle';
