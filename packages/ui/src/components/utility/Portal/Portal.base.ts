import type { ReactNode } from 'react';

/** The `Portal` contract both renderers honour. No DOM and no react-native type here. */
export interface PortalBaseProps {
  children: ReactNode;
  /** Render the children where the portal is written. */
  disablePortal?: boolean;
}

export interface PortalHostProps {
  children: ReactNode;
}
