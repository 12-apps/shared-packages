import * as React from 'react';
import { Linking, Platform, Pressable, type GestureResponderEvent, type View } from 'react-native';

import type { BoxLinkProps, BoxLinkRouteProps } from './BoxLink.types.native';
import { useRouteLink } from './useRouteLink';
import { byWhatItHolds, type InlineLevel } from '../../../platform/inline-level';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { isRouterClick } from '../../navigation/Link/Link.helpers';
import { isBoxFlex } from '../Box/box-layout';
import type { RowReadable } from '../Box/row-fill.native';
import { deviceProps, useFixedElement } from '../fixed-element.native';

type PressableLinkProps = Omit<BoxLinkRouteProps, 'to' | 'replace' | 'state' | 'href'> & {
  linkRef: React.Ref<View>;
  /** Where it points; `undefined` goes nowhere. */
  address: string | undefined;
  /** Goes there, after the caller's own handlers. */
  go: (event: GestureResponderEvent) => void;
};

/** react-native-web renders a `View` with an `href` as an anchor; a device has no address to show. */
function anchorProps(href: string | undefined, target: string | undefined, rel: string | undefined): object {
  return Platform.OS === 'web' && href !== undefined ? { href, hrefAttrs: { target, rel } } : {};
}

/** The pressable both kinds of link draw. */
function PressableLink({ children, style: own, target, rel, underline, address, go, linkRef, ...props }: PressableLinkProps): React.JSX.Element {
  const { style, rest, common, inert } = useFixedElement(props);
  const { onClick, onPress, ...others } = rest;
  const { text } = useUiTheme().palette;
  const press = (event: GestureResponderEvent): void => {
    onClick?.(event);
    onPress?.(event);
    go(event);
  };
  return (
    <Pressable
      ref={linkRef}
      role="link"
      {...common}
      {...deviceProps(others)}
      {...anchorProps(inert ? undefined : address, target, rel)}
      disabled={inert}
      onPress={address === undefined ? undefined : press}
      style={[style, own]}
    >
      {renderTextChildren(children, { color: text.primary, textDecorationLine: underline === 'always' ? 'underline' : 'none' })}
    </Pressable>
  );
}

/** `to`: the bound navigator's. Under react-native-web a modified click, or another `target`, is the browser's. */
function RouteLink({ to, replace, state, href: _href, ...props }: BoxLinkRouteProps & { linkRef: React.Ref<View> }): React.JSX.Element {
  const { href, move } = useRouteLink({ to, replace, state });
  const elsewhere = Platform.OS === 'web' && Boolean(props.target) && props.target !== '_self';
  const go = (event: GestureResponderEvent): void => {
    if (!isRouterClick(event as object) || elsewhere) return;
    event.preventDefault();
    move();
  };
  return <PressableLink {...props} address={href} go={go} />;
}

/** `href`: the browser follows its own anchor; a device hands the address to the OS, whose refusal is swallowed. */
function openAddress(href: string | undefined, event: GestureResponderEvent): void {
  if (Platform.OS === 'web' || href === undefined || event.defaultPrevented) return;
  Linking.openURL(href).catch(() => undefined);
}

/**
 * The native `BoxLink`: a `Pressable` with the link role, laid out with
 * `Box`'s resolver and with no look of its own but a readable ink and the `underline` asked for. A press
 * goes to `to` through the bound navigator, or hands `href` to the OS.
 */
export const BoxLink: React.ForwardRefExoticComponent<BoxLinkProps & React.RefAttributes<View>> = React.forwardRef(
  (props: BoxLinkProps, ref: React.Ref<View>) => {
    if (props.to !== undefined) return <RouteLink {...props} linkRef={ref} />;
    const { href, to: _to, replace: _replace, state: _state, ...rest } = props;
    return <PressableLink {...rest} linkRef={ref} address={href} go={(event) => openAddress(href, event)} />;
  },
);

BoxLink.displayName = 'BoxLink';
(BoxLink as RowReadable).rowReadable = true;
// An inline `<a>` on the web, whose line is its content's, until a flex prop makes it a flex container, a block.
(BoxLink as InlineLevel).inlineLevel = (props) => !isBoxFlex(props) && byWhatItHolds(props);
