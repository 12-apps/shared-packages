import { BUTTON_WASH_ALPHA } from './Button.metrics';

/** What `paperGround` takes. */
export interface PaperGroundOptions {
  /**
   * How much of the button's colour its hover (web) or its press (native) lays
   * over the paper, from 0 to 0.1, the default: the label is held at 4.5:1
   * under that much and no more, so a larger number draws 0.1.
   */
  wash?: number;
}

/** The wash asked for, kept to what the label is held under. */
export const paperWash = ({ wash = BUTTON_WASH_ALPHA }: PaperGroundOptions): number => Math.min(BUTTON_WASH_ALPHA, Math.max(0, wash));
