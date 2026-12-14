import MuiLink from '@mui/material/Link/index.js';
import * as React from 'react';

import { isRouterClick, LINK_TEST_ID } from './Link.helpers';
import type { LinkProps } from './Link.types';
import { useHref, useNavigate } from './navigation-context';
import { resolveTestId } from '../../../platform/test-id';
import { Button } from '../../form/Button/Button';

interface RouterClickOptions {
  replace?: boolean;
  state?: unknown;
  disabled: boolean;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
}

/** The anchor's click: a plain left click goes through the host's router; a modified one or `_blank` stays the browser's. */
function useRouterClick(to: LinkProps['to'], { replace, state, disabled, onClick }: RouterClickOptions) {
  const navigate = useNavigate();
  return (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (disabled) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
    if (!isRouterClick(event) || event.currentTarget.target === '_blank') return;
    event.preventDefault();
    navigate(to, { replace, state });
  };
}

type ButtonLook = Pick<LinkProps, 'variant' | 'color' | 'size' | 'icon' | 'iconPosition' | 'children' | 'aria-label'>;

/** `appearance="button"`: the house `Button`, still an anchor with a real `href`. */
function LinkButton({
  href,
  disabled,
  onClick,
  testId,
  variant = 'solid',
  color = 'primary',
  size = 'md',
  icon,
  iconPosition,
  children,
  'aria-label': ariaLabel,
}: ButtonLook & { href?: string; disabled: boolean; onClick: React.MouseEventHandler<HTMLAnchorElement>; testId?: string }): React.JSX.Element {
  return (
    <Button
      component="a"
      href={href}
      variant={variant}
      color={color}
      size={size}
      icon={icon}
      iconPosition={iconPosition}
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
 * A link to a screen of the host, on the host's router (`NavigationProvider`).
 *
 * It is a real anchor with a real `href` — middle click, "open in a new tab",
 * copy link and the status bar all work — and a plain click is handed to the
 * router instead of reloading the page. `appearance="button"` paints the
 * house `Button` (still an anchor), for an action that moves to a screen.
 */
export function Link({
  to,
  replace,
  state,
  appearance = 'text',
  disabled = false,
  onClick,
  children,
  'aria-label': ariaLabel,
  ...rest
}: LinkProps): React.JSX.Element {
  const { variant, color, size, icon, iconPosition, ...ids } = rest;
  const href = useHref(to);
  const testId = resolveTestId(ids, LINK_TEST_ID);
  const handleClick = useRouterClick(to, { replace, state, disabled, onClick });
  const target = disabled ? undefined : href;

  if (appearance === 'button') {
    const look = { variant, color, size, icon, iconPosition, children, 'aria-label': ariaLabel };
    return <LinkButton {...look} href={target} disabled={disabled} onClick={handleClick} testId={testId} />;
  }

  return (
    <MuiLink
      href={target}
      underline="hover"
      color={disabled ? 'text.disabled' : 'primary'}
      aria-disabled={disabled || undefined}
      aria-label={ariaLabel}
      onClick={handleClick}
      data-testid={testId}
    >
      {children}
    </MuiLink>
  );
}
