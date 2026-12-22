import type { ResizableBaseProps } from './Resizable.base';

export type { ResizableVariant, ResizeHandle } from './Resizable.base';

export interface ResizableProps extends ResizableBaseProps {
  className?: string;
  /**
   * The data-testid attribute for the resizable container.
   * Also generates testIds for child elements:
   * - `{dataTestId}-container` - Main resizable container
   * - `{dataTestId}-handle-{handlePosition}` - Individual resize handles (e.g., "resizable-handle-right")
   */
  'data-testid'?: string;
}
