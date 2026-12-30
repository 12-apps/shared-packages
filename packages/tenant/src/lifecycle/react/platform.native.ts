/** The device's side of `platform.ts`: same names. */
import type { ScreenLink } from './platform';

/** No elements on a device: a heading is read out as one through its role, and the rest is plain text. */
export const drawnAs = (element: 'b' | 'div' | 'h3' | 'h4'): { role?: 'heading'; 'aria-level'?: number } =>
  element === 'h3' || element === 'h4' ? { role: 'heading', 'aria-level': Number(element[1]) } : {};

/** Nothing is handed down from the alert's box, so the note says its size. */
export const ALERT_NOTE: { size?: 'sm' } = { size: 'sm' };

/** A device has no address to follow: the press goes there, and it is read out as a link. */
export const linkTo = ({ path, navigate }: ScreenLink): { role: 'link'; onClick: () => void } => ({
  role: 'link',
  onClick: () => navigate(path),
});
