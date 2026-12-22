import type { ReactNode } from 'react';

/** What both renderers of `Sidebar` take. No MUI and no react-native here: it ships in both type outputs. */

export type SidebarVariant = 'fixed' | 'collapsible' | 'floating' | 'glass';

export interface SidebarBaseProps {
  children: ReactNode;
  variant?: SidebarVariant;
  /** Read by `collapsible` alone: `false` draws `collapsedWidth`. */
  open?: boolean;
  /** Design px; a number of 1 or less is a fraction of the parent. */
  width?: number;
  /** As `width`, for a `collapsible` sidebar that is not `open`. */
  collapsedWidth?: number;
  /** The side it stands on: `floating` is placed there, and `fixed` draws its line on the opposite edge. */
  position?: 'left' | 'right';
  dataTestId?: string;
}

/** The header, the content and the footer. */
export interface SidebarPartBaseProps {
  children: ReactNode;
  dataTestId?: string;
}
