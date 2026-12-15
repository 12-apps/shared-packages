import type { ReactNode } from 'react';

/**
 * THE CONTRACT BOTH `WidthQuery` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */
export interface WidthQueryBaseProps {
  /**
   * Drawn with the box's own width in px (CSS px on the web, dp on native),
   * or `null` before the first measure. A list decides once, here, how every
   * row lays out at this width.
   */
  children: (width: number | null) => ReactNode;
  testID?: string;
  dataTestId?: string;
}
