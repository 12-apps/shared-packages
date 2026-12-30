import * as React from 'react';
import { Text as RNText, View } from 'react-native';

import { bodyTextLook, dependentsLook, hintGlyphLook, hintLook, hintTextLook, surfaceLook } from './SettingCard.look.native';
import { partTestId } from './SettingCard.part-id';
import { useAsyncSwitch } from './SettingCard.save';
import { useTapTarget } from './SettingCard.tap.native';
import type { SettingGroupProps } from './SettingCard.types.native';
import { SettingGroupContext } from './SettingGroup.context';
import { SettingSwitchBlock, switchIsOwnStop } from './SettingSwitch.native';
import { Icon } from '../../../icons/Icon.native';
import { GridCellContext, useGridPlace } from '../../../platform/grid-place.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { onPage } from '../../../platform/on-page.native';
import { resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { type TakesTooltipPress, type TooltipPressRuled, tooltipHold, type TooltipHoldRuled } from '../../../platform/tooltip-press';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Box } from '../Box/Box.native';
import type { NoPressRuled } from '../../../platform/takes-no-press';

/**
 * The native `SettingGroup`: a main switch, and the settings that only mean
 * something while it is on. The web's contract is on `SettingGroup.tsx`.
 *
 * With the main switch off the dependent rows stay in place, dimmed, untouchable
 * and hidden from a screen reader, and `inactiveHint` says why. They light once
 * a turn-on is SAVED, and dim at once on a turn-off.
 */
export const SettingGroup = React.forwardRef<View, SettingGroupProps>(function SettingGroup(props, ref) {
  const { checked, onChange, copy, formatError, inactiveHint, children, disabled = false, style } = props;
  const theme = useUiTheme();
  const titleId = `${React.useId()}-title`;
  const state = useAsyncSwitch({ checked, onChange, formatError, fallback: copy.saveFailed });
  const active = checked && state.shown && !disabled;
  const context = React.useMemo(() => ({ inactive: !active }), [active]);
  const { controlRef, target } = useTapTarget(state, disabled);
  // Off, the title has nothing of its own to do: a `Tooltip` around the group is heard through it.
  const { tooltipPress } = props as SettingGroupProps & TakesTooltipPress;
  // The title and the switch each take their own touch.
  const hold = disabled ? undefined : tooltipHold(props);
  const titleTap = { ...target, props: { ...target.props, ...(hold ?? tooltipPress) } };
  const testId = resolveTestId(props);
  const place = useGridPlace(ref, { style });

  return onPage(
    <View ref={place.ref} role="region" aria-labelledby={titleId} testID={testId} style={[surfaceLook(theme), place.look]}>
      <SettingSwitchBlock {...props} disabled={disabled} state={state} titleId={titleId} testId={testId} controlRef={controlRef} titleTap={titleTap} hold={hold} />
      {active ? null : (
        <View testID={partTestId(testId, 'hint')} style={hintLook(theme)}>
          <Icon name="InfoOutlined" size="xs" color={theme.palette.text.secondary} style={hintGlyphLook} />
          <RNText style={hintTextLook(theme)}>{inactiveHint}</RNText>
        </View>
      )}
      <Box
        role="group"
        aria-labelledby={titleId}
        aria-hidden={!active}
        inert={!active}
        testID={partTestId(testId, 'dependents')}
        style={dependentsLook(theme, active)}
      >
        <SettingGroupContext.Provider value={context}>
          <GridCellContext.Provider value={place.inside}>{renderTextChildren(children, bodyTextLook(theme))}</GridCellContext.Provider>
        </SettingGroupContext.Provider>
      </Box>
    </View>,
  );
});

(SettingGroup as NoPressRuled<SettingGroupProps>).readsWhenOffAs = ({ checked }) => ({ role: 'switch', 'aria-checked': checked });
// No `visibleTextWith`: a save error is state the wrapper cannot see, so the insides stay read.
(SettingGroup as NoPressRuled<SettingGroupProps>).holdsOwnControlWith = switchIsOwnStop;
(SettingGroup as TooltipPressRuled).takesTooltipPressOff = true;
(SettingGroup as TooltipHoldRuled).takesTooltipHold = true;
(SettingGroup as InlineLevel).inlineLevel = false;
SettingGroup.displayName = 'SettingGroup';
