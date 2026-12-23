import * as React from 'react';
import { View } from 'react-native';
import { describe, expect, it } from 'vitest';

import { Icon } from './Icon.native';
import { inkedIcon } from './inked-icon.native';

describe('inkedIcon', () => {
  it('gives the house icon the ink when it has no colour of its own', () => {
    const inked = inkedIcon(<Icon name="InfoOutlined" size="sm" />, 'rgb(1, 2, 3)');
    expect(inked).toMatchObject({ type: Icon, props: { name: 'InfoOutlined', size: 'sm', color: 'rgb(1, 2, 3)' } });
  });

  it('leaves an icon with its own colour, another element and a string as given', () => {
    const own = <Icon name="InfoOutlined" color="danger" />;
    const other = <View />;
    expect(inkedIcon(own, 'rgb(1, 2, 3)')).toBe(own);
    expect(inkedIcon(other, 'rgb(1, 2, 3)')).toBe(other);
    expect(inkedIcon('i', 'rgb(1, 2, 3)')).toBe('i');
  });
});
