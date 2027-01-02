import * as React from 'react';
import { StyleSheet, Text as RNText, View, type TextStyle, type ViewStyle } from 'react-native';

import {
  ERROR_ICON_BOX,
  ERROR_ICON_BOX_OPACITY,
  ERROR_ICON_SIZE,
  ERROR_MESSAGE_LINE_HEIGHT,
  ERROR_MESSAGE_MAX_WIDTH,
  ERROR_STATE_GAP_UNITS,
  ERROR_STATE_MIN_HEIGHT,
  ERROR_STATE_PADDING_UNITS,
  ERROR_TEXT_GAP_UNITS,
  RETRY_BUTTON,
  RETRY_MARGIN_TOP_UNITS,
  RETRY_MIN_WIDTH,
  errorDisc,
  errorStatePalette,
} from './ErrorState.metrics';
import type { ErrorStateIconFrame, ErrorStateProps, ErrorStateSeverity } from './ErrorState.types.native';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { controlWord } from '../../../tokens/control-ink';
import { MUI_FONT_WEIGHT_MEDIUM, MUI_TYPE, muiTypeStyle } from '../../../tokens/mui-type';
import { roleWord } from '../../../tokens/role-paint';
import { mutedHere, wordHere } from '../../../tokens/words-on-fill';
import type { UiTheme } from '../../../tokens/theme';
import { Button } from '../../form/Button/Button.native';
import { EN_US_ERROR_STATE_LABELS } from '../../../copy/en-US.error-state';
import type { InlineLevel } from '../../../platform/inline-level';
import { renderTextChildren } from '../../../platform/text-children';

const makeTestId =
  (dataTestId?: string) =>
  (suffix: string): string =>
    dataTestId ? `${dataTestId}-${suffix}` : `error-state-${suffix}`;

/** MUI's `h6` as an `h3`, medium weight, in the body ink — what the web `Typography` renders. */
export function titleStyle(theme: UiTheme): TextStyle {
  return {
    ...muiTypeStyle(theme, 'h6'),
    fontWeight: `${MUI_FONT_WEIGHT_MEDIUM}`,
    color: wordHere(theme, 'primary'),
    textAlign: 'center',
  };
}

/** MUI's `body2` on a 1.6 line height, muted, wrapping at 400px. */
export function messageStyle(theme: UiTheme): TextStyle {
  return {
    ...muiTypeStyle(theme, 'body2'),
    lineHeight: MUI_TYPE.body2.fontSize * ERROR_MESSAGE_LINE_HEIGHT,
    color: mutedHere(theme),
    maxWidth: ERROR_MESSAGE_MAX_WIDTH,
    textAlign: 'center',
  };
}

const discOf = (theme: UiTheme, severity: ErrorStateSeverity): ReturnType<typeof errorDisc> => errorDisc(theme, errorStatePalette(theme, severity), theme.palette.text.primary);

/** The 80px disc behind the glyph ({@link errorDisc}). */
export function iconBoxStyle(theme: UiTheme, severity: ErrorStateSeverity): ViewStyle {
  return {
    width: ERROR_ICON_BOX,
    height: ERROR_ICON_BOX,
    borderRadius: ERROR_ICON_BOX / 2,
    backgroundColor: discOf(theme, severity).ground,
    opacity: ERROR_ICON_BOX_OPACITY,
    alignItems: 'center',
    justifyContent: 'center',
  };
}

/** The web retry is MUI's medium outlined button; the house `Button` is sized to it here. */
export function retryStyle(theme: UiTheme): ViewStyle {
  return {
    marginTop: theme.spacing(RETRY_MARGIN_TOP_UNITS),
    minWidth: RETRY_MIN_WIDTH,
    paddingVertical: RETRY_BUTTON.paddingVertical,
    paddingHorizontal: RETRY_BUTTON.paddingHorizontal,
    borderRadius: theme.radius.md,
  };
}

/** The glyph of the retry button, in the ink of its word. */
const retryInk = (theme: UiTheme, severity: ErrorStateSeverity): string => {
  const role = errorStatePalette(theme, severity);
  return controlWord(theme, [role.main, roleWord(role)]);
};

/** A text icon: the ink the web's icon inherits from the state's own text. */
const iconText = (theme: UiTheme): TextStyle => ({ color: wordHere(theme, 'primary') });

function ErrorIcon({
  severity,
  icon,
  iconFrame = 'disc',
  testId,
}: {
  severity: ErrorStateSeverity;
  icon?: React.ReactNode;
  iconFrame?: ErrorStateIconFrame;
  testId: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  if (iconFrame === 'none' && icon) {
    return (
      <View testID={testId} style={{ alignItems: 'center', justifyContent: 'center' }}>
        {renderTextChildren(icon, iconText(theme))}
      </View>
    );
  }
  const disc = discOf(theme, severity);
  const glyph = severity === 'error' ? 'ErrorOutline' : 'WarningAmber';
  return (
    <View testID={testId} style={iconBoxStyle(theme, severity)}>
      {icon ? renderTextChildren(icon, { color: disc.inherited }) : <Icon name={glyph} size={ERROR_ICON_SIZE} color={disc.glyph} />}
    </View>
  );
}

function ErrorText({
  title,
  message,
  titleId,
  testId,
}: {
  title?: string;
  message: string;
  titleId: string;
  testId: (suffix: string) => string;
}): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={[styles.text, { gap: theme.spacing(ERROR_TEXT_GAP_UNITS) }]}>
      {title ? (
        <RNText
          id={titleId}
          role="heading"
          {...webAria({ 'aria-level': 3 })}
          testID={testId('title')}
          style={titleStyle(theme)}
        >
          {title}
        </RNText>
      ) : null}
      <RNText id={`${titleId}-message`} testID={testId('message')} style={messageStyle(theme)}>
        {message}
      </RNText>
    </View>
  );
}

export const ErrorState: React.FC<ErrorStateProps> = React.memo(function ErrorState(props) {
  const {
    message,
    title,
    onRetry,
    retryLabel = EN_US_ERROR_STATE_LABELS.retry,
    retrying = false,
    severity = 'error',
    icon,
    iconFrame,
    style,
    ...others
  } = props;
  const theme = useUiTheme();
  const titleId = React.useId();
  const dataTestId = resolveTestId(others);
  const testId = makeTestId(dataTestId);
  const rest = withoutTestIdProps(others);

  return (
    <View
      role="alert"
      aria-labelledby={title ? titleId : undefined}
      {...webAria({ 'aria-describedby': `${titleId}-message` })}
      testID={dataTestId || 'error-state'}
      style={[
        styles.root,
        {
          padding: theme.spacing(ERROR_STATE_PADDING_UNITS),
          minHeight: ERROR_STATE_MIN_HEIGHT,
          gap: theme.spacing(ERROR_STATE_GAP_UNITS),
        },
        style,
      ]}
      {...rest}
    >
      <ErrorIcon severity={severity} icon={icon} iconFrame={iconFrame} testId={testId('icon')} />

      <ErrorText title={title} message={message} titleId={titleId} testId={testId} />

      {onRetry ? (
        <Button
          variant="outline"
          color={severity === 'error' ? 'danger' : 'warning'}
          size="sm"
          icon={<Icon name="Refresh" size={RETRY_BUTTON.iconSize} color={retryInk(theme, severity)} />}
          onClick={onRetry}
          loading={retrying}
          testID={testId('retry-button')}
          style={retryStyle(theme)}
        >
          {retryLabel}
        </Button>
      ) : null}
    </View>
  );
});

ErrorState.displayName = 'ErrorState';
(ErrorState as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    alignItems: 'center',
  },
});
