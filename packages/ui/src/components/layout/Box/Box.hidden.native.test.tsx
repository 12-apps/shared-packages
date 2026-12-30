import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';

afterEach(() => vi.restoreAllMocks());

type ViewProps = React.ComponentProps<typeof ReactNative.View>;

/** The props the native `Box` handed its outer `View`, read before react-native-web turns them into DOM. */
function outerViewProps(element: React.ReactElement, testID: string): ViewProps | undefined {
  const RealView = ReactNative.View;
  const seen: ViewProps[] = [];
  const Recording = React.forwardRef<ReactNative.View, ViewProps>((props, ref) => {
    seen.push(props);
    return <RealView ref={ref} {...props} />;
  });
  vi.spyOn(ReactNative, 'View', 'get').mockReturnValue(Recording as unknown as typeof ReactNative.View);
  render(element);
  return seen.find((props) => props.testID === testID);
}

function Counter(): React.JSX.Element {
  const [count, setCount] = React.useState(0);
  return (
    <ReactNative.Text testID="count" onPress={() => setCount(count + 1)}>
      {count}
    </ReactNative.Text>
  );
}

describe('Box hidden (native)', () => {
  it.each([
    ['a box', <Box key="a" hidden dataTestId="b" />],
    ['a scrolling box', <Box key="b" hidden scroll dataTestId="b" />],
  ])('%s is not drawn and is out of both screen readers\' reach', (_, element) => {
    const props = outerViewProps(element, 'b');
    expect(ReactNative.StyleSheet.flatten(props?.style)).toMatchObject({ display: 'none' });
    expect(props).toMatchObject({
      'aria-hidden': true,
      importantForAccessibility: 'no-hide-descendants',
      accessibilityElementsHidden: true,
    });
    expect(props).not.toHaveProperty('hidden');
  });

  it('is drawn and in reach with hidden={false}', () => {
    const props = outerViewProps(<Box hidden={false} dataTestId="b" />, 'b');
    expect(ReactNative.StyleSheet.flatten(props?.style)).not.toHaveProperty('display');
    expect(props?.importantForAccessibility).toBeUndefined();
    expect(props?.accessibilityElementsHidden).toBeUndefined();
  });

  it('keeps the state of what it holds', () => {
    const { rerender } = render(<Box hidden={false}><Counter /></Box>);
    fireEvent.click(screen.getByTestId('count'));
    rerender(<Box hidden><Counter /></Box>);
    rerender(<Box hidden={false}><Counter /></Box>);
    expect(screen.getByTestId('count')).toHaveTextContent('1');
  });

  it('takes no cell of a grid', () => {
    render(
      <Box columns={2} gap={1} width={200}>
        <Box hidden dataTestId="away" />
        <Box dataTestId="first" />
        <Box dataTestId="second" />
      </Box>,
    );
    const cell = (id: string): Element | null => screen.getByTestId(id).parentElement;
    expect(cell('first')?.parentElement).toBe(cell('second')?.parentElement);
  });

  it('is no child for the rule of a `divided` box', () => {
    render(<Box divided dataTestId="box"><Box hidden dataTestId="x" /><Box dataTestId="a" /><Box hidden dataTestId="y" /><Box dataTestId="b" /></Box>);
    const drawn = Array.from(screen.getByTestId('box').children).filter((node) => getComputedStyle(node).display !== 'none');
    expect(drawn.map((node) => node.getAttribute('data-testid') ?? '|')).toEqual(['a', '|', 'b']);
  });
});
