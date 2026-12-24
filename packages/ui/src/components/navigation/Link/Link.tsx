import MuiLink from '@mui/material/Link/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { useLinkAddress } from './Link.address';
import { isRouterClick, LINK_TEST_ID } from './Link.helpers';
import { EXTERNAL_ANCHOR } from './Link.safe';
import type { LinkProps } from './Link.types';
import { useExternalOpener, useNavigate } from './navigation-context';
import { resolveTestId } from '../../../platform/test-id';
import { roleAsText, wordInk } from '../../../tokens/palette-role';
import { rem } from '../../../tokens/relative';
import { Button } from '../../form/Button/Button';

interface RouterClickOptions {
  replace?: boolean;
  state?: unknown;
  disabled: boolean;
  external: boolean;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
}

/**
 * The anchor's click: a plain left click goes through the host's router (or,
 * `external`, the host's opener when it binds one); a modified one, `_blank`,
 * or an external link with no opener stays the browser's.
 */
function useRouterClick(to: LinkProps['to'], { replace, state, disabled, external, onClick }: RouterClickOptions) {
  const navigate = useNavigate();
  const openExternal = useExternalOpener();
  return (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (disabled) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
    if (!isRouterClick(event)) return;
    const move = external ? openExternal && (() => openExternal(to)) : event.currentTarget.target === '_blank' ? undefined : () => navigate(to, { replace, state });
    if (move === undefined) return;
    event.preventDefault();
    move();
  };
}

type ButtonLook = Pick<LinkProps, 'variant' | 'color' | 'size' | 'icon' | 'iconPosition' | 'weight' | 'children' | 'aria-label'>;

/** `appearance="button"`: the house `Button`, still an anchor with a real `href`. */
function LinkButton({
  href,
  target,
  rel,
  disabled,
  onClick,
  testId,
  variant = 'solid',
  color = 'primary',
  size = 'md',
  icon,
  iconPosition,
  weight,
  tapFloor,
  children,
  'aria-label': ariaLabel,
}: ButtonLook & { href?: string; target?: string; rel?: string; tapFloor: LinkProps['minTapHeight']; disabled: boolean; onClick: React.MouseEventHandler<HTMLAnchorElement>; testId?: string }): React.JSX.Element {
  return (
    <Button
      component="a"
      href={href}
      target={target}
      rel={rel}
      variant={variant}
      color={color}
      size={size}
      icon={icon}
      iconPosition={iconPosition}
      weight={weight}
      minTapHeight={tapFloor}
      disabled={disabled}
      aria-label={ariaLabel}
      onClick={onClick as React.MouseEventHandler<HTMLElement>}
      dataTestId={testId}
    >
      {children}
    </Button>
  );
}

/**
 * `minTapHeight` on a text link: padding above and below the words, up to the
 * floor. An inline box's padding never moves its line; where the link is laid
 * out as a block (a flex row's child) the equal negative margin gives the room
 * back. Measured from `1em`, which a font's own box is never shorter than.
 */
export const linkTapStyles =
  (minTapHeight: number) =>
  (theme: Theme): CSSObject => {
    const spare = `max(0px, (${rem(theme, minTapHeight)} - 1em) / 2)`;
    return { paddingBlock: spare, marginBlock: `calc(-1 * ${spare})` };
  };

const linkInk = (theme: Theme): CSSObject => ({ color: wordInk(theme, roleAsText(theme, theme.palette.primary)) });

/** What the anchor says of itself: its ink was picked for the page, and a disabled one keeps the ink of an off control. */
const ON_PAGE = { color: 'primary', 'data-on-ground': 'primary' } as const;
const OFF = { color: 'text.disabled', 'aria-disabled': true } as const;

/**
 * A link to a screen of the host, on the host's router (`NavigationProvider`).
 *
 * It is a real anchor with a real `href` — middle click, "open in a new tab",
 * copy link and the status bar all work — and a plain click is handed to the
 * router instead of reloading the page. `appearance="button"` paints the
 * house `Button` (still an anchor), for an action that moves to a screen.
 *
 * `external` opens an address outside the app instead: a new-tab anchor whose
 * plain click goes to the host's `openExternal` when it binds one. A `to` the
 * link may not open (`isOpenable`: a scheme or `//host` in the app,
 * `javascript:` anywhere) renders an inert link with no `href`.
 */
export function Link({
  to,
  external = false,
  replace,
  state,
  appearance = 'text',
  disabled = false,
  onClick,
  children,
  'aria-label': ariaLabel,
  ...rest
}: LinkProps): React.JSX.Element {
  const { variant, color, size, icon, iconPosition, weight, minTapHeight: tapFloor, ...ids } = rest;
  const { inert, href: target } = useLinkAddress(to, { external, disabled });
  const testId = resolveTestId(ids, LINK_TEST_ID);
  const handleClick = useRouterClick(to, { replace, state, disabled: inert, external, onClick });
  const newTab = external ? EXTERNAL_ANCHOR : {};

  if (appearance === 'button') {
    const look = { variant, color, size, icon, iconPosition, weight, children, 'aria-label': ariaLabel };
    return <LinkButton {...look} {...newTab} tapFloor={tapFloor} href={target} disabled={disabled} onClick={handleClick} testId={testId} />;
  }

  return (
    <MuiLink
      href={target}
      {...newTab}
      underline="hover"
      {...(disabled ? OFF : ON_PAGE)}
      aria-label={ariaLabel}
      onClick={handleClick}
      data-testid={testId}
      sx={[!disabled && linkInk, tapFloor !== undefined && linkTapStyles(tapFloor)]}
    >
      {children}
    </MuiLink>
  );
}
