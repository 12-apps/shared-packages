import type { SxProps, Theme } from '@mui/material/styles/index.js';
import type { ReactNode } from 'react';

import type { CollapsibleBaseProps, CollapsibleContentBaseProps } from './Collapsible.base';

export type CollapsibleVariant = 'default' | 'smooth' | 'spring';

export interface CollapsibleProps extends CollapsibleBaseProps {
  variant?: CollapsibleVariant;
  easing?: string;
  sx?: SxProps<Theme>;
  className?: string;
  dataTestId?: string;
}

export interface CollapsibleTriggerProps {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  expanded?: boolean;
  className?: string;
  dataTestId?: string;
}

export interface CollapsibleContentProps extends CollapsibleContentBaseProps {
  className?: string;
  dataTestId?: string;
}
