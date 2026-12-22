/**
 * What the native viewer hands to React Native. jsdom loads no picture and
 * measures nothing, so a test reads these props, and calls `onLoad` and
 * `onLayout` as a device would.
 */
import { act } from '@testing-library/react';
import * as React from 'react';

interface Props extends Record<string, unknown> {
  onLoad?: (event: object) => void;
  onLayout?: (event: object) => void;
  onError?: () => void;
}

const seen: { part: string; props: Props }[] = [];

const RECORDED = ['Modal', 'View', 'Pressable', 'Image', 'ScrollView', 'ActivityIndicator'] as const;

/** `react-native` with the parts above noting the props they are drawn with. */
export function recording<T extends object>(actual: T): T {
  const parts = RECORDED.map((part) => {
    const Actual = (actual as Record<string, React.ElementType>)[part]!;
    const Part = React.forwardRef<unknown, Props>((props, ref) => {
      seen.push({ part, props });
      return <Actual {...props} ref={ref} />;
    });
    Part.displayName = part;
    // `Image.prefetch` and the other statics.
    return [part, Object.assign(Part, { prefetch: () => Promise.resolve(true) })] as const;
  });
  return { ...actual, ...Object.fromEntries(parts) };
}

export const forgetProps = (): void => {
  seen.length = 0;
};

/** The latest props `part` was drawn with, of those `match` accepts. */
export const propsOf = (part: (typeof RECORDED)[number], match: (props: Props) => boolean = () => true): Props => {
  const found = seen.filter((entry) => entry.part === part && match(entry.props)).at(-1);
  if (!found) throw new Error(`No ${part} was drawn that matches`);
  return found.props;
};

export const photoProps = (): Props => propsOf('Image', (props) => 'onLoad' in props);

/** The photo arrives, `width` by `height`, as a device reports it. */
export const photoArrives = (width: number, height: number): void =>
  act(() => photoProps().onLoad?.({ nativeEvent: { source: { width, height } } }));

/** The photo's box is measured, or measured again after a rotation. */
export const boxMeasures = (width: number, height: number): void =>
  act(() => propsOf('View', (props) => 'onLayout' in props).onLayout?.({ nativeEvent: { layout: { x: 0, y: 0, width, height } } }));
