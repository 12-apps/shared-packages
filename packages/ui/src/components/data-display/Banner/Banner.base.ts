import type { ReactNode } from 'react';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file is in both declaration outputs.
 * The web adds `className`; nothing else differs.
 */
export type BannerVariant = 'info' | 'success' | 'warning' | 'critical';

export type BannerActionVariant = 'primary' | 'secondary';

export interface BannerAction {
  /** Button label text, in the caller's own case: it is drawn as written. */
  label: string;
  /** Click handler function */
  onClick: () => void;
  /** Visual style variant */
  variant?: BannerActionVariant;
}

export interface BannerBaseProps {
  /** The dismiss button's accessible name — it carries a glyph only. REQUIRED. */
  dismissLabel: string;
  /** Message severity type */
  variant?: BannerVariant;
  /** Main message title text */
  title?: string;
  /** Additional description text */
  description?: string;
  /** Custom icon React node */
  icon?: ReactNode;
  /** Whether banner can be dismissed */
  dismissible?: boolean;
  /** Callback when banner is dismissed */
  onDismiss?: () => void;
  /** Array of action buttons */
  actions?: BannerAction[];
  /** Affix banner to top on scroll (web only: a native screen places it itself). */
  sticky?: boolean;
  /** Span container or full viewport width (web only). */
  fullWidth?: boolean;
  /** Children content */
  children?: ReactNode;
  /** Test ID for component testing; parts are `<id>-title`, `-message`, `-icon`, `-action`, `-close`. */
  'data-testid'?: string;
  dataTestId?: string;
  testID?: string;
}
