/**
 * What only a browser has, behind one name each: the screens import
 * `./platform`, and Metro resolves `platform.native.ts` beside it. Values and
 * handlers only, never a drawing.
 */
import type { TenantLink } from './types';

type TextElement = 'b' | 'div' | 'h3' | 'h4';

/** The element a text is drawn as. A device has none: there a heading says so by its role. */
export const drawnAs = (element: TextElement): { as: TextElement } => ({ as: element });

/** A note under an alert's own message takes the alert's size and ink around it. */
export const ALERT_NOTE: { size?: 'sm' } = {};

/** What a button that goes to another screen needs to go there. */
export interface ScreenLink {
  /** The host's router link. */
  Link: TenantLink;
  /** The route, as the host's router reads it. */
  to: string;
  /** The same screen as a full path of the app. */
  path: string;
  /** Leaves for a full path. */
  navigate: (path: string) => void;
}

/** A browser's button is the host's own link, with its address. */
export const linkTo = ({ Link, to }: ScreenLink): { component: TenantLink; to: string } => ({ component: Link, to });
