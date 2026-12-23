import type { SliderOwnProps } from './Slider.base';
import type { SliderProps as MuiSliderProps } from '@mui/material/Slider/index.js';

export interface SliderProps
  extends SliderOwnProps, Omit<MuiSliderProps, keyof SliderOwnProps> {
  /**
   * Click handler
   */
  onClick?: React.MouseEventHandler<HTMLSpanElement>;

  /**
   * Focus handler
   */
  onFocus?: React.FocusEventHandler<HTMLSpanElement>;

  /**
   * Blur handler
   */
  onBlur?: React.FocusEventHandler<HTMLSpanElement>;
}
