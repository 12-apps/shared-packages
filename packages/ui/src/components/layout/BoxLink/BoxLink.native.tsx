import * as React from 'react';
import { Linking, Platform, Pressable, type GestureResponderEvent, type TextStyle, type View } from 'react-native';

import type { BoxLinkProps, BoxLinkRouteProps } from './BoxLink.types.native';
import { useRouteLink } from './useRouteLink';
import { byWhatItHolds, type InlineLevel } from '../../../platform/inline-level';
import { useInheritedType } from '../../../platform/notice-type.native';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { isRouterClick } from '../../navigation/Link/Link.helpers';
import { sharesLine } from '../Box/box-inline';
import type { RowReadable } from '../Box/row-fill.native';
import { deviceProps, useFixedElement } from '../fixed-element.native';
import { InheritedWords, softLineStyle, wordsTapRoom } from '../inherited-words.native';
import { type TooltipHoldRuled } from '../../../platform/tooltip-press';

type PressableLinkProps = Omit<BoxLinkRouteProps, 'to' | 'replace' | 'state' | 'href'> & {
  linkRef: React.Ref<View>;
  /** Where it points; `undefined` goes nowhere. */
  address: string | undefined;
  /** Goes there, after the caller's own handlers; `undefined` for a `to` that may not be opened, whose press runs none of them. */
  go: ((event: GestureResponderEvent) => void) | undefined;
};

/**
 * react-native-web renders a `View` with an `href` as an anchor. With none it is no tab stop, as an anchor with no
 * `href` is not: Enter does not press it there. A device has no address to show.
 */
function anchorProps(href: string | undefined, target: string | undefined, rel: string | undefined): object {
  if (Platform.OS !== 'web') return {};
  return href === undefined ? { tabIndex: -1 } : { href, hrefAttrs: { target, rel } };
}

/** The line asked for; a device has no pointer, so `hover` draws none. */
function lineOf(theme: UiTheme, underline: BoxLinkProps['underline']): TextStyle {
  if (underline === 'soft') return softLineStyle(theme);
  return { textDecorationLine: underline === 'always' ? 'underline' : 'none' };
}

/** The pressable both kinds of link draw. */
function PressableLink({ children, style: own, target, rel, underline, color, address, go, linkRef, ...props }: PressableLinkProps): React.JSX.Element {
  const { style, rest, common, inert } = useFixedElement(props);
  const { onClick, onPress, ...others } = rest;
  const theme = useUiTheme();
  const type = useInheritedType(theme);
  const line = lineOf(theme, underline);
  const inherits = color === 'inherit';
  const press = (event: GestureResponderEvent): void => {
    onClick?.(event);
    onPress?.(event);
    go?.(event);
  };
  return (
    <Pressable
      ref={linkRef}
      role="link"
      {...common}
      {...deviceProps(others)}
      {...anchorProps(inert ? undefined : address, target, rel)}
      disabled={inert}
      onPress={go === undefined ? undefined : press}
      style={inherits ? [wordsTapRoom(type), style, own] : [style, own]}
    >
      {inherits ? (
        <InheritedWords type={type} line={line}>
          {children}
        </InheritedWords>
      ) : (
        renderTextChildren(children, { color: theme.palette.text.primary, ...line })
      )}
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
  return <PressableLink {...props} address={href} go={href === undefined ? undefined : go} />;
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
(BoxLink as TooltipHoldRuled).takesTooltipHold = true;
(BoxLink as TooltipHoldRuled<BoxLinkProps>).drawsNoControlWith = ({ to, href }) => to === undefined && href === undefined;
(BoxLink as RowReadable).rowReadable = true;
// An inline `<a>` on the web, whose line is its content's, until its props lay it out as something else.
(BoxLink as InlineLevel).inlineLevel = (props) =>
  sharesLine({ ...props, display: props.display === 'inline' ? undefined : props.display }, byWhatItHolds(props));
