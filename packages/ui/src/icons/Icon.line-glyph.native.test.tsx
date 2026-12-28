import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import LockOpenOutlined from './glyphs/LockOpenOutlined';
import { Icon } from './Icon.native';
import type { IconGlyph } from './Icon.types';

const LINE: IconGlyph = { name: 'LineClose', paths: ['M6 6l12 12', 'M18 6L6 18'], strokeWidth: 2 };
const STROKE = ['stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin'];

const drawn = (testId: string) => Array.from(screen.getByTestId(testId).querySelectorAll('path'));
const attributes = (line: Element | undefined, names: string[]) => names.map((name) => line?.getAttribute(name) ?? null);

describe('Icon, a line glyph (native)', () => {
  it('strokes every path at the glyph\'s own width, round and unfilled', () => {
    render(<Icon glyph={LINE} color="rgb(1, 2, 3)" testID="line" />);
    expect(drawn('line').map((line) => line.getAttribute('d'))).toEqual(LINE.paths);
    for (const line of drawn('line')) {
      expect(attributes(line, ['fill', ...STROKE])).toEqual(['none', 'rgb(1, 2, 3)', '2', 'round', 'round']);
    }
  });

  it('takes another width', () => {
    render(<Icon glyph={LINE} strokeWidth={2.4} testID="line" />);
    expect(attributes(drawn('line')[0], ['stroke-width'])).toEqual(['2.4']);
  });

  it('takes a width of 0 as asked, not as unset', () => {
    render(<Icon glyph={LINE} strokeWidth={0} testID="line" />);
    expect(attributes(drawn('line')[0], ['stroke-width'])).toEqual(['0']);
  });

  it('leaves a filled glyph as it was, with or without a width', () => {
    render(
      <>
        <Icon glyph={LockOpenOutlined} testID="unset" />
        <Icon glyph={LockOpenOutlined} strokeWidth={3} testID="set" />
        <Icon name="Close" testID="named" />
      </>,
    );
    for (const id of ['unset', 'set', 'named']) {
      expect(drawn(id)[0]?.getAttribute('fill')).not.toBe('none');
      expect(attributes(drawn(id)[0], STROKE)).toEqual([null, null, null, null]);
    }
    expect(screen.getByTestId('set').innerHTML).toBe(screen.getByTestId('unset').innerHTML);
  });

  it('refuses a width beside a built-in name', () => {
    // @ts-expect-error -- a built-in glyph is filled: the width would be ignored
    expect(<Icon name="Close" strokeWidth={3} />).toBeTruthy();
  });
});
