import { describe, expect, it } from 'vitest';

import { deviceProps } from './box-element.native';

describe('deviceProps (native)', () => {
  const props = { 'aria-label': 'x', 'aria-expanded': true, 'aria-pressed': true, 'aria-haspopup': 'menu', 'data-id': '1', hitSlop: 4 };

  it('keeps what react-native reads and drops what only a browser does, on a device', () => {
    expect(deviceProps(props, 'ios')).toEqual({ 'aria-label': 'x', 'aria-expanded': true, hitSlop: 4 });
  });

  it('leaves them all to react-native-web', () => {
    expect(deviceProps(props, 'web')).toEqual(props);
  });
});
