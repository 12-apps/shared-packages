import { render, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box/index.native';
import { BoxButton } from './BoxButton/index.native';
import { BoxForm } from './BoxForm/index.native';
import { BoxImage } from './BoxImage/index.native';
import { BoxInput } from './BoxInput/index.native';
import { BoxLink } from './BoxLink/index.native';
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
        <BoxLink testID="link" radius={radius} href="/help" />
      </>,
    );
    for (const id of ['button', 'form', 'input', 'image', 'link']) {
      expect(screen.getByTestId(id)).toHaveStyle({ borderTopLeftRadius: drawn });
    }
  });
});

/** What the tests below hand every element box. */
type Given = { androidElevation?: number; 'data-x'?: string; 'aria-haspopup'?: 'menu'; ref?: React.Ref<unknown> };

/** Each element box, and the react-native part that draws its outer node. */
const ELEMENTS = [
  ['BoxButton', 'Pressable', ({ ref, ...props }: Given) => <BoxButton ref={ref as React.Ref<ReactNative.View>} testID="element" {...props} />],
  ['BoxForm', 'View', ({ ref, ...props }: Given) => <BoxForm ref={ref as React.Ref<ReactNative.View>} testID="element" {...props} />],
  ['BoxInput', 'TextInput', ({ ref, ...props }: Given) => <BoxInput ref={ref as React.Ref<ReactNative.TextInput>} testID="element" {...props} />],
  ['BoxImage', 'Image', ({ ref, ...props }: Given) => <BoxImage ref={ref as React.Ref<ReactNative.Image>} testID="element" src="/a.png" alt="A pizza" {...props} />],
  ['BoxLink', 'Pressable', ({ ref, ...props }: Given) => <BoxLink ref={ref as React.Ref<ReactNative.View>} testID="element" href="/help" {...props} />],
] as const;

const realOs = ReactNative.Platform.OS;

afterEach(() => {
  vi.restoreAllMocks();
  ReactNative.Platform.OS = realOs;
});

/** The props `node` hands the react-native part that draws it: jsdom and react-native-web drop some from the drawn node. */
const handedTo = (part: (typeof ELEMENTS)[number][1], node: React.ReactElement, os = realOs) => {
  ReactNative.Platform.OS = os;
  const Real = ReactNative[part] as React.ElementType;
  const seen: { testID?: string; resizeMode?: string; style?: ReactNative.StyleProp<ReactNative.ViewStyle> }[] = [];
  const Recording = React.forwardRef<unknown, (typeof seen)[number]>((own, ref) => {
    seen.push(own);
    return <Real ref={ref} {...own} />;
  });
  vi.spyOn(ReactNative as unknown as Record<string, unknown>, part, 'get').mockReturnValue(Recording);
  render(node);
  vi.restoreAllMocks();
  const outer = seen.find((each) => each.testID === 'element');
  if (outer === undefined) throw new Error(`no ${part} was drawn`);
  return outer;
};

describe.each(ELEMENTS)('what %s hands react-native (native)', (_name, part, draw) => {
  const handed = (props: Given, os: typeof ReactNative.Platform.OS) => handedTo(part, draw(props), os);
  const elevation = (props: Given, os: typeof ReactNative.Platform.OS) =>
    ReactNative.StyleSheet.flatten(handed(props, os).style)?.elevation;

  it('raises androidElevation on Android alone, and only when asked', () => {
    expect(elevation({ androidElevation: 8 }, 'android')).toBe(8);
    expect(elevation({}, 'android')).toBeUndefined();
    expect(elevation({ androidElevation: 8 }, 'ios')).toBeUndefined();
  });

  it('keeps the attributes only a browser reads off a device, and on react-native-web', () => {
    const browsers = { 'data-x': '1', 'aria-haspopup': 'menu' } as const;
    for (const os of ['ios', 'android'] as const) {
      const props = handed(browsers, os);
      expect(props).not.toHaveProperty('data-x');
      expect(props).not.toHaveProperty('aria-haspopup');
    }
    expect(handed(browsers, 'web')).toMatchObject(browsers);
  });

  it('gives its ref the element it drew', () => {
    const ref = React.createRef<unknown>();
    render(draw({ ref }));
    expect(ref.current).toBe(screen.getByTestId('element'));
  });
});

describe('what a shared screen may write and a device does without (native)', () => {
  it('stops noValidate and loading before react-native', () => {
    expect(handedTo('View', <BoxForm testID="element" noValidate />)).not.toHaveProperty('noValidate');
    expect(handedTo('Image', <BoxImage testID="element" src="/a.png" alt="" loading="lazy" />)).not.toHaveProperty('loading');
  });

  it('never makes a form accessible, which would hide the controls in it on a device', () => {
    expect(handedTo('View', <BoxForm testID="element" aria-label="Address" />)).not.toHaveProperty('accessible');
  });

  it("stretches a picture over its box, unless the caller's resizeMode says otherwise", () => {
    expect(handedTo('Image', <BoxImage testID="element" src="/a.png" alt="" />).resizeMode).toBe('stretch');
    expect(handedTo('Image', <BoxImage testID="element" src="/a.png" alt="" resizeMode="contain" />).resizeMode).toBe('contain');
  });

  it('gives a picture no size of its own', () => {
    const style = ReactNative.StyleSheet.flatten(handedTo('Image', <BoxImage testID="element" src="/a.png" alt="" />).style);
    for (const key of ['width', 'height', 'minWidth', 'minHeight', 'aspectRatio', 'flexGrow']) expect(style).not.toHaveProperty(key);
  });

  it('draws no focus ring', () => {
    const bare = handedTo('Pressable', <BoxButton testID="element" />);
    const ringed = handedTo('Pressable', <BoxButton testID="element" focusRing={{ width: 2 }} />);
    expect(ReactNative.StyleSheet.flatten(ringed.style)).toEqual(ReactNative.StyleSheet.flatten(bare.style));
    expect(ringed).not.toHaveProperty('focusRing');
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

describe('the height cap of an element box (native)', () => {
  it.each([
    ['a length', { maxHeight: 200 }, '200px'],
    ['a fraction of the parent', { maxHeight: 0.5 }, '50%'],
    ['a minHeight above it', { maxHeight: 100, minHeight: 150 }, '150px'],
  ] as const)('is the cap the layout Box draws: %s', (_name, given, drawn) => {
    render(
      <>
        <Box testID="box" {...given} />
        <BoxButton testID="button" {...given} />
        <BoxForm testID="form" {...given} />
        <BoxInput testID="input" {...given} />
        <BoxImage testID="image" {...given} src="/a.png" alt="A pizza" />
      </>,
    );
    const caps = ['box', 'button', 'form', 'input', 'image'].map((id) => screen.getByTestId(id).style.maxHeight);
    expect(caps).toEqual([drawn, drawn, drawn, drawn, drawn]);
  });
});
