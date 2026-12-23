import type { CSSProperties } from 'react';

import type { LightboxBaseProps } from './Lightbox.base';

export type { AutoplayConfig, LightboxItem, LightboxRef } from './Lightbox.base';

/** The web `Lightbox`: the shared contract, styled on the dialog's root. */
export interface LightboxProps extends LightboxBaseProps {
  /** Style extension hook for container */
  className?: string;
  /** Inline styles */
  style?: CSSProperties;
}
