import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { GlyphIcon } from './GlyphIcon';
import LockOpenOutlined from './glyphs/LockOpenOutlined';
import { Icon } from './Icon';
import type { IconGlyph } from './Icon.types';

const LINE: IconGlyph = { name: 'LineClose', paths: ['M6 6l12 12', 'M18 6L6 18'], strokeWidth: 2 };

describe('GlyphIcon (web)', () => {
  it.each([
    ['a filled glyph', { glyph: LockOpenOutlined, size: 'lg', color: 'primary' }],
    ['a line glyph in a line of text', { glyph: LINE, size: 'px(20)', inline: true, strokeWidth: 3, label: 'Close' }],
  ] as const)('draws %s exactly as Icon does', (_kind, props) => {
    const ref = React.createRef<SVGSVGElement>();
    const iconRef = React.createRef<SVGSVGElement>();
    render(
      <>
        <GlyphIcon {...props} ref={ref} testID="own" />
        <Icon {...props} ref={iconRef} testID="icon" />
      </>,
    );
    const own = screen.getByTestId('own');
    const icon = screen.getByTestId('icon');
    expect([ref.current, iconRef.current]).toEqual([own, icon]);
    expect(own.outerHTML.replace('"own"', '"icon"')).toBe(icon.outerHTML);
  });

  it('has a type that refuses a built-in name', () => {
    // @ts-expect-error -- the table of names is what it leaves out: `Icon` takes a name
    expect(<GlyphIcon name="Close" />).toBeTruthy();
  });
});
