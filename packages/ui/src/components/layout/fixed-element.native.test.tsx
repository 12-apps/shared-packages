import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { BoxButton } from './BoxButton/index.native';
import { BoxForm } from './BoxForm/index.native';
import { BoxImage } from './BoxImage/index.native';
import { BoxInput } from './BoxInput/index.native';
import { deviceProps } from './fixed-element.native';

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
