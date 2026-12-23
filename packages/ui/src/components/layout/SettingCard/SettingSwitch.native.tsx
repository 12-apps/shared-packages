import * as React from 'react';
import { ActivityIndicator, Pressable, Text as RNText, View, type ViewStyle } from 'react-native';

import {
  SWITCH_SLOP,
  controlLook,
  descriptionLook,
  errorLook,
  headerLook,
  settingSwitchInternals,
  titleBoxLook,
  titleLook,
  titleRowLook,
  titleSlop,
} from './SettingCard.look.native';
import { SETTING_CARD } from './SettingCard.metrics';
import { partTestId } from './SettingCard.part-id';
import type { useAsyncSwitch } from './SettingCard.save';
import type { TapTarget } from './SettingCard.tap.native';
import type { SettingToggleProps } from './SettingCard.types.native';
import { inkedIcon } from '../../../icons/inked-icon.native';
import { webAria, webClick, webRole } from '../../../platform/aria';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';
import { SwitchInternalsContext } from '../../form/Switch/Switch.internal.native';
import { Switch } from '../../form/Switch/Switch.native';

type SettingSwitchState = ReturnType<typeof useAsyncSwitch>;

export interface SettingSwitchBlockProps
  extends Pick<SettingToggleProps, 'title' | 'titleAction' | 'icon' | 'summary' | 'copy' | 'color'> {
  disabled: boolean;
  state: SettingSwitchState;
  /** Names the title for the region that is labelled by it. */
  titleId: string;
  testId: string | undefined;
  controlRef: React.Ref<View>;
  /** Makes the title a tap target, on a surface that is not one itself. */
  titleTap?: TapTarget;
}

/**
 * Words the switch already says as its name or its hint. A device's screen
 * reader is not to stop on them a second time; the web renderer keeps them in
 * the tree, as the web's `<label>` and description are.
 */
const SAID_BY_THE_SWITCH = { accessible: false, importantForAccessibility: 'no' } as const;

/** Keeps a touch on `titleAction` its own, even one a disabled control there does not take. */
const OWN_TOUCH = {
  onStartShouldSetResponder: () => true,
  ...webClick((event: { stopPropagation: () => void }) => event.stopPropagation()),
};

function SettingTitle(props: SettingSwitchBlockProps & { theme: UiTheme }): React.JSX.Element {
  const { title, titleTap, theme, titleId, testId } = props;
  const words = (
    <RNText
      {...SAID_BY_THE_SWITCH}
      id={titleId}
      testID={partTestId(testId, 'title')}
      style={titleTap ? titleLook(theme) : [titleLook(theme), titleBoxLook]}
    >
      {title}
    </RNText>
  );
  if (!titleTap) return words;
  return (
    <Pressable {...titleTap.props} hitSlop={titleSlop(theme)} style={[titleBoxLook, titleTap.look]}>
      {words}
    </Pressable>
  );
}

/** The switch itself, with the spinner beside it while a flip is saving. */
function SettingControl(props: SettingSwitchBlockProps & { theme: UiTheme; describedBy: string }): React.JSX.Element {
  const { title, summary, color, disabled, state, theme, testId, describedBy, controlRef } = props;
  const { shown, saving, error, flip } = state;
  const { focused, handlers } = useFocusRing();
  const internals = React.useMemo(
    () => ({ ...settingSwitchInternals(theme, focused), controlRef }),
    [theme, focused, controlRef],
  );
  const hint = [plainText(summary), error].filter(Boolean).join(' ');
  return (
    <View style={controlLook(theme)}>
      {saving ? (
        <View aria-hidden testID={partTestId(testId, 'saving')}>
          <ActivityIndicator size={SETTING_CARD.spinnerSize} color={theme.palette.text.primary} />
        </View>
      ) : null}
      <SwitchInternalsContext.Provider value={internals}>
        <Switch
          role="switch"
          aria-label={title}
          aria-busy={saving}
          accessibilityHint={hint || undefined}
          {...webAria({ 'aria-describedby': describedBy || undefined })}
          {...(color ? { color } : {})}
          {...handlers}
          hitSlop={SWITCH_SLOP}
          checked={shown}
          disabled={disabled}
          // The space bar reaches a disabled `Switch` too, so the guard is here.
          onChange={(_event, next) => (disabled ? undefined : void flip(next))}
          testID={partTestId(testId, 'switch')}
        />
      </SwitchInternalsContext.Provider>
    </View>
  );
}

/** Text the switch reads out as its hint, or a node that stays readable on its own. */
function SettingSummary({ id, summary, theme, testId }: {
  id: string;
  summary: React.ReactNode;
  theme: UiTheme;
  testId: string | undefined;
}): React.JSX.Element {
  const words = plainText(summary);
  const testID = partTestId(testId, 'summary');
  if (words === null) return <View id={id} testID={testID}>{renderTextChildren(summary, descriptionLook(theme))}</View>;
  return <RNText {...SAID_BY_THE_SWITCH} id={id} testID={testID} style={descriptionLook(theme)}>{words}</RNText>;
}

/**
 * The title, the switch, its explanation and the failure line: what a toggle
 * and a group share, minus the surface each draws around it.
 *
 * The switch is the one control a screen reader meets. It carries the title as
 * its name and says `aria-busy` while a flip saves instead of being disabled,
 * which would drop keyboard focus; `useAsyncSwitch` ignores a second flip.
 */
export function SettingSwitchBlock(props: SettingSwitchBlockProps): React.JSX.Element {
  const { titleAction, icon, summary, copy, state, testId } = props;
  const theme = useUiTheme();
  const base = React.useId();
  const summaryId = `${base}-summary`;
  const errorId = `${base}-error`;
  const describedBy = [summary == null ? null : summaryId, state.error ? errorId : null].filter(Boolean).join(' ');

  return (
    <>
      <View style={headerLook}>
        {icon ? <View aria-hidden>{inkedIcon(icon, theme.palette.text.secondary)}</View> : null}
        <View style={titleRowLook(theme)}>
          <SettingTitle {...props} theme={theme} />
          {titleAction ? <View {...OWN_TOUCH}>{titleAction}</View> : null}
        </View>
        <SettingControl {...props} theme={theme} describedBy={describedBy} />
      </View>
      {summary == null ? null : <SettingSummary id={summaryId} summary={summary} theme={theme} testId={testId} />}
      {state.error ? (
        <RNText id={errorId} role="alert" accessibilityLiveRegion="assertive" testID={partTestId(testId, 'error')} style={errorLook(theme)}>
          {state.error}
        </RNText>
      ) : null}
      <View {...webRole('status')} aria-live="polite" style={LIVE_REGION}>
        <VisuallyHidden>{state.saving ? copy.saving : ''}</VisuallyHidden>
      </View>
    </>
  );
}

/** Out of the flow, so the column's gap leaves no room for it, and one point big: Android skips an empty view. */
const LIVE_REGION: ViewStyle = { position: 'absolute', width: 1, height: 1 };
