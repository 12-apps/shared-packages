import * as React from 'react';
import { Pressable, type View } from 'react-native';

import { flatLook, surfaceLook } from './SettingCard.look.native';
import { useAsyncSwitch } from './SettingCard.save';
import { useTapTarget } from './SettingCard.tap.native';
import type { SettingToggleProps } from './SettingCard.types.native';
import { useSettingGroup } from './SettingGroup.context';
import { SettingSwitchBlock } from './SettingSwitch.native';
import { useGridPlace } from '../../../platform/grid-place.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { OnPageTheme, usePageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { NoPressRuled } from '../../../platform/takes-no-press';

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
  const around = useUiTheme();
  const page = usePageTheme();
  const group = useSettingGroup();
  const titleId = `${React.useId()}-title`;
  const state = useAsyncSwitch({ checked, onChange, formatError, fallback: copy.saveFailed });
  const inactive = disabled || group.inactive;
  const { controlRef, target } = useTapTarget(state, inactive);
  const testId = resolveTestId(props);
  const place = useGridPlace(ref, { style, fill: variant === 'card' });

  return (
    <OnPageTheme paper={variant === 'card'}>
      <Pressable
        ref={place.ref}
        {...target.props}
        testID={testId}
        style={[variant === 'card' ? surfaceLook(page) : flatLook(around), target.look, place.look]}
      >
        <SettingSwitchBlock {...props} disabled={inactive} state={state} titleId={titleId} testId={testId} controlRef={controlRef} />
      </Pressable>
    </OnPageTheme>
  );
});

(SettingToggle as NoPressRuled<SettingToggleProps>).readsWhenOffAs = ({ checked }) => ({ role: 'switch', 'aria-checked': checked });
(SettingToggle as InlineLevel).inlineLevel = false;
SettingToggle.displayName = 'SettingToggle';
