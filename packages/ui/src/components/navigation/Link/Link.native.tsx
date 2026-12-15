import * as React from 'react';
import { Platform, Text as RNText, type GestureResponderEvent, type TextStyle } from 'react-native';

import { LINK_TEST_ID } from './Link.helpers';
import type { LinkProps } from './Link.types.native';
import { useHref, useNavigate } from './navigation-context';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { Button } from '../../form/Button/Button.native';

/** MUI's `Link` on `body1`: the primary ink, no underline (a device has no hover to show one on). */
export function linkTextStyle(theme: UiTheme, disabled: boolean): TextStyle {
  return {
    ...muiTypeStyle(theme, 'body1'),
    color: disabled ? theme.palette.text.disabled : theme.palette.primary.main,
    textDecorationLine: 'none',
  };
}

/** react-native-web renders a `Text` with an `href` as an anchor; a device has no address to show. */
function anchorProps(href: string | undefined): object {
  return Platform.OS === 'web' && href !== undefined ? { href } : {};
}

/**
 * The native `Link`. A press moves through the navigator the host bound with
 * `NavigationProvider`; under react-native-web the text is also an anchor with
 * the bound `href`, so a browser can still open it elsewhere.
 */
export function Link({
  to,
  replace,
  state,
  appearance = 'text',
  variant = 'solid',
  color = 'primary',
  size = 'md',
  icon,
  iconPosition,
  disabled = false,
  onClick,
  children,
  'aria-label': ariaLabel,
  ...ids
}: LinkProps): React.JSX.Element {
  const theme = useUiTheme();
  const navigate = useNavigate();
  const href = useHref(to);
  const testID = resolveTestId(ids, LINK_TEST_ID);

  const press = (event: GestureResponderEvent) => {
    if (disabled) return;
    onClick?.(event);
    // react-native-web hands an anchor's click to the browser unless it is cancelled.
    (event as unknown as { preventDefault?: () => void }).preventDefault?.();
    navigate(to, { replace, state });
  };

  if (appearance === 'button') {
    return (
      <Button
        variant={variant}
        color={color}
        size={size}
        icon={icon}
        iconPosition={iconPosition}
        disabled={disabled}
        role="link"
        {...(ariaLabel === undefined ? {} : { 'aria-label': ariaLabel })}
        onClick={press}
        testID={testID}
      >
        {children}
      </Button>
    );
  }

  return (
    <RNText
      role="link"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      onPress={press}
      testID={testID}
      style={linkTextStyle(theme, disabled)}
      {...anchorProps(disabled ? undefined : href)}
    >
      {children}
    </RNText>
  );
}
