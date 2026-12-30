import type * as React from 'react';

import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import type { ButtonVariant, ButtonWeight } from '../../form/Button/Button.base';

/**
 * THE ROUTER PORT, AND THE LINK BOTH RENDERERS DRAW.
 *
 * A screen never imports its host's router: it reads the address and moves
 * through these hooks and `Link`, and the host binds them once, at its root,
 * with `NavigationProvider`. On the web that is react-router (whose own
 * `useNavigate`, `useLocation`, `useParams`, `useHref` and `useNavigationType`
 * already have these shapes, so the binding is the functions themselves); on a
 * device it is whichever navigator the app mounts.
 *
 * This file imports no MUI and no react-native: it is in both declaration
 * outputs.
 */

/** Where a screen is: the path, and the query and hash as the address bar spells them (`?a=1`, `#x`). */
export interface NavigationLocation {
  readonly pathname: string;
  readonly search: string;
  readonly hash: string;
  /**
   * Names this history entry, and stays the same while the entry does (a
   * reload included, on the web). react-router's location carries one. A
   * binding may leave it out: `useLocation()` then reads `"default"`, the key
   * react-router gives the first entry of a session.
   */
  readonly key?: string;
  /**
   * The host state this entry was moved to with (`navigate(to, { state })`,
   * `<Link state>`). react-router's location carries it, `null` when the move
   * gave none. A binding may leave it out: it then reads `undefined`.
   */
  readonly state?: unknown;
}

/** How the screen got to the current entry: a push, a replace, or a move through history (Back, Forward, the first entry). */
export type NavigationType = 'PUSH' | 'REPLACE' | 'POP';

export interface NavigateOptions {
  /** Replace the current entry instead of pushing one (Back skips it). */
  readonly replace?: boolean;
  /** Host state carried with the move (react-router's `state`). */
  readonly state?: unknown;
  /**
   * Keep the scroll position after the move, for a host that otherwise resets
   * it (react-router's `preventScrollReset`). A host that resets nothing may
   * ignore it.
   */
  readonly preventScrollReset?: boolean;
}

/**
 * Where to go, in parts, as react-router's object form: each part may be left
 * out, and `search` and `hash` may come with or without their `?` and `#`.
 * With no `pathname` the move stays on the current path, and a `search` or
 * `hash` left out or empty is cleared.
 */
export interface NavigateTarget {
  readonly pathname?: string;
  readonly search?: string;
  readonly hash?: string;
}

/**
 * Moves to `to`, a path relative to the host's base (`/loja/x/config`), or by
 * a history delta (`-1`). Two call signatures, as react-router's own
 * `NavigateFunction` has, so a host's `useNavigate` is assignable to it under
 * `strictFunctionTypes`.
 */
export interface NavigateFunction {
  (to: string, options?: NavigateOptions): void;
  (delta: number): void;
}

/**
 * What `useNavigate()` gives a screen: the host's `NavigateFunction`, which
 * also takes a `NavigateTarget`. The port turns the target into a path string
 * first, so a host implements `NavigateFunction` only.
 */
export interface PortNavigateFunction extends NavigateFunction {
  (to: string | NavigateTarget, options?: NavigateOptions): void;
}

/**
 * What the host binds. Each member is a HOOK, called the same number of times
 * on every render of whatever reads it, so a host passes its router's own
 * hooks unchanged:
 *
 *   import { useHref, useLocation, useNavigate, useParams } from 'react-router-dom';
 *   const ROUTER = { useNavigate, useLocation, useParams, useHref };
 *   <NavigationProvider binding={ROUTER}>…</NavigationProvider>
 *
 * The binding must be a stable object (a module constant): swapping it
 * between renders would change which hooks run.
 */
export interface NavigationBinding {
  useNavigate(): NavigateFunction;
  useLocation(): NavigationLocation;
  /** The current route's named segments (`:tenantSlug`); a param the route lacks is `undefined`. */
  useParams(): Readonly<Record<string, string | undefined>>;
  /**
   * The address `to` resolves to, base path included: the anchor's `href` on
   * the web, so a middle click or "open in a new tab" lands where a plain
   * click navigates. Optional: without it the `href` is `to` as given.
   */
  useHref?(to: string): string;
  /**
   * Opens an address outside the app (`<Link external>`), in the machine's
   * browser. NOT a hook: a plain method, called on the binding itself, so a
   * host class whose method reads `this` keeps working. Optional: without it
   * the web lets the browser open the anchor in a new tab, and a device hands
   * the address to the OS.
   */
  openExternal?(url: string): void;
  /**
   * How the screen got to the current entry. A hook, as react-router's own
   * `useNavigationType`. Optional: without it every entry reads `'POP'`, the
   * value react-router gives the first entry.
   */
  useNavigationType?(): NavigationType;
}

/** The look of a `Link`: inline text, or the house button. */
export type LinkAppearance = 'text' | 'button';

/** The contract both renderers honour. */
export interface LinkBaseProps {
  /** The target, as the host's router spells it. */
  to: string;
  /**
   * An address outside the app (`https://…`, `mailto:…`): it opens through the
   * binding's `openExternal`, or else the browser's new tab or the OS, never
   * through the router. Without it `to` must be a path in the app; anything
   * else (a scheme, `//host`) renders the link inert, with no `href`.
   */
  external?: boolean;
  /** Replace the current history entry instead of pushing one. */
  replace?: boolean;
  /** Host state carried with the move. */
  state?: unknown;
  /** `text` (default) is an inline link; `button` draws the house `Button`. */
  appearance?: LinkAppearance;
  /** `appearance="button"` only: the button's variant, colour, size and icon. */
  variant?: ButtonVariant;
  color?: ColorValue;
  size?: SizeValue;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  /** `appearance="button"` only: the label's weight (`bold` is the theme's bold), as `Button`'s. */
  weight?: ButtonWeight;
  /**
   * A floor under the height a finger can press, in design px (`40`). With
   * `appearance="button"` it is `Button`'s. On a text link only the anchor's
   * box grows, above and below the words: the text, its line and what stands
   * around it do not move, so leave the room where another control is near.
   */
  minTapHeight?: number;
  /**
   * A text link under a line at rest, not only under the pointer, for one that
   * no sentence tells apart (a word alone in a table's cell).
   */
  underline?: boolean;
  /** `appearance="button"` only: the button fills the room across its container, as `Button`'s. */
  fullWidth?: boolean;
  /**
   * `appearance="button"` only: a label that does not fit breaks onto more
   * lines, as `Button`'s. The web label already does, so it changes nothing
   * there; on native it is otherwise one line ending in an ellipsis. The button
   * needs a width to wrap in (`fullWidth`, or a parent that caps it).
   */
  wrapLabel?: boolean;
  /** A disabled link is drawn muted and goes nowhere. */
  disabled?: boolean;
  /** Accessible name when the children are not text (an icon). */
  'aria-label'?: string;
  children?: React.ReactNode;
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}
