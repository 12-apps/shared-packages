import * as React from 'react';
import { Linking, Platform, Text as RNText, type GestureResponderEvent, type TextStyle } from 'react-native';

import { LINK_TEST_ID } from './Link.helpers';
import { useLinkAddress } from './Link.address';
import type { LinkProps } from './Link.types.native';
import { useExternalOpener, useNavigate } from './navigation-context';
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

interface PressOptions extends Pick<LinkProps, 'replace' | 'state' | 'onClick'> {
  inert: boolean;
  external: boolean;
}

/**
 * The press: through the bound navigator, or, `external`, the host's opener
 * when it binds one, else the OS (a refusal is swallowed, never unhandled).
 */
function usePress(to: string, { inert, external, replace, state, onClick }: PressOptions) {
  const navigate = useNavigate();
  const openExternal = useExternalOpener();
  return (event: GestureResponderEvent) => {
    if (inert) return;
    onClick?.(event);
    // react-native-web hands an anchor's click to the browser unless it is cancelled.
    (event as unknown as { preventDefault?: () => void }).preventDefault?.();
    if (!external) navigate(to, { replace, state });
    else if (openExternal) openExternal(to);
    else Linking.openURL(to).catch(() => undefined);
  };
}

/**
 * The native `Link`. A press moves through the navigator the host bound with
 * `NavigationProvider`; under react-native-web the text is also an anchor with
 * the bound `href`, so a browser can still open it elsewhere. `external` and
 * a refused `to` behave as on the web (`isOpenable`).
 */
export function Link({
  to,
  external = false,
  replace,
  state,
  appearance = 'text',
  variant = 'solid',
  color = 'primary',
  size = 'md',
  icon,
  iconPosition,
  weight,
  minTapHeight,
  disabled = false,
  onClick,
  children,
  'aria-label': ariaLabel,
  ...ids
}: LinkProps): React.JSX.Element {
  const theme = useUiTheme();
  const { inert, href } = useLinkAddress(to, { external, disabled });
  const testID = resolveTestId(ids, LINK_TEST_ID);
  const press = usePress(to, { inert, external, replace, state, onClick });

  if (appearance === 'button') {
    return (
      <Button
        variant={variant}
        color={color}
        size={size}
        icon={icon}
        iconPosition={iconPosition}
        weight={weight}
        minTapHeight={minTapHeight}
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
      {...anchorProps(href)}
    >
      {children}
    </RNText>
  );
}
