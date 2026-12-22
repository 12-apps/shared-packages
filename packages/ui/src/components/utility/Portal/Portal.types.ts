import type { PortalBaseProps } from './Portal.base';

export type { PortalBaseProps, PortalHostProps } from './Portal.base';

export interface PortalProps extends PortalBaseProps {
  container?: HTMLElement | null;
}
