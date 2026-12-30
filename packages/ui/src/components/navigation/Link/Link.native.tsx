import * as React from 'react';
import { Platform, Text as RNText, type GestureResponderEvent, type TextStyle, type View } from 'react-native';

import { LINK_TEST_ID } from './Link.helpers';
import { useLinkAddress } from './Link.address';
import { isOpenable } from './Link.safe';
import type { LinkProps } from './Link.types.native';
import { OneLink } from './OneLink';
import { useMove } from './useMove.native';
import { byWhatItHolds, type InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { LinkSizeContext, useTextDrawnSize } from '../../../platform/text-size.native';
import { tooltipHint, type TooltipHold, type TooltipHoldRuled } from '../../../platform/tooltip-press';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { inkFor, wordOf } from '../../../tokens/ink-for';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { Button } from '../../form/Button/Button.native';

/** MUI's `Link` on `body1`: the primary ink, a line only when asked (a device has no hover to show one on). An underlined one takes the web's ink, held on a table row's tint. */
export function linkTextStyle(theme: UiTheme, disabled: boolean, underline = false): TextStyle {
  return {
    ...muiTypeStyle(theme, 'body1'),
    color: disabled ? theme.palette.text.disabled : inkFor(theme, { ...wordOf(theme.palette.primary), on: underline ? [theme.palette.action.hover] : [] }),
    textDecorationLine: underline ? 'underline' : 'none',
  };
}

/**
 * `minTapHeight` on a text link: the box grows above and below the line, and
 * the equal negative margin keeps what is around it where it was.
 */
export function linkTapStyle(theme: UiTheme, minTapHeight: number | undefined): TextStyle | null {
  if (minTapHeight === undefined) return null;
  const spare = Math.max(0, (minTapHeight - (muiTypeStyle(theme, 'body1').lineHeight ?? 0)) / 2);
  return { paddingVertical: spare, marginVertical: -spare };
}

/** Tells an `InlineText` inside the size it is in; it takes the link's colour from React Native's own nesting. */
function LinkWords({ look, children }: { look: TextStyle; children: React.ReactNode }): React.JSX.Element {
  const drawn = useTextDrawnSize(look.fontSize ?? 0, undefined, undefined);
  return <LinkSizeContext.Provider value={drawn}>{children}</LinkSizeContext.Provider>;
}

/** react-native-web renders a `Text` with an `href` as an anchor; a device has no address to show. */
function anchorProps(href: string | undefined): object {
  return Platform.OS === 'web' && href !== undefined ? { href } : {};
}

interface PressOptions extends Pick<LinkProps, 'replace' | 'state' | 'onClick'> {
  inert: boolean;
  external: boolean;
  needsRouter: boolean;
}

/** The press: `onClick`, then the move. */
function usePress(to: string, { inert, external, needsRouter, replace, state, onClick }: PressOptions) {
  const move = useMove({ external, needsRouter });
  return (event: GestureResponderEvent) => {
    if (inert) return;
    onClick?.(event);
    // react-native-web hands an anchor's click to the browser unless it is cancelled.
    (event as unknown as { preventDefault?: () => void }).preventDefault?.();
    move(to, external, { replace, state });
  };
}

/** Only a path of the app is the navigator's: an outside address is the system's, a refused one goes nowhere. */
const isNavigators = (to: string, external: boolean): boolean => !external && isOpenable(to);

function DrawnLink({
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
  wrapLabel,
  minTapHeight,
  fullWidth,
  underline,
  disabled = false,
  onClick,
  children,
  'aria-label': ariaLabel,
  drawn,
  ...ids
}: LinkProps & { drawn: React.RefObject<View | null> }): React.JSX.Element {
  const theme = useUiTheme();
  const needsRouter = isNavigators(to, external);
  const { inert, href } = useLinkAddress(to, { external, disabled, needsRouter });
  const testID = resolveTestId(ids, LINK_TEST_ID);
  const press = usePress(to, { inert, external, needsRouter, replace, state, onClick });
  const { onPressIn, onLongPress } = ids as TooltipHold;
  const hint = tooltipHint(ids);
  const look = linkTextStyle(theme, disabled, underline);

  if (appearance === 'button') {
    return (
      <Button
        ref={drawn}
        variant={variant}
        color={color}
        size={size}
        icon={icon}
        iconPosition={iconPosition}
        weight={weight}
        minTapHeight={minTapHeight}
        fullWidth={fullWidth}
        wrapLabel={wrapLabel}
        disabled={disabled}
        role="link"
        accessibilityHint={hint}
        {...(ariaLabel === undefined ? {} : { 'aria-label': ariaLabel })}
        onClick={press}
        onPressIn={onPressIn}
        onLongPress={onLongPress}
        testID={testID}
      >
        {children}
      </Button>
    );
  }

  return (
    <RNText
      ref={drawn}
      role="link"
      aria-label={ariaLabel}
      accessibilityHint={hint}
      aria-disabled={disabled || undefined}
      onPress={press}
      onPressIn={onPressIn}
      onLongPress={onLongPress}
      testID={testID}
      style={[look, linkTapStyle(theme, minTapHeight)]}
      {...anchorProps(href)}
    >
      <LinkWords look={look}>{children}</LinkWords>
    </RNText>
  );
}

/**
 * The native `Link`. A press moves through the navigator the host bound with
 * `NavigationProvider`; under react-native-web the text is also an anchor with
 * the bound `href`, so a browser can still open it elsewhere. `external` and
 * a refused `to` behave as on the web (`isOpenable`) and need no provider; an
 * `external` one calls no hook of the router either. A device has no address
 * bar to follow an in-app path, so with no provider that one throws.
 */
export function Link(props: LinkProps): React.JSX.Element {
  return <OneLink<View> external={props.external === true}>{(drawn) => <DrawnLink {...props} drawn={drawn} />}</OneLink>;
}

(Link as TooltipHoldRuled).takesTooltipHold = true;
// The web's text link is an inline box: one round a `Card` breaks the line as the `Card` does.
(Link as InlineLevel).inlineLevel = ({ appearance, children }) => appearance === 'button' || byWhatItHolds({ children });
