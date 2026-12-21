import type { CSSObject } from '@mui/material/styles/index.js';
import type { HTMLAttributes } from 'react';

import type { DrawerBaseProps, DrawerContentBaseProps, DrawerHeaderBaseProps } from './Drawer.base';

export type { DrawerAnchor, DrawerPaperLength, DrawerPaperStyle, DrawerVariant } from './Drawer.base';

export interface DrawerProps
  extends DrawerBaseProps,
    Omit<HTMLAttributes<HTMLDivElement>, keyof DrawerBaseProps> {
  width?: number | string;
  height?: number | string;
  persistent?: boolean;
  temporary?: boolean;
  keepMounted?: boolean;
  /**
   * Extra styles for the sliding surface itself (MUI's drawer paper), merged
   * after the width/height the drawer derives from its anchor.
   *
   * Opt-in and additive: omit it and the drawer renders exactly as it always
   * has. It exists because a temporary drawer PORTALS its surface, so a
   * consumer cannot reach it with a wrapper's descendant selector — a bottom
   * sheet that wants rounded top corners has no other way to ask.
   *
   * Web only. `paperStyle` asks for corners and limits on both renderers; this
   * is merged after it.
   */
  paperSx?: CSSObject;
  className?: string;
}

export type DrawerHeaderProps = DrawerHeaderBaseProps;

export type DrawerContentProps = DrawerContentBaseProps;
