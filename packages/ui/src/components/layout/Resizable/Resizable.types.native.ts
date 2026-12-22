import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { ResizableBaseProps } from './Resizable.base';
import type { ResizableLabels } from './Resizable.labels';
import type { TestIdProps } from '../../../platform/test-id';

export type { ResizableVariant, ResizeHandle } from './Resizable.base';

/** What native adds. Every size, `onResize`'s included, is in dp. */
export interface ResizableNativeOwnProps {
  /** The handles' names for a screen reader; English when absent (`RESIZABLE_LABELS` has both languages). */
  labels?: Partial<ResizableLabels>;
  /** Places the component: the box and the room its handles take around it. */
  style?: StyleProp<ViewStyle>;
}

/**
 * The native `Resizable`. `className` is web-only. The test id names the box,
 * and `{testId}-handle-{handle}` each handle.
 */
export type ResizableProps = ResizableBaseProps &
  ResizableNativeOwnProps &
  TestIdProps &
  Omit<ViewProps, keyof ResizableBaseProps | keyof ResizableNativeOwnProps | keyof TestIdProps>;
