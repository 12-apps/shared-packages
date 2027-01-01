import * as React from 'react';

import type { BoxLinkUnderline } from './BoxLink.base';
import type { BoxLinkProps, BoxLinkRouteProps } from './BoxLink.types';
import { useRouteLink } from './useRouteLink';
import { isRouterClick } from '../../navigation/Link/Link.helpers';
import { fixedElement } from '../fixed-element';
import { softLineSx } from '../soft-line-sx';

const DECORATION: Record<BoxLinkUnderline, object> = {
  none: { textDecoration: 'none' },
  hover: { textDecoration: 'none', '&:hover': { textDecoration: 'underline' } },
  always: { textDecoration: 'underline' },
  soft: softLineSx,
};

/** The `Box` as an `<a>`, its `underline` written ahead of the caller's `sx`, which still wins. */
function anchor({ underline, ...props }: BoxLinkProps, ref: React.Ref<HTMLAnchorElement>): React.JSX.Element {
  if (underline === undefined) return fixedElement('a', props, ref);
  const { sx } = props;
  return fixedElement('a', { ...props, sx: [DECORATION[underline], ...(Array.isArray(sx) ? sx : [sx ?? {}])] }, ref);
}

type RouteProps = BoxLinkRouteProps & { anchorRef: React.Ref<HTMLAnchorElement> };

/** `to`: a real `href`, whose plain left click is the router's; any other click, or another `target`, is the browser's. */
function RouteAnchor({ to, replace, state, onClick, anchorRef, ...props }: RouteProps): React.JSX.Element {
  const { href, move } = useRouteLink({ to, replace, state });
  const { target } = props;
  const click = (event: React.MouseEvent<HTMLAnchorElement>): void => {
    if (href === undefined) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
    if (!isRouterClick(event) || (target && target !== '_self')) return;
    event.preventDefault();
    move();
  };
  return anchor({ ...props, href, onClick: click }, anchorRef);
}

/**
 * The layout `Box` as an `<a>`: the browser's own anchor, with nothing reset
 * and no look added but the `underline` asked for. `to` moves through the host's router; `href` is a plain
 * link and needs none. For a link that looks like one, use `Link`.
 */
export const BoxLink: React.ForwardRefExoticComponent<BoxLinkProps & React.RefAttributes<HTMLAnchorElement>> = React.forwardRef(
  (props: BoxLinkProps, ref: React.Ref<HTMLAnchorElement>) =>
    props.to === undefined ? anchor(props, ref) : <RouteAnchor {...props} anchorRef={ref} />,
);

BoxLink.displayName = 'BoxLink';
