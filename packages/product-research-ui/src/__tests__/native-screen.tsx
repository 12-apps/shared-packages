import { PortalHost } from '@12-apps/ui/utility/Portal';
import type { JSX, ReactNode } from 'react';

/** A bubble is drawn at the nearest `PortalHost`, which a device app mounts at its root. */
export function NativeScreen({ children }: { children: ReactNode }): JSX.Element {
  return <PortalHost>{children}</PortalHost>;
}
