import { render, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box/index.native';
import { BoxButton } from './BoxButton/index.native';
import { BoxForm } from './BoxForm/index.native';
import { BoxImage } from './BoxImage/index.native';
import { BoxInput } from './BoxInput/index.native';
import { deviceProps } from './fixed-element.native';
import { Button } from '../form/Button/Button.native';

describe('deviceProps (native)', () => {
  const props = { 'aria-label': 'x', 'aria-expanded': true, 'aria-pressed': true, 'aria-haspopup': 'menu', 'data-id': '1', hitSlop: 4 };

  it('keeps what react-native reads and drops what only a browser does, on a device', () => {
    expect(deviceProps(props, 'ios')).toEqual({ 'aria-label': 'x', 'aria-expanded': true, hitSlop: 4 });
  });

  it('leaves them all to react-native-web', () => {
    expect(deviceProps(props, 'web')).toEqual(props);
  });
});

describe('the corners of an element box (native)', () => {
  it.each([['50%', '50%'], ['rem(12)', '12px'], [6, '6px']] as const)('draws %s', (radius, drawn) => {
    render(
      <>
        <BoxButton testID="button" radius={radius} />
        <BoxForm testID="form" radius={radius} />
        <BoxInput testID="input" radius={radius} />
        <BoxImage testID="image" radius={radius} src="/a.png" alt="A pizza" />
      </>,
    );
    for (const id of ['button', 'form', 'input', 'image']) {
      expect(screen.getByTestId(id)).toHaveStyle({ borderTopLeftRadius: drawn });
    }
  });
});

/** Each element box, and the react-native part that draws its outer node. */
const ELEMENTS = [
  ['BoxButton', 'Pressable', (props: { androidElevation?: number }) => <BoxButton testID="element" {...props} />],
  ['BoxForm', 'View', (props: { androidElevation?: number }) => <BoxForm testID="element" {...props} />],
  ['BoxInput', 'TextInput', (props: { androidElevation?: number }) => <BoxInput testID="element" {...props} />],
  ['BoxImage', 'Image', (props: { androidElevation?: number }) => <BoxImage testID="element" src="/a.png" alt="A pizza" {...props} />],
] as const;

describe.each(ELEMENTS)('%s androidElevation (native)', (_name, part, draw) => {
  const realOs = ReactNative.Platform.OS;

  afterEach(() => {
    vi.restoreAllMocks();
    ReactNative.Platform.OS = realOs;
  });

  /** The elevation handed to the react-native part: jsdom drops it from the drawn style. */
  const elevation = (props: { androidElevation?: number }, os: typeof ReactNative.Platform.OS) => {
    ReactNative.Platform.OS = os;
    const Real = ReactNative[part] as React.ElementType;
    const seen: { testID?: string; style?: ReactNative.StyleProp<ReactNative.ViewStyle> }[] = [];
    const Recording = React.forwardRef<unknown, (typeof seen)[number]>((own, ref) => {
      seen.push(own);
      return <Real ref={ref} {...own} />;
    });
    vi.spyOn(ReactNative as unknown as Record<string, unknown>, part, 'get').mockReturnValue(Recording);
    render(draw(props));
    const outer = seen.find((each) => each.testID === 'element');
    expect(outer).toBeDefined();
    return ReactNative.StyleSheet.flatten(outer?.style)?.elevation;
  };

  it('raises it on Android alone, and only when asked', () => {
    expect(elevation({ androidElevation: 8 }, 'android')).toBe(8);
    vi.restoreAllMocks();
    expect(elevation({}, 'android')).toBeUndefined();
    vi.restoreAllMocks();
    expect(elevation({ androidElevation: 8 }, 'ios')).toBeUndefined();
  });
});

describe.each(ELEMENTS)('a full-width Button beside a %s (native)', (_name, _part, draw) => {
  it('fills the room the row leaves', () => {
    render(
      <Box direction="row">
        {draw({})}
        <Button dataTestId="filled" fullWidth>
          Entrar
        </Button>
      </Box>,
    );
    expect(getComputedStyle(screen.getByTestId('filled')).flexGrow).toBe('1');
  });
});
