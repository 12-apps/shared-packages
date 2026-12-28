/**
 * The native `NotificationStatusNotice`: the web's notification status line,
 * on the native `Alert` and the native `Button`. The same contract: how loud
 * each status is (`NOTICE_VARIANT`), a polite status rather than an
 * interruption, one action for `disabled` (locked while `pending`), a
 * disclosure over numbered steps for `blocked`, nothing to press otherwise.
 * Every word is the host's.
 */
import * as React from 'react';
import { Text as RNText, type TextStyle, View, type ViewStyle } from 'react-native';

import { NOTICE_VARIANT } from './NotificationStatusNotice.helpers';
import {
  NOTICE_ACTION_GAP_UNITS,
  NOTICE_STEP_GAP_UNITS,
  NOTICE_STEPS_INDENT_UNITS,
} from './NotificationStatusNotice.metrics';
import type {
  BlockedNoticeProps,
  DisabledNoticeProps,
  NotificationStatusNoticeProps,
} from './NotificationStatusNotice.types.native';
import { webAria } from '../../../platform/aria';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { Alert } from '../../data-display/Alert/Alert.native';
import { alertLook } from '../../data-display/Alert/Alert.look.native';
import { MESSAGE_BUTTON } from '../../data-display/Alert/Alert.metrics';
import { Button } from '../../form/Button/Button.native';

const DEFAULT_TEST_ID = 'notification-status-notice';

/**
 * `data-status` on the root, as the web writes it. Through `dataSet`, which
 * react-native-web turns into `data-*` attributes and a device ignores; React
 * Native's `ViewProps` do not declare it, hence the spread.
 */
const statusData = (status: NotificationStatusNoticeProps['status']): object => ({ dataSet: { status } });

/**
 * The room a browser leaves between an `<ol>`'s number and its step: the
 * trailing space of the `"1. "` marker, at the step's 14px.
 */
const STEP_MARKER_GAP_PX = 4;

interface NoticeInk {
  /** The Alert's ink for this status: what the steps are set in. */
  ink: string;
  /** The hairline the web's Alert draws around a button in its message. */
  buttonEdge: ViewStyle;
}

/**
 * What the web inherits from the Alert around it. The steps are a `body2`
 * Typography that takes the Alert's colour, and every `.MuiButton-root` in the
 * message gains a 1px edge in the status hue, 4px further down. Native has no
 * inheritance and no descendant selector, so both are read off the same look.
 */
function useNoticeInk(status: NotificationStatusNoticeProps['status']): NoticeInk {
  const theme = useUiTheme();
  return React.useMemo(() => {
    const look = alertLook(theme, { variant: NOTICE_VARIANT[status], color: undefined, glow: false, pulse: false });
    return {
      ink: look.ink,
      buttonEdge: {
        marginTop: theme.spacing(MESSAGE_BUTTON.marginTopUnits),
        borderWidth: 1,
        borderColor: alpha(look.palette.main, MESSAGE_BUTTON.borderAlpha),
        // A web button is as wide as its label up to the message's width, then
        // its label wraps; a native one keeps its label's width unless capped,
        // and its `wrapLabel` breaks the label into lines at that cap.
        maxWidth: '100%',
      },
    };
  }, [theme, status]);
}

const stepTextStyle = (theme: UiTheme, ink: string): TextStyle => ({
  ...muiTypeStyle(theme, 'body2'),
  color: ink,
});

interface ActionProps<P> {
  props: P;
  testId: string;
  noticeInk: NoticeInk;
}

function EnableAction({ props, testId, noticeInk }: ActionProps<DisabledNoticeProps>): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={{ marginTop: theme.spacing(NOTICE_ACTION_GAP_UNITS), alignItems: 'flex-start' }}>
      <Button
        variant="solid"
        color="primary"
        size="sm"
        // `loading` also disables the button, so a second tap cannot ask twice.
        loading={props.pending}
        onClick={props.onEnable}
        dataTestId={`${testId}-enable`}
        style={noticeInk.buttonEdge}
        wrapLabel
      >
        {props.enableLabel}
      </Button>
    </View>
  );
}

/**
 * One step: the number in the indent, where a browser draws an `<ol>`'s
 * marker, and the step beside it. The number sits OUTSIDE the list item, as
 * the browser's `::marker` is outside its text: a screen reader reads the
 * item's position from the list, and the item reads as the step alone.
 */
function Step({ index, step, style, indent }: { index: number; step: string; style: TextStyle; indent: number }): React.JSX.Element {
  return (
    <View style={{ flexDirection: 'row' }}>
      <View aria-hidden style={{ position: 'absolute', right: '100%', width: indent, alignItems: 'flex-end' }}>
        <RNText style={[style, { paddingRight: STEP_MARKER_GAP_PX }]}>{`${index + 1}.`}</RNText>
      </View>
      <View role="listitem" style={{ flexShrink: 1 }}>
        <RNText style={style}>{step}</RNText>
      </View>
    </View>
  );
}

/**
 * The way back from a refusal: a disclosure over the steps, because the steps
 * are long and most readers of a blocked notice will not act on it right now.
 * A real button with `aria-expanded`, so a screen reader hears that it opens
 * something and whether it has.
 */
function BlockedSteps({ props, testId, noticeInk }: ActionProps<BlockedNoticeProps>): React.JSX.Element {
  const theme = useUiTheme();
  const [open, setOpen] = React.useState(props.defaultStepsOpen ?? false);
  const listId = React.useId();
  const indent = theme.spacing(NOTICE_STEPS_INDENT_UNITS);
  const gap = theme.spacing(NOTICE_STEP_GAP_UNITS);
  const text = stepTextStyle(theme, noticeInk.ink);

  return (
    <View style={{ marginTop: theme.spacing(NOTICE_ACTION_GAP_UNITS), alignItems: 'flex-start' }}>
      <Button
        variant="text"
        color="primary"
        size="sm"
        aria-expanded={open}
        {...webAria({ 'aria-controls': listId })}
        onClick={() => setOpen((was) => !was)}
        dataTestId={`${testId}-steps-toggle`}
        style={noticeInk.buttonEdge}
        wrapLabel
      >
        {props.stepsToggleLabel}
      </Button>
      <View
        role="list"
        nativeID={listId}
        testID={`${testId}-steps`}
        style={{
          display: open ? 'flex' : 'none',
          alignSelf: 'stretch',
          marginTop: gap,
          paddingLeft: indent,
          flexDirection: 'column',
          gap,
        }}
      >
        {props.steps.map((step, index) => (
          <Step key={`${index}-${step}`} index={index} step={step} style={text} indent={indent} />
        ))}
      </View>
    </View>
  );
}

function NoticeAction({ props, testId }: { props: NotificationStatusNoticeProps; testId: string }): React.JSX.Element | null {
  const noticeInk = useNoticeInk(props.status);
  if (props.status === 'disabled') return <EnableAction props={props} testId={testId} noticeInk={noticeInk} />;
  if (props.status === 'blocked') return <BlockedSteps props={props} testId={testId} noticeInk={noticeInk} />;
  return null;
}

/**
 * Tells a reader whether this device will notify them, and gives them the one
 * thing they can do about it: a tap that asks (`disabled`), the steps that
 * undo a refusal (`blocked`), or nothing when nothing can change (`enabled`,
 * `unavailable`).
 */
export const NotificationStatusNotice = React.forwardRef<View, NotificationStatusNoticeProps>((props, ref) => {
  const testId = props.dataTestId ?? DEFAULT_TEST_ID;

  return (
    <Alert
      ref={ref}
      variant={NOTICE_VARIANT[props.status]}
      title={props.title}
      description={props.description}
      // A status line, not an interruption: it must not cut across whatever
      // the screen reader is saying about the screen it sits on.
      announce="polite"
      showIcon
      testID={testId}
      {...statusData(props.status)}
      style={props.style}
    >
      <NoticeAction props={props} testId={testId} />
    </Alert>
  );
});

NotificationStatusNotice.displayName = 'NotificationStatusNotice';
// The web notice is an Alert, a block: it takes a line of its own.
(NotificationStatusNotice as InlineLevel).inlineLevel = false;
