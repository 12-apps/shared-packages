import MuiLink from '@mui/material/Link/index.js';
import { useTheme, type CSSObject, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { useLinkAddress } from './Link.address';
import { isRouterClick, LINK_TEST_ID } from './Link.helpers';
import { EXTERNAL_ANCHOR } from './Link.safe';
import type { LinkProps } from './Link.types';
import { openerOf, useLinkBinding } from './navigation-context';
import { OneLink } from './OneLink';
import { resolveTestId } from '../../../platform/test-id';
import { alpha } from '../../../tokens/color';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { inkFor, type InkLayer, wordOf } from '../../../tokens/ink-for';
import { overlayAlpha } from '../../../tokens/raised-paper.core';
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
 * an external link with no opener, or any link with no router above it stays
 * the browser's.
 */
function useRouterClick(to: LinkProps['to'], { replace, state, disabled, external, onClick }: RouterClickOptions) {
  const binding = useLinkBinding('Link', { external, needsRouter: false });
  const navigate = binding.useNavigate();
  const openExternal = openerOf(binding);
  return (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (disabled) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
    if (!isRouterClick(event)) return;
    const move = external ? openExternal && (() => openExternal(to)) : event.currentTarget.target === '_blank' ? undefined : navigate && (() => navigate(to, { replace, state }));
    if (move === undefined) return;
    event.preventDefault();
    move();
  };
}

/** The `data-*` the caller marks the anchor with, but for the test id, which is resolved apart. */
const dataMarks = (rest: object): Record<string, unknown> =>
  Object.fromEntries(Object.entries(rest).filter(([name]) => name.startsWith('data-') && name !== 'data-testid'));

/** The anchor drawn, as text or as a button. */
type Drawn = React.RefObject<HTMLAnchorElement | null>;

type ButtonLook = Pick<LinkProps, 'variant' | 'color' | 'size' | 'icon' | 'iconPosition' | 'weight' | 'fullWidth' | 'children' | 'aria-label'>;

/** A label that wraps is centred on every line: a `<button>` does it by itself, an anchor has to be told. */
const LABEL_LINES: React.CSSProperties = { textAlign: 'center' };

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
  fullWidth,
  tapFloor,
  children,
  'aria-label': ariaLabel,
  marks,
  drawn,
}: ButtonLook & { drawn: Drawn; marks: Record<string, unknown>; href?: string; target?: string; rel?: string; tapFloor: LinkProps['minTapHeight']; disabled: boolean; onClick: React.MouseEventHandler<HTMLAnchorElement>; testId?: string }): React.JSX.Element {
  return (
    <Button
      {...marks}
      ref={drawn as React.Ref<never>}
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
      style={LABEL_LINES}
      fullWidth={fullWidth}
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

/** `underline`: the line in the words' own ink; MUI's is that ink at 0.4, too faint to be seen as a line. */
const RESTING_LINE: CSSObject = { textDecorationColor: 'currentcolor' };

/** The white MUI lays over a dark card or table (an elevation-1 paper), there or not: a link does not know which it is on. */
const PAPER_LIFT: InkLayer = [alpha(ABSOLUTE_INK.white, 0), alpha(ABSOLUTE_INK.white, overlayAlpha(1))];

/** An underlined link stands in rows a table tints under the mouse, so its ink holds on that tint too, lifted paper included. */
const rowGrounds = ({ palette }: Theme): InkLayer[] => [...(palette.mode === 'dark' ? [PAPER_LIFT] : []), palette.action.hover];

const linkInk = (theme: Theme, underline: boolean | undefined): string =>
  inkFor(theme, { ...wordOf(theme.palette.primary), on: underline ? rowGrounds(theme) : [] });

/** How a text link is drawn: its line, and the room `minTapHeight` gives it. */
const textLook = (underline: boolean | undefined, tapFloor: LinkProps['minTapHeight']) => ({
  underline: underline ? ('always' as const) : ('hover' as const),
  sx: [underline ? RESTING_LINE : {}, tapFloor === undefined ? {} : linkTapStyles(tapFloor)],
});

function DrawnLink({
  to,
  external = false,
  replace,
  state,
  appearance = 'text',
  disabled = false,
  onClick,
  children,
  'aria-label': ariaLabel,
  drawn,
  ...rest
}: LinkProps & { drawn: Drawn }): React.JSX.Element {
  const { variant, color, size, icon, iconPosition, weight, fullWidth, underline, minTapHeight: tapFloor, ...ids } = rest;
  const { inert, href: target } = useLinkAddress(to, { external, disabled, needsRouter: false });
  const testId = resolveTestId(ids, LINK_TEST_ID);
  const handleClick = useRouterClick(to, { replace, state, disabled: inert, external, onClick });
  const theme = useTheme();
  const newTab = external ? EXTERNAL_ANCHOR : {};

  if (appearance === 'button') {
    const look = { variant, color, size, icon, iconPosition, weight, fullWidth, children, 'aria-label': ariaLabel };
    return <LinkButton drawn={drawn} {...look} {...newTab} marks={dataMarks(ids)} tapFloor={tapFloor} href={target} disabled={disabled} onClick={handleClick} testId={testId} />;
  }

  return (
    <MuiLink
      ref={drawn}
      {...dataMarks(ids)}
      href={target}
      {...newTab}
      {...textLook(underline, tapFloor)}
      color={disabled ? 'text.disabled' : linkInk(theme, underline)}
      aria-disabled={disabled || undefined}
      aria-label={ariaLabel}
      onClick={handleClick}
      data-testid={testId}
    >
      {children}
    </MuiLink>
  );
}

/**
 * A link to a screen of the host, on the host's router (`NavigationProvider`).
 *
 * It is a real anchor with a real `href` — middle click, "open in a new tab",
 * copy link and the status bar all work — and a plain click is handed to the
 * router instead of reloading the page. `appearance="button"` paints the
 * house `Button` (still an anchor), for an action that moves to a screen.
 *
 * With no `NavigationProvider` above it (a page outside an app) it is a plain
 * anchor: its `href` is `to`, and every click is the browser's.
 *
 * `external` opens an address outside the app instead: a new-tab anchor whose
 * plain click goes to the host's `openExternal` when it binds one. It calls no
 * hook of the router, so it also works where the provider is above the router.
 * A `to` the link may not open (`isOpenable`: a scheme or `//host` in the app,
 * `javascript:` anywhere) renders an inert link with no `href`.
 */
export function Link(props: LinkProps): React.JSX.Element {
  return <OneLink<HTMLAnchorElement> external={props.external === true}>{(drawn) => <DrawnLink {...props} drawn={drawn} />}</OneLink>;
}
