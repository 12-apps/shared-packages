import type { SheetBaseProps } from './Sheet.base';
import type { ColorValue, SizeValue } from '../../../tokens/scales';
import type { CSSProperties,ReactNode } from 'react';

export interface SheetProps extends SheetBaseProps {
  /**
   * The parent decides when the sheet closes: Escape, a tap outside or the
   * close button only ASK (`onOpenChange(false)`), and the sheet stays until
   * `open` turns false. For a host that may refuse a close — "leave without
   * saving?" — without the sheet sliding away behind its question. Default
   * false: a close request closes at once, as it always did.
   */
  controlled?: boolean;
  position?: 'top' | 'bottom' | 'left' | 'right';
  variant?: 'default' | 'glass' | 'gradient' | 'elevated' | 'minimal' | 'draggable';
  /**
   * The house scale, plus `full`. `full` is not a size on the scale — it is
   * "the whole viewport", so it extends rather than replaces.
   */
  size?: SizeValue | 'full';
  color?: ColorValue;
  glow?: boolean;
  pulse?: boolean;
  glass?: boolean;
  gradient?: boolean;
  ripple?: boolean;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  showOverlay?: boolean;
  closeOnOverlayClick?: boolean;
  closeOnEscape?: boolean;
  swipeable?: boolean;
  snapPoints?: number[];
  defaultSnapPoint?: number;
  onSnapPointChange?: (snapPoint: number) => void;
  minSnapPoint?: number;
  maxSnapPoint?: number;
  velocityThreshold?: number;
  dragResistance?: number;
  animationConfig?: {
    tension?: number;
    friction?: number;
    velocity?: number;
  };
  onClick?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  onClose?: () => void;
  onOpen?: () => void;
  onDragStart?: () => void;
  onDragEnd?: (snapPoint: number) => void;
  header?: ReactNode;
  persistent?: boolean;
  rounded?: boolean;
  elevation?: number;
  /** Slide in and out (default). `false` opens and closes at once. */
  animated?: boolean;
}

export interface SheetHeaderProps {
  title?: string;
  description?: string;
  showCloseButton?: boolean;
  /**
   * The close button's accessible name. Defaults to `close`, as the Dialog's
   * does; a pt-BR host passes `UI_LABELS['pt-BR'].common.close`.
   */
  closeLabel?: string;
  onClose?: () => void;
  showHandle?: boolean;
  isDraggable?: boolean;
  onDragStart?: (e: React.MouseEvent | React.TouchEvent) => void;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  /** The title's element id, for a sheet that names itself as a dialog (`asDialog`). */
  titleId?: string;
  dataTestId?: string;
}

export interface SheetContentProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  padded?: boolean;
  dataTestId?: string;
}

export interface SheetFooterProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  sticky?: boolean;
  divider?: boolean;
  dataTestId?: string;
}

export interface SheetOverlayProps {
  open?: boolean;
  onClick?: () => void;
  className?: string;
  style?: CSSProperties;
  blur?: boolean;
  /** False: the veil appears and leaves at once, with no fade. */
  animated?: boolean;
}