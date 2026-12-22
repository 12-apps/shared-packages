import type { PortalBaseProps } from './Portal.base';

export type { PortalBaseProps, PortalHostProps } from './Portal.base';

export interface PortalProps extends PortalBaseProps {
  /** A web `HTMLElement` target. A device has no DOM node: accepted and ignored. */
  container?: unknown;
}
