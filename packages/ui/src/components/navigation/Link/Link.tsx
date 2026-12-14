import MuiLink from '@mui/material/Link/index.js';
import * as React from 'react';

import { isRouterClick, LINK_TEST_ID } from './Link.helpers';
import type { LinkProps } from './Link.types';
import { useHref, useNavigate } from './navigation-context';
import { resolveTestId } from '../../../platform/test-id';
import { Button } from '../../form/Button/Button';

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
  const navigate = useNavigate();
  const href = useHref(to);
  const testId = resolveTestId(ids, LINK_TEST_ID);

  const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (disabled) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
    if (!isRouterClick(event) || event.currentTarget.target === '_blank') return;
    event.preventDefault();
    navigate(to, { replace, state });
  };

  if (appearance === 'button') {
    return (
      <Button
        component="a"
        href={disabled ? undefined : href}
        variant={variant}
        color={color}
        size={size}
        icon={icon}
        iconPosition={iconPosition}
        disabled={disabled}
        aria-label={ariaLabel}
        onClick={handleClick as React.MouseEventHandler<HTMLElement>}
        dataTestId={testId}
      >
        {children}
      </Button>
    );
  }

  return (
    <MuiLink
      href={disabled ? undefined : href}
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
