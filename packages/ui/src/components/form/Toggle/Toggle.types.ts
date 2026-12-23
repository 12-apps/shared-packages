import type { ToggleBaseProps } from './Toggle.base';
import type { ToggleButtonProps } from '@mui/material/ToggleButton/index.js';
import type React from 'react';

export interface ToggleProps
  extends Omit<ToggleButtonProps, 'color' | 'size'>,
    ToggleBaseProps {
  /**
   * Click handler
   */
  onClick?: (event: React.MouseEvent<HTMLElement>, value: string | number | undefined) => void;
  
  /**
   * Focus handler
   */
  onFocus?: React.FocusEventHandler<HTMLButtonElement>;
  
  /**
   * Blur handler
   */
  onBlur?: React.FocusEventHandler<HTMLButtonElement>;
  
  /**
   * Change handler
   */
  onChange?: (event: React.MouseEvent<HTMLElement>, value: string | number | undefined) => void;
}
