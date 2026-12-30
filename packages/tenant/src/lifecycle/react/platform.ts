/**
 * What only a browser has, behind one name each: the screens import
 * `./platform`, and Metro resolves `platform.native.ts` beside it. Values and
 * handlers only, never a drawing.
 */
import type { ScreenLink, TenantLink } from './types';

type TextElement = 'b' | 'div' | 'h3' | 'h4';

/** The element a text is drawn as. A device has none: there a heading says so by its role. */
export const drawnAs = (element: TextElement): { as: TextElement } => ({ as: element });

/** A note under an alert's own message takes the alert's size and ink around it. */
export const ALERT_NOTE: { size?: 'sm' } = {};

/** A browser's button is the host's own link, with its address. */
export const linkTo = ({ Link, to }: ScreenLink): { component: TenantLink; to: string } => ({ component: Link, to });
